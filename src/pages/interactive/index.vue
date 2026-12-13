<script setup lang="ts">
/**
 * 问答管理列表（迁移自 `tj-admin/src/pages/interactive/index.vue` + `components/{Search,TableList}.vue`）。
 *
 * 与老项目的差异（字段对齐 + 去掉跑不通的分支，没有加功能）：
 *   - "用户端状态"列：老项目渲染 `row.folded`，而显示/隐藏动作判断 `row.hidden`
 *     （同一行可能显示"显示"却点出"隐藏"，见 docs/tj-admin-inventory.md §2.4.1）。
 *     后端 `QuestionAdminVO` 只有 `hidden`，这里统一用它；
 *   - "回答数量"列：老项目读 `answerAmount`（VO 里没有这个字段，永远空白），改成真实字段 `answerTimes`；
 *   - 老项目自己的 `EmptyPage` / `ShowHidden` 组件换成本项目的 `el-empty` + `ElMessageBox.confirm`
 *     （提示文案与老项目逐字一致）。
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import {
  getQuestionPage,
  hideQuestion,
  type QuestionAdminPageQuery,
  type QuestionAdminVO,
} from '@/api/qa'
import { unwrapData, type Id, type PageDTO } from '@/api/types'
import { PERMISSION } from '@/config/permission-codes'
import type { SkeletonColumn } from '@/components/skeleton'
import { usePermission } from '@/stores/permission'
import { joinChapterSection, tableTimeFormatter } from './components/table-helpers'

definePage({ meta: { title: '问答管理' } })

/** 按钮级权限：隐藏/显示问答要求 learning:manage（后端已校验） */
const { has } = usePermission()

/**
 * 表格列宽（首屏骨架与真实表格共用，说明见 `order/index.vue` 的同一段注释）。
 * 顺序与本文件模板里的 `el-table-column` 一一对应：序号 / 问题标题 / 课程所属章节 /
 * 课程名称 / 课程分类 / 提问学员昵称 / 回答数量 / 提问时间 / 用户端状态 / 问题状态 / 操作。
 */
const COLUMNS: SkeletonColumn[] = [
  { width: 100 },
  { minWidth: 300 },
  { width: 350 },
  { width: 350 },
  { width: 350 },
  { minWidth: 150 },
  { minWidth: 150 },
  { minWidth: 220 },
  { minWidth: 140 },
  { minWidth: 150 },
  { minWidth: 115 },
]

const router = useRouter()

/** 查询条件（分页参数名必须是 `pageNo` / `pageSize`，写成 `page` 会被后端直接忽略） */
const query = ref<QuestionAdminPageQuery & { pageNo: number; pageSize: number }>({
  pageNo: 1,
  pageSize: 10,
})

/**
 * 问题状态下拉用字符串存：`el-select` 清空时给的是 `''`，
 * 直接绑到 `number` 字段上会把空串发给后端（Integer 转换失败）。取数时再归一成 0/1。
 */
const statusValue = ref('')

/** 提问时间区间：`el-date-picker` 的 v-model 单独存，取数时摊进 query（后端要 `yyyy-MM-dd HH:mm:ss`） */
const timeRange = ref<[string, string] | null>(null)

const { data, loading, run } = useRequest(
  () =>
    getQuestionPage({
      ...query.value,
      status: statusValue.value === '' ? undefined : Number(statusValue.value),
      beginTime: timeRange.value?.[0],
      endTime: timeRange.value?.[1],
    }),
  { formatResult: unwrapData<PageDTO<QuestionAdminVO>> },
)

/** 列表行：请求失败 / 未返回 data 时退回空数组，表格显示空状态而不是白屏 */
const rows = computed<QuestionAdminVO[]>(() => data.value?.list ?? [])
const total = computed<number>(() => data.value?.total ?? 0)

/** 问题状态字典（与老项目 `questionsData` 一致：1 已查看 / 0 未查看） */
const statusOptions = [
  { label: '已查看', value: '1' },
  { label: '未查看', value: '0' },
]

/** 搜索：条件变了要从第 1 页开始 */
function handleSearch(): void {
  query.value.pageNo = 1
  run()
}

/** 重置：清空所有筛选项并回到第 1 页（老项目重置后还会刷一次列表） */
function handleReset(): void {
  query.value.courseName = undefined
  statusValue.value = ''
  timeRange.value = null
  query.value.pageNo = 1
  run()
}

function handlePageChange(pageNo: number): void {
  query.value.pageNo = pageNo
  run()
}

function handleSizeChange(pageSize: number): void {
  query.value.pageSize = pageSize
  query.value.pageNo = 1
  run()
}

