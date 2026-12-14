<script setup lang="ts">
/**
 * 已上传媒资表格（迁移自 `tj-admin/src/pages/curriculum/media/components/TableList.vue`）。
 *
 * 列、文案、动作与老项目一致：序号 / 视频名称 / 大小（MB）/ 视频时长 / 上传人 / 当前引用次数 / 上传时间 / 操作。
 * 与老项目的差异（都是有意的）：
 *   1. 「当前引用次数」「上传时间」老项目写了 `sortable="custom"` 但 handler 只 `console.log`，
 *      排序根本没发给后端；这里把列名与升降序经 `PageQuery` 的 `sortBy` / `isAsc` 发给后端（见 `@/api/media`）；
 *   2. 视频名称不再拼 `' .mp4'`（老项目硬编码后缀，且文件名本身就带扩展名），改用列溢出提示；
 *   3. 删除：老项目只是把「删除」置灰（`textForbidden`）但仍能点开确认框，
 *      这里真的禁用并说明原因（被课程引用的媒资后端会拒绝删除）；
 *   4. 空状态按老项目 `components/EmptyPage` 的两套文案（搜索过 / 没搜索过），文案由父页面传入。
 */
import { ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type TableInstance } from 'element-plus'

import { deleteMedia, deleteMedias, type MediaVO } from '@/api/media'
import type { Id } from '@/api/types'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import type { SkeletonColumn } from '@/components/skeleton'
import { formatSeconds, formatTimeOrdinary } from '@/utils/datetime'

import { formatMediaSize } from './format'

const props = defineProps<{
  rows: MediaVO[]
  total: number
  pageNo: number
  pageSize: number
  loading: boolean
  /** 空状态文案（老项目按「是否搜索过」给两套提示语） */
  emptyText: string
  /** 首屏骨架列宽（与下面的 `el-table-column` 一一对应，由页面提供） */
  columns: SkeletonColumn[]
}>()

const tableRef = ref<TableInstance>()
const selectedIds = ref<Id[]>([])
const batchDeleting = ref(false)

watch(
  () => props.rows,
  () => {
    selectedIds.value = []
    tableRef.value?.clearSelection()
  },
)

/** 已被课程引用的视频禁止勾选，避免误选后触发后端整批拒绝 */
function isRowSelectable(row: MediaVO): boolean {
  return (row.useTimes ?? 0) === 0
}

function handleSelectionChange(selection: MediaVO[]): void {
  selectedIds.value = selection.map((item) => item.id)
}

/**
 * 只往上传 id / 排序字段，不传整行。
 *
 * el-table-column 的作用域插槽里 `row` 的类型是 `DefaultRow = Record<PropertyKey, any>`
 * （列组件的泛型跟父表格的 `data` 不联动），把整行传给 `MediaVO` 参数会报类型不匹配；
 * 页面拿到 id 后用 `sameId` 在自己的列表里找那一行（项目规范也是"传 id、用 sameId 比较"）。
 */
const emit = defineEmits<{
  (e: 'refresh'): void
  (e: 'page-change', pageNo: number): void
  (e: 'size-change', pageSize: number): void
  (e: 'sort-change', payload: { prop?: string | null; order?: string | null }): void
  (e: 'preview', id: Id): void
}>()

/**
 * 上传时间列。
 *
 * 不用 `@/utils/format` 的 `formatTime` 当 el-table 的 `:formatter`：
 * el-table 的 formatter 返回类型是 `VNode | string`（不含 `null`），而 `formatTime` 解析不出时间时返回 `null`，
 * 直接绑会过不了类型检查。这里改用 `formatTimeOrdinary`（与老项目 `formatTime` 同一口径：`2026.10.12 14:03:45`）。
 */
function formatUploadTime(value?: string): string {
  return formatTimeOrdinary(value) ?? '-'
}

function handlePreview(id: Id): void {
  emit('preview', id)
}

function handleSortChange(payload: { prop?: string | null; order?: string | null }): void {
  emit('sort-change', payload)
}

