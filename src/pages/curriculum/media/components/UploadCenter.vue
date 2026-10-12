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
}>()

/** 客户端分页：队列是浏览器内存里的数据，不走后端分页 */
const pageNo = ref(1)
const pageSize = ref(10)

const total = computed(() => props.tasks.length)

const pageRows = computed(() => {
  const start = (pageNo.value - 1) * pageSize.value
  return props.tasks.slice(start, start + pageSize.value)
})

// 队列变短（上传成功会被摘掉行）后当前页可能越界，回退到最后一页，避免出现"空白页"
watch(total, () => {
  const maxPage = Math.max(1, Math.ceil(total.value / pageSize.value))
  if (pageNo.value > maxPage) pageNo.value = maxPage
})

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
      description="老项目用腾讯云点播 SDK 分片上传，支持暂停 / 续传；本项目未引入该 SDK（不允许新增 npm 依赖），只提供「取消」与失败后的「重新上传」。"
    />

    <el-table :data="pageRows" border stripe>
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
