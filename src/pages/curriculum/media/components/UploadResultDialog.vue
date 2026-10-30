<script setup lang="ts">
/**
 * 上传结束汇总弹层（老项目 `tj-admin/src/components/Video/index.vue`）。
 *
 * 老项目那份弹层的标题误写成「确认隐藏」，文案写死了「0 个视频上传失败」（失败数根本没统计）；
 * 这里标题改成「上传完成」，成功 / 失败数量按真实队列统计 —— 句子结构与中文文案保持一致，
 * 只把明显写错的两处改对。
 */
import { computed } from 'vue'

const props = defineProps<{
  /** 弹层显隐（`v-model:visible`） */
  visible: boolean
  successCount: number
  failedCount: number
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
}>()

const dialogVisible = computed({
  get: () => props.visible,
  set: (value: boolean) => emit('update:visible', value),
})

const totalCount = computed(() => props.successCount + props.failedCount)

function handleClose(): void {
  emit('update:visible', false)
}
</script>

<template>
  <el-dialog v-model="dialogVisible" title="上传完成" width="420px">
    <div class="ft-16">共上传{{ totalCount }}个视频</div>
    <div class="ft-14 ft-cl-2 mt-10px">
      {{ successCount }}个视频上传成功，{{ failedCount }}个视频上传失败
    </div>
    <template #footer>
      <el-button type="primary" @click="handleClose">我知道了</el-button>
    </template>
  </el-dialog>
</template>
