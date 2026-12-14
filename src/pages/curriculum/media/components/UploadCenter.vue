<script setup lang="ts">
/**
 * 上传中列表（迁移自 `tj-admin/src/pages/curriculum/media/components/UploadCenter.vue`）。
 *
 * 列与老项目一致：序号 / 视频名称 / 大小（MB）/ 状态（进度条）/ 操作。
 * 与老项目的差异（都是有意的）：
 *   1. **不迁移「选择」列与「批量暂停 / 批量删除」**：老项目那两个按钮是注释掉的，
 *      选择列的 `@selection-change` 挂在 `el-table-column` 上（Vue 直接忽略），等于没有；
 *   2. 老项目的「上传 / 暂停」是腾讯云点播 SDK 的续传能力（`uploader.cancel()` + 重新 `tcVod.upload()`），
 *      本项目没有该 SDK，退化成「取消」（真实 abort 传输）与失败后的「重新上传」（整文件重传）；
 *   3. 分页修正为**真正能用的**客户端分页：老项目 `handleSizeChange` / `handleCurrentChange`
 *      引用了组件里不存在的 `baseData`，一翻页就 ReferenceError。
 */
import { computed, ref, watch } from 'vue'
import type { TableInstance } from 'element-plus'

import { formatMediaSize } from './format'
import type { MediaUploadTask } from './types'

const props = defineProps<{
  /** 上传队列（页面维护，含进度与状态） */
  tasks: MediaUploadTask[]
}>()

const emit = defineEmits<{
  (e: 'cancel', uid: number): void
  (e: 'retry', uid: number): void
  (e: 'remove', uid: number): void
  (e: 'batch-cancel', uids: number[]): void
  (e: 'batch-retry', uids: number[]): void
  (e: 'batch-remove', uids: number[]): void
  (e: 'retry-all-failed'): void
  (e: 'clear-inactive'): void
}>()

const tableRef = ref<TableInstance>()
const selectedUids = ref<number[]>([])

/** 客户端分页：队列是浏览器内存里的数据，不走后端分页 */
const pageNo = ref(1)
const pageSize = ref(10)

const total = computed(() => props.tasks.length)

const pageRows = computed(() => {
  const start = (pageNo.value - 1) * pageSize.value
  return props.tasks.slice(start, start + pageSize.value)
})

const selectedTasks = computed(() => {
  const uidSet = new Set(selectedUids.value)
  return props.tasks.filter((item) => uidSet.has(item.uid))
})

const selectedUploadingUids = computed(() =>
  selectedTasks.value.filter((item) => item.status === 'uploading').map((item) => item.uid),
)

const selectedRetryableUids = computed(() =>
  selectedTasks.value
    .filter((item) => item.status === 'error' || item.status === 'canceled')
    .map((item) => item.uid),
)

const inactiveCount = computed(
  () => props.tasks.filter((item) => item.status === 'error' || item.status === 'canceled').length,
)

// 队列变化时同步回退页码并剔除已不在队列里的选中项
watch(
  () => props.tasks.map((item) => item.uid),
  (uids) => {
    const maxPage = Math.max(1, Math.ceil(uids.length / pageSize.value))
    if (pageNo.value > maxPage) pageNo.value = maxPage
    const valid = new Set(uids)
    selectedUids.value = selectedUids.value.filter((uid) => valid.has(uid))
  },
)

function handleSelectionChange(selection: MediaUploadTask[]): void {
  selectedUids.value = selection.map((item) => item.uid)
}

function handleBatchCancel(): void {
  if (selectedUploadingUids.value.length === 0) return
  emit('batch-cancel', [...selectedUploadingUids.value])
}

function handleBatchRetry(): void {
  if (selectedRetryableUids.value.length === 0) return
  emit('batch-retry', [...selectedRetryableUids.value])
}

function handleBatchRemove(): void {
  if (selectedUids.value.length === 0) return
  const uids = [...selectedUids.value]
  tableRef.value?.clearSelection()
  selectedUids.value = []
  emit('batch-remove', uids)
}

function handlePageChange(value: number): void {
  pageNo.value = value
}

function handleSizeChange(value: number): void {
  pageSize.value = value
  pageNo.value = 1
}
</script>

<template>
  <div>
    <el-alert
      class="marg-bt-15"
      type="info"
      :closable="false"
      title="上传走后端文件接口直传（POST /media/v2/files）"
      description="支持批量取消、失败重试与批量移出队列；未接入云端分片续传 SDK，取消后需重新上传整个文件。"
    />

    <div v-if="tasks.length > 0" class="fx-sb fx-al-ct marg-bt-12">
      <div class="fx-al-ct" style="gap: 8px">
        <el-button
          type="warning"
          plain
          :disabled="selectedUploadingUids.length === 0"
          @click="handleBatchCancel"
        >
          批量取消{{
            selectedUploadingUids.length > 0 ? `（${selectedUploadingUids.length}）` : ''
          }}
        </el-button>
        <el-button
          type="primary"
          plain
          :disabled="selectedRetryableUids.length === 0"
          @click="handleBatchRetry"
        >
          批量重试{{
            selectedRetryableUids.length > 0 ? `（${selectedRetryableUids.length}）` : ''
          }}
        </el-button>
        <el-button
          type="danger"
          plain
          :disabled="selectedUids.length === 0"
          @click="handleBatchRemove"
        >
          批量删除{{ selectedUids.length > 0 ? `（${selectedUids.length}）` : '' }}
        </el-button>
      </div>

      <div v-if="inactiveCount > 0" class="fx-al-ct" style="gap: 8px">
        <el-button link type="primary" @click="emit('retry-all-failed')">
          全部重试（{{ inactiveCount }}）
        </el-button>
        <el-button link type="danger" @click="emit('clear-inactive')">清空失败/已取消</el-button>
      </div>
    </div>

    <el-table
      ref="tableRef"
      :data="pageRows"
      row-key="uid"
      border
      stripe
      @selection-change="handleSelectionChange"
    >
      <el-table-column type="selection" width="55" align="center" :reserve-selection="true" />
      <el-table-column type="index" label="序号" width="80" align="center" />
      <el-table-column prop="name" label="视频名称" min-width="220" show-overflow-tooltip />
      <el-table-column label="大小（MB）" min-width="120">
        <template #default="{ row }">{{ formatMediaSize(row.size) }}</template>
      </el-table-column>
      <el-table-column label="状态" min-width="220">
        <template #default="{ row }">
          <div v-if="row.status === 'uploading' || row.status === 'saving'" class="fx-al-ct">
            <el-progress :percentage="row.percent" />
            <span v-if="row.status === 'saving'" class="ft-12 ft-cl-2 marg-lf-10">登记中…</span>
          </div>
          <span v-else-if="row.status === 'error'" class="ft-cl-err">{{
            row.error || '上传失败'
          }}</span>
          <span v-else class="ft-cl-2">已取消</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" fixed="right" align="center" width="180">
        <template #default="{ row }">
          <el-button
            v-if="row.status === 'uploading'"
            link
            type="primary"
            @click="emit('cancel', row.uid)"
            >取消</el-button
          >
          <el-button
            v-else-if="row.status === 'error' || row.status === 'canceled'"
            link
            type="primary"
            @click="emit('retry', row.uid)"
            >重新上传</el-button
          >
          <el-button link type="primary" @click="emit('remove', row.uid)">删除</el-button>
        </template>
      </el-table-column>

      <template #empty>
        <el-empty description="没有正在上传的视频" />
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
      @current-change="handlePageChange"
      @size-change="handleSizeChange"
    />
  </div>
</template>
