<script setup lang="ts">
/**
 * 题目管理列表。
 *
 * 对应老项目 `tj-admin/src/pages/title/index.vue` + `components/{Search,TableList}.vue`，
 * 行为对齐 docs/tj-admin-inventory.md §2.9.1：
 *   - 筛选项：题目分类（三级树多选）、难易程度、题目名称；表格上方还有题型多选（全选 + 单项）与「仅看我录入的」；
 *   - 题型筛选老项目是「中文 label 反查数字再 join(",")」，这里直接用字典的 value，少一次字符串比对；
 *   - 删除前判断 `useTimes > 0` → `当前题目已被引用，无法删除!`（老项目用 ElMessage 提示，不弹确认框）；
 *   - 点题目名称打开右侧抽屉看详情（`components/TitleDrawer.vue`）。
 *
 * 老项目 `title/details.vue` 是 8 行空壳、`handleChck` 指向的 `/title/details/:id` 是死路由，
 * 本项目不建这条路由（详见 inventory §2.9.2）。
 */
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import {
  DIFFICULTY_OPTIONS,
  QUESTION_TYPE_OPTIONS,
  deleteQuestion,
  getDifficultyLabel,
  getQuestionTypeLabel,
  joinIds,
  joinQuestionTypes,
  queryCategoryTree,
  queryQuestionByPage,
  type CategoryNode,
  type QuestionPageQuery,
  type QuestionPageVO,
} from '@/api/question'
import { unwrapData, sameId, type PageDTO } from '@/api/types'
import { PERMISSION } from '@/config/permission-codes'
import type { SkeletonColumn } from '@/components/skeleton'
import { usePermission } from '@/stores/permission'
import { useUserStore } from '@/stores/user'
import { formatTime } from '@/utils/datetime'

import TitleDrawer from './components/TitleDrawer.vue'

definePage({ meta: { title: '题目管理' } })

/**
 * 表格列宽（首屏骨架与真实表格共用，说明见 `order/index.vue` 的同一段注释）。
 * 顺序与本文件模板里的 `el-table-column` 一一对应：序号 / 题目名称 / 所属分类 / 类型 /
 * 难易程度 / 分值 / 引用次数 / 作答次数 / 更新人 / 更新时间 / 操作。
 */
const COLUMNS: SkeletonColumn[] = [
  { width: 80 },
  { minWidth: 300 },
  { width: 290 },
  { minWidth: 150 },
  { minWidth: 150 },
  { minWidth: 120 },
  { minWidth: 150 },
  { minWidth: 150 },
  { minWidth: 150 },
  { minWidth: 200 },
  { minWidth: 180 },
]

const router = useRouter()
const userStore = useUserStore()
/** 按钮级权限：新增/编辑/删除题目都要求 exam:manage（后端 QuestionController 已校验） */
const { has } = usePermission()

/** 级联选择器选项：id 统一转字符串，避免雪花号 number/string 混用 */
type CascaderOption = {
  value: string
  label: string
  children?: CascaderOption[]
}

function toCascaderOptions(nodes: CategoryNode[]): CascaderOption[] {
  return nodes.map((node) => ({
    value: String(node.id),
    label: node.name ?? '',
    children: node.children?.length ? toCascaderOptions(node.children) : undefined,
  }))
}

interface QuestionFilterForm {
  keyword: string
  difficulty?: number
  /** 题目分类：级联多选，值是完整路径 */
  cateIds: string[][]
  /** 题型多选（字典 value） */
  types: number[]
  /** 仅看我录入的 */
  own: boolean
  pageNo: number
  pageSize: number
  sortBy: string
  isAsc: boolean
}

const query = reactive<QuestionFilterForm>({
  keyword: '',
  difficulty: undefined,
  cateIds: [],
  types: [],
  own: false,
  pageNo: 1,
  pageSize: 10,
  // 老项目默认按更新时间倒序
  sortBy: 'update_time',
  isAsc: false,
})

/** 分类树（老项目 getTypeAll({admin:true})，本地缓存；这里实时取） */
const { data: categoryTree } = useRequest(() => queryCategoryTree(true), {
  formatResult: unwrapData<CategoryNode[]>,
})

const cascaderOptions = computed<CascaderOption[]>(() =>
  toCascaderOptions(categoryTree.value ?? []),
)

/** 当前登录用户 id：后端「仅看我录入的」对应 `QuestionPageQuery.creater`（没有 own 布尔） */
const currentUserId = computed(() => userStore.userInfo.id)