/** 删除：确认框文案与老项目一致（老项目用的是自定义 Delete 弹层，本项目按规范用 ElMessageBox） */
async function handleDelete(id: Id): Promise<void> {
  try {
    await ElMessageBox.confirm('此操作将删除该视频，是否继续？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    // 用户点了「取消」
    return
  }

  try {
    await deleteMedia(id)
  } catch {
    // 失败提示由响应拦截器统一负责，页面不再弹错
    return
  }

  ElMessage.success('删除成功!')
  emit('refresh')
}

/** 批量删除：二次确认后调用 `DELETE /media/v2/medias?ids=...` */
async function handleBatchDelete(): Promise<void> {
  if (selectedIds.value.length === 0) return
  const ids = [...selectedIds.value]
  try {
    await ElMessageBox.confirm(`此操作将删除已选中的 ${ids.length} 个视频，是否继续？`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }

  batchDeleting.value = true
  try {
    await deleteMedias(ids)
  } catch {
    return
  } finally {
    batchDeleting.value = false
  }

  selectedIds.value = []
  tableRef.value?.clearSelection()
  ElMessage.success(`成功删除 ${ids.length} 个视频!`)
  emit('refresh')
}
</script>

<template>
  <div>
    <div v-if="rows.length > 0" class="fx-sb fx-al-ct marg-bt-12">
      <div class="fx-al-ct" style="gap: 12px">
        <el-button
          type="danger"
          plain
          :disabled="selectedIds.length === 0"
          :loading="batchDeleting"
          @click="handleBatchDelete"
        >
          批量删除{{ selectedIds.length > 0 ? `（${selectedIds.length}）` : '' }}
        </el-button>
        <span class="ft-12 ft-cl-2">
          {{
            selectedIds.length > 0
              ? `已选 ${selectedIds.length} 项`
              : '已被课程引用的视频不可勾选删除'
          }}
        </span>
      </div>
    </div>

    <!-- 首屏骨架：仅当"加载中且尚无数据"；翻页 / 排序 / 切回页签时表格保留旧数据 + v-loading 遮罩 -->
    <SkeletonBlock
      v-if="loading && rows.length === 0"
      variant="table"
      :columns="columns"
      :rows="pageSize"
    />

    <el-table
      v-else
      ref="tableRef"
      v-loading="loading"
      :data="rows"
      row-key="id"
      border
      stripe
      @sort-change="handleSortChange"
      @selection-change="handleSelectionChange"
    >
      <el-table-column type="selection" width="55" align="center" :selectable="isRowSelectable" />
      <el-table-column type="index" label="序号" width="80" align="center" />
      <el-table-column label="视频名称" min-width="260" show-overflow-tooltip>
        <template #default="{ row }">{{ row.filename ?? '-' }}</template>
      </el-table-column>
      <el-table-column label="大小（MB）" min-width="120">
        <template #default="{ row }">{{ formatMediaSize(row.size) }}</template>
      </el-table-column>
      <el-table-column label="视频时长" min-width="120">
        <template #default="{ row }">{{ formatSeconds(row.duration) }}</template>
      </el-table-column>
      <el-table-column prop="creater" label="上传人" min-width="140" show-overflow-tooltip />
      <el-table-column prop="useTimes" label="当前引用次数" min-width="140" sortable="custom" />
      <el-table-column prop="createTime" label="上传时间" min-width="180" sortable="custom">
        <template #default="{ row }">{{ formatUploadTime(row.createTime) }}</template>
      </el-table-column>
      <el-table-column label="操作" fixed="right" align="center" width="140">
        <template #default="{ row }">
          <el-button link type="primary" @click="handlePreview(row.id)">预览</el-button>
          <el-tooltip
            :disabled="!row.useTimes"
            content="该视频已被课程引用，不能删除"
            placement="top"
          >
            <span>
              <el-button
                link
                type="primary"
                :disabled="(row.useTimes ?? 0) > 0"
                @click="handleDelete(row.id)"
                >删除</el-button
              >
            </span>
          </el-tooltip>
        </template>
      </el-table-column>

      <template #empty>
        <el-empty :description="emptyText" />
      </template>
    </el-table>

    <el-pagination
      v-if="total > 0"
      class="marg-tp-15 fx-ct"
      layout="total, sizes, prev, pager, next, jumper"
      :total="total"
      :current-page="pageNo"
      :page-size="pageSize"
      :page-sizes="[10, 20, 30, 40]"
      @current-change="emit('page-change', $event)"
      @size-change="emit('size-change', $event)"
    />
  </div>
</template>