/** 查看详情：id 是雪花号，原样以字符串放进 query（绝不 Number，会丢精度） */
function handleView(id: Id): void {
  void router.push({ path: '/interactive/details', query: { id: String(id) } })
}

/** 显示：后端不需要二次确认，直接调（老项目同此） */
async function handleShow(id: Id): Promise<void> {
  try {
    await hideQuestion(id, false)
    ElMessage.success('该条问答已显示')
    run()
  } catch {
    // 失败提示由 axios 响应拦截器统一处理，页面不再弹错
  }
}

/** 隐藏：会连带隐藏该问题下的回答与评价，先确认（文案与老项目逐字一致） */
async function handleHide(id: Id): Promise<void> {
  try {
    await ElMessageBox.confirm('此操作将隐藏该条提问及所属的回答和评价，是否继续隐藏？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return // 用户取消
  }

  try {
    await hideQuestion(id, true)
    ElMessage.success('该条问答已隐藏')
    run()
  } catch {
    // 同上
  }
}
</script>

<template>
  <div>
    <!-- 查询区 -->
    <div class="page-card query-form">
      <el-form :inline="true" :model="query">
        <el-form-item label="问题状态">
          <el-select v-model="statusValue" placeholder="请选择" clearable>
            <el-option
              v-for="item in statusOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="课程名称">
          <el-input v-model="query.courseName" placeholder="请输入" clearable />
        </el-form-item>
        <el-form-item label="提问时间">
          <el-date-picker
            v-model="timeRange"
            type="datetimerange"
            format="YYYY-MM-DD HH:mm:ss"
            value-format="YYYY-MM-DD HH:mm:ss"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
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
      <div class="fx-sb marg-bt-15">
        <span class="ft-16 ft-wt-600">问答管理</span>
      </div>

      <!-- 首屏骨架：仅当"加载中且尚无数据"；翻页时表格保留上一页数据 + v-loading 遮罩，不替换 -->
      <SkeletonBlock
        v-if="loading && rows.length === 0"
        variant="table"
        :columns="COLUMNS"
        :rows="query.pageSize"
      />

      <el-table v-else v-loading="loading" :data="rows" border stripe>
        <el-table-column type="index" label="序号" align="center" width="100" />

        <el-table-column label="问题标题" min-width="300">
          <template #default="{ row }">
            <div class="text-ellipsis-2">
              <el-popover
                v-if="row.description"
                placement="bottom-start"
                :width="300"
                trigger="hover"
                :content="`问题描述：${row.description}`"
              >
                <template #reference>{{ row.title }}</template>
              </el-popover>
              <span v-else>{{ row.title }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="课程所属章节" width="350">
          <template #default="{ row }">
            {{ joinChapterSection(row.chapterName, row.sectionName) }}
          </template>
        </el-table-column>

        <el-table-column prop="courseName" label="课程名称" width="350" />
        <el-table-column prop="categoryName" label="课程分类" width="350" />
        <el-table-column prop="userName" label="提问学员昵称" min-width="150" />
        <el-table-column prop="answerTimes" label="回答数量" sortable min-width="150" />

        <el-table-column
          prop="createTime"
          label="提问时间"
          min-width="220"
          :formatter="tableTimeFormatter"
        />

        <el-table-column label="用户端状态" min-width="140">
          <template #default="{ row }">{{ row.hidden ? '隐藏' : '显示' }}</template>
        </el-table-column>

        <el-table-column label="问题状态" min-width="150">
          <template #default="{ row }">{{ row.status === 0 ? '未查看' : '已查看' }}</template>
        </el-table-column>

        <el-table-column label="操作" fixed="right" align="center" min-width="115">
          <template #default="{ row }">
            <el-button link type="primary" @click="handleView(row.id)">查看</el-button>
            <el-button
              v-if="!row.hidden && has(PERMISSION.LEARNING_MANAGE)"
              link
              type="danger"
              @click="handleHide(row.id)"
            >
              隐藏
            </el-button>
            <el-button
              v-else-if="has(PERMISSION.LEARNING_MANAGE)"
              link
              type="primary"
              @click="handleShow(row.id)"
            >
              显示
            </el-button>
          </template>
        </el-table-column>

        <template #empty>
          <el-empty description="暂无数据" />
        </template>
      </el-table>

      <el-pagination
        v-if="total > 0"
        class="mt-15px fx-ct"
        layout="total, sizes, prev, pager, next, jumper"
        :total="total"
        :current-page="query.pageNo"
        :page-size="query.pageSize"
        :page-sizes="[10, 20, 30, 40]"
        @current-change="handlePageChange"
        @size-change="handleSizeChange"
      />
    </div>
  </div>
</template>