const requestParams = computed<QuestionPageQuery>(() => ({
  keyword: query.keyword || undefined,
  difficulty: query.difficulty,
  cateIds: joinIds(
    query.cateIds
      .map((path) => path[path.length - 1])
      .filter((id): id is string => typeof id === 'string'),
  ),
  types: joinQuestionTypes(query.types),
  creater: query.own ? currentUserId.value : undefined,
  pageNo: query.pageNo,
  pageSize: query.pageSize,
  sortBy: query.sortBy,
  isAsc: query.isAsc,
}))

const { data, loading, refresh } = useRequest(() => queryQuestionByPage(requestParams.value), {
  formatResult: unwrapData<PageDTO<QuestionPageVO>>,
})

const rows = computed<QuestionPageVO[]>(() => data.value?.list ?? [])
const total = computed<number>(() => data.value?.total ?? 0)

/**
 * el-table 插槽的 `row` 是 Element Plus 的 `DefaultRow`（`Record<PropertyKey, any>`），
 * 集中收窄一次成业务行（接口没有索引签名，需经 `unknown` 转），别在每个单元格里写断言。
 */
function toQuestionRow(row: Record<PropertyKey, unknown>): QuestionPageVO {
  return row as unknown as QuestionPageVO
}

/** 「全选」的中间态：选了但没选满 */
const isIndeterminate = computed<boolean>(
  () => query.types.length > 0 && query.types.length < QUESTION_TYPE_OPTIONS.length,
)
const checkAll = computed<boolean>({
  get: () => query.types.length === QUESTION_TYPE_OPTIONS.length,
  set: (value) => {
    query.types = value ? QUESTION_TYPE_OPTIONS.map((item) => item.value) : []
    reload()
  },
})

/** 表格时间列 formatter：el-table 不允许返回 null，兜成 `--` */
function dateFormatter(row: Record<string, unknown>, column: { property?: string }): string {
  return formatTime(row, column) ?? '--'
}

// ========== 查询 ==========

function reload(): void {
  query.pageNo = 1
  void refresh()
}

function handleSearch(): void {
  reload()
}

function handleReset(): void {
  query.keyword = ''
  query.difficulty = undefined
  query.cateIds = []
  query.types = []
  query.own = false
  reload()
}

function handlePageChange(page: number): void {
  query.pageNo = page
  void refresh()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNo = 1
  void refresh()
}

/** 题型多选：老项目选完立即刷新列表 */
function handleTypeChange(): void {
  reload()
}

/** 「仅看我录入的」：没有当前用户 id 时这个开关没意义，直接禁用（见模板） */
function handleOwnChange(): void {
  reload()
}

/** el-table 的 prop 是驼峰，后端 orderBy 用的是库里的下划线列名（老项目默认 sortBy=update_time） */
const SORT_FIELD_MAP: Record<string, string> = {
  useTimes: 'use_times',
  answerTimes: 'answer_times',
  updateTime: 'update_time',
}

function handleSortChange(payload: { prop: string | null; order: string | null }): void {
  const prop = payload.prop ?? ''
  query.sortBy = payload.order ? (SORT_FIELD_MAP[prop] ?? prop) : 'update_time'
  query.isAsc = payload.order === 'ascending'
  query.pageNo = 1
  void refresh()
}

// ========== 行内动作 ==========

function handleAdd(): void {
  void router.push('/title/add')
}

function handleCheck(row: QuestionPageVO): void {
  void router.push({ path: '/title/detail', query: { id: String(row.id) } })
}

function handleEdit(row: QuestionPageVO): void {
  void router.push({ path: '/title/add', query: { id: String(row.id) } })
}

