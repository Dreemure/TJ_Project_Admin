<script setup lang="ts">
/**
 * 笔记管理列表（迁移自 `tj-admin/src/pages/note/index.vue` + `components/{Search,TableList}.vue`）。
 *
 * 与老项目的差异（字段对齐 + 去 bug）：
 *   - "点赞次数"列：老项目渲染的是 `answerAmount`（`NoteAdminVO` 里根本没有该字段，永远显示 0），
 *     这里按**真实字段名** `likedTimes` 取值；
 *   - "引用次数"列：老项目读 `usedTimes`，字段名没错，但 `NoteAdminVO` 目前也不返回它；
 *     两列都用 `?? 0` 兜底并在接口层写明了后端缺口（见 `src/api/note.ts` 的 `NoteAdminVO` 注释），
 *     后端补上字段后前端无需再改；
 *   - "课程名称"筛选项：老项目标签写"课程名称"、字段却绑 `searchData.name`（`NoteAdminPageQuery.name`
 *     确实就是它，这里保持一致并把类型标出来）；
 *   - 状态筛选：后端 `hidden` 是 `Boolean`，用 `'true' / 'false'` 字符串经下拉绑定再归一，
 *     避免 `el-select` 清空时把空串发给后端。
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import { getNotePage, hideNote, type NoteAdminPageQuery, type NoteAdminVO } from '@/api/note'
import { unwrapData, type Id, type PageDTO } from '@/api/types'
import { PERMISSION } from '@/config/permission-codes'
import type { SkeletonColumn } from '@/components/skeleton'
import { usePermission } from '@/stores/permission'
import { joinChapterSection, tableTimeFormatter } from '../components/table-helpers'

definePage({ meta: { title: '笔记管理' } })

/**
 * 表格列宽（首屏骨架与真实表格共用，说明见 `order/index.vue` 的同一段注释）。
 * 顺序与本文件模板里的 `el-table-column` 一一对应：序号 / 课程名称 / 所属章节 / 笔记内容 /
 * 笔记作者 / 发布时间 / 引用次数 / 点赞次数 / 状态 / 操作。
 */
const COLUMNS: SkeletonColumn[] = [
  { width: 100 },
  { minWidth: 350 },
  { width: 350 },
  { width: 350 },
  { width: 180 },
  { minWidth: 220 },
  { minWidth: 150 },
  { minWidth: 150 },
  { minWidth: 100 },
  { minWidth: 115 },
]

const router = useRouter()
/** 按钮级权限：隐藏/显示笔记要求 learning:manage（后端已校验） */
const { has } = usePermission()

/** 查询条件（分页参数名必须是 `pageNo` / `pageSize`） */
const query = ref<NoteAdminPageQuery & { pageNo: number; pageSize: number }>({
  pageNo: 1,
  pageSize: 10,
})

/** 状态下拉用字符串存（与老项目 `showStautsData` 的 0 显示 / 1 隐藏 等价，取数时归一成 boolean） */
const hiddenValue = ref('')

/** 笔记发布时间区间 */
const timeRange = ref<[string, string] | null>(null)

const { data, loading, run } = useRequest(
  () =>
    getNotePage({
      ...query.value,
      hidden: hiddenValue.value === '' ? undefined : hiddenValue.value === 'true',
      beginTime: timeRange.value?.[0],
      endTime: timeRange.value?.[1],
    }),
  { formatResult: unwrapData<PageDTO<NoteAdminVO>> },
)

/** 列表行：请求失败 / 未返回 data 时退回空数组，表格显示空状态而不是白屏 */
const rows = computed<NoteAdminVO[]>(() => data.value?.list ?? [])
const total = computed<number>(() => data.value?.total ?? 0)

/** 状态字典：0 显示 / 1 隐藏（后端字段是布尔，`false` = 显示） */
const statusOptions = [
  { label: '显示', value: 'false' },
  { label: '隐藏', value: 'true' },
]

function handleSearch(): void {
  query.value.pageNo = 1
  run()
}

/** 重置：清空筛选项并回到第 1 页 */
function handleReset(): void {
  query.value.name = undefined
  hiddenValue.value = ''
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

/** 查看详情：id 是雪花号，原样以字符串放进 query */
function handleView(id: Id): void {
  void router.push({ path: '/interactive/note/details', query: { id: String(id) } })
}

/** 显示：无需二次确认，直接调（老项目同此） */
async function handleShow(id: Id): Promise<void> {
  try {
    await hideNote(id, false)
    ElMessage.success('该条笔记已显示')
    run()
  } catch {
    // 失败提示由 axios 响应拦截器统一处理，页面不再弹错
  }
}

/** 隐藏：先确认（文案与老项目逐字一致） */
async function handleHide(id: Id): Promise<void> {
  try {
    await ElMessageBox.confirm('此操作将隐藏该条笔记，是否继续隐藏？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return // 用户取消
  }

  try {
    await hideNote(id, true)
    ElMessage.success('该条笔记已隐藏')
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
        <el-form-item label="状态">
          <el-select v-model="hiddenValue" placeholder="请选择" clearable>
            <el-option
              v-for="item in statusOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="课程名称">
          <el-input v-model="query.name" placeholder="请输入" clearable />
        </el-form-item>
        <el-form-item label="笔记发布时间">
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
        <span class="ft-16 ft-wt-600">笔记管理</span>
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

        <el-table-column prop="courseName" label="课程名称" min-width="350" />

        <el-table-column label="所属章节" width="350">
          <template #default="{ row }">
            {{ joinChapterSection(row.chapterName, row.sectionName) }}
          </template>
        </el-table-column>

        <el-table-column label="笔记内容" width="350">
          <template #default="{ row }">
            <div class="text-ellipsis-2">
              <el-popover
                v-if="(row.content?.length ?? 0) > 50"
                placement="top-start"
                :width="300"
                trigger="hover"
                :content="row.content"
              >
                <template #reference>{{ row.content }}</template>
              </el-popover>
              <span v-else>{{ row.content }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="authorName" label="笔记作者" width="180" />

        <el-table-column
          prop="createTime"
          label="发布时间"
          min-width="220"
          :formatter="tableTimeFormatter"
        />

        <!-- 引用次数：字段名对（usedTimes），但 NoteAdminVO 目前不返回，后端补齐即自动生效 -->
        <el-table-column prop="usedTimes" label="引用次数" sortable min-width="150">
          <template #default="{ row }">{{ row.usedTimes ?? 0 }}</template>
        </el-table-column>

        <!-- 点赞次数：老项目读的是 answerAmount（VO 里不存在），这里改成真实字段 likedTimes -->
        <el-table-column prop="likedTimes" label="点赞次数" sortable min-width="150">
          <template #default="{ row }">{{ row.likedTimes ?? 0 }}</template>
        </el-table-column>

        <el-table-column label="状态" min-width="100">
          <template #default="{ row }">{{ row.hidden ? '隐藏' : '显示' }}</template>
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