async function handleDelete(row: QuestionPageVO): Promise<void> {
  // 已被课程/考试引用的题目不允许删除，后端也会拒，这里先按老项目给一句明确提示
  if ((row.useTimes ?? 0) > 0) {
    ElMessage.error('当前题目已被引用，无法删除!')
    return
  }
  try {
    await ElMessageBox.confirm('此操作将永久删除该题目，是否继续？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return // 用户点了取消
  }
  try {
    await deleteQuestion(row.id)
    ElMessage.success('删除成功!')
    void refresh()
  } catch {
    // 错误提示由响应拦截器统一弹出
  }
}

// ========== 题目详情抽屉 ==========

const drawerVisible = ref(false)
const drawerId = ref('')

function handleDrawerOpen(row: QuestionPageVO): void {
  drawerId.value = String(row.id)
  drawerVisible.value = true
}
</script>

<template>
  <div>
    <!-- 查询区：老项目 components/Search.vue -->
    <div class="page-card query-form">
      <el-form :inline="true" :model="query">
        <el-form-item label="题目分类">
          <el-cascader
            v-model="query.cateIds"
            placeholder="请选择"
            :options="cascaderOptions"
            :props="{ multiple: true }"
            collapse-tags
            clearable
            style="width: 220px"
            @change="reload"
          />
        </el-form-item>
        <el-form-item label="难易程度">
          <el-select v-model="query.difficulty" clearable placeholder="请选择">
            <el-option
              v-for="item in DIFFICULTY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="题目名称">
          <el-input
            v-model="query.keyword"
            placeholder="请输入"
            clearable
            @keyup.enter="handleSearch"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleSearch">搜索</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </div>

    <!-- 表格区 -->
    <div class="page-card">
      <div class="fx-sb fx-al-ct marg-bt-15">
        <el-button v-if="has(PERMISSION.EXAM_MANAGE)" type="primary" @click="handleAdd">
          新增题目
        </el-button>
        <div class="fx-al-ct">
          <el-checkbox v-model="checkAll" :indeterminate="isIndeterminate">全选</el-checkbox>
          <el-checkbox-group v-model="query.types" class="marg-lf-10" @change="handleTypeChange">
            <el-checkbox
              v-for="item in QUESTION_TYPE_OPTIONS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </el-checkbox>
          </el-checkbox-group>
          <!-- 后端只有 creater(创建人 id)，拿不到当前用户 id 时这个筛选无从下手 -->
          <el-checkbox
            v-model="query.own"
            class="marg-lf-10"
            :disabled="!currentUserId"
            @change="handleOwnChange"
          >
            仅看我录入的
          </el-checkbox>
        </div>
      </div>

      <!-- 首屏骨架：仅当"加载中且尚无数据"；翻页 / 排序时表格保留旧数据 + v-loading 遮罩，不替换 -->
      <SkeletonBlock
        v-if="loading && rows.length === 0"
        variant="table"
        :columns="COLUMNS"
        :rows="query.pageSize"
      />

      <el-table
        v-else
        v-loading="loading"
        :data="rows"
        border
        stripe
        @sort-change="handleSortChange"
      >
        <el-table-column type="index" label="序号" width="80" align="center" />
        <el-table-column label="题目名称" min-width="300">
          <template #default="{ row }">
            <!-- 老项目用 v-html 渲染富文本；当前表单是纯文本输入（Tinymce 二期才启用），按纯文本渲染更安全 -->
            <div
              class="text-ellipsis-2 cur-pt"
              :class="drawerVisible && sameId(drawerId, row.id) ? 'ft-cl-main' : ''"
              @click="handleDrawerOpen(toQuestionRow(row))"
            >
              {{ row.name }}
            </div>
          </template>
        </el-table-column>
        <el-table-column label="所属分类" width="290">
          <template #default="{ row }">
            <div
              v-for="(item, index) in row.categories ?? []"
              :key="index"
              class="truncate"
              :title="item"
            >
              {{ item }}
            </div>
          </template>
        </el-table-column>
        <el-table-column label="类型" min-width="150">
          <template #default="{ row }">{{ getQuestionTypeLabel(row.type) || '--' }}</template>
        </el-table-column>
        <el-table-column label="难易程度" min-width="150">
          <template #default="{ row }">{{ getDifficultyLabel(row.difficulty) || '--' }}</template>
        </el-table-column>
        <el-table-column prop="score" label="分值" min-width="120" />
        <el-table-column prop="useTimes" label="引用次数" sortable="custom" min-width="150" />
        <el-table-column prop="answerTimes" label="作答次数" sortable="custom" min-width="150" />
        <el-table-column prop="updater" label="更新人" min-width="150" />
        <el-table-column
          prop="updateTime"
          label="更新时间"
          sortable="custom"
          min-width="200"
          :formatter="dateFormatter"
        />
        <el-table-column label="操作" fixed="right" min-width="180">
          <template #default="{ row }">
            <el-button link type="primary" @click="handleCheck(toQuestionRow(row))">查看</el-button>
            <el-button
              v-if="has(PERMISSION.EXAM_MANAGE)"
              link
              type="primary"
              @click="handleEdit(toQuestionRow(row))"
            >
              编辑
            </el-button>
            <el-button
              v-if="has(PERMISSION.EXAM_MANAGE)"
              link
              type="danger"
              @click="handleDelete(toQuestionRow(row))"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无数据" />
        </template>
      </el-table>

      <el-pagination
        v-if="total > 0"
        class="marg-tp-15 fx-ct"
        layout="total, sizes, prev, pager, next, jumper"
        :total="total"
        :current-page="query.pageNo"
        :page-size="query.pageSize"
        :page-sizes="[10, 20, 30, 40]"
        @current-change="handlePageChange"
        @size-change="handleSizeChange"
      />
    </div>

    <TitleDrawer v-model:visible="drawerVisible" :question-id="drawerId" />
  </div>
</template>
