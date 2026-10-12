<script setup lang="ts">
/**
 * 视频预览弹窗。
 *
 * 对齐老项目 `components/Preview/index.vue` 的用途（点视频名预览），实现方式不同：
 * 老项目用腾讯云播放器 SDK 播 `psign`；本项目**不新增 npm 依赖**，所以只拿后端返回的
 * `mediaUrl` 交给原生 `<video>`；后端没给播放地址时退化成空状态（不伪造地址）。
 *
 * 接口：`GET /media/v2/medias/signature/preview?mediaId=`（tj-media，admin-only），
 * 返回 `VideoPlayVO{fileId,signature,mediaUrl}`。同样内联调用，理由见 `MediaPicker.vue` 顶部注释。
 */
import { ref, watch } from 'vue'

import { MEDIA_API_PREFIX } from '@/api/prefix'
import { unwrapData, type ApiResponse, type Id } from '@/api/types'
import request from '@/utils/request'

/** `VideoPlayVO`：播放凭证 */
interface VideoPlayVO {
  fileId?: string
  signature?: string
  mediaUrl?: string
}

const visible = defineModel<boolean>('visible', { required: true })

const props = defineProps<{
  /** 要预览的媒资 id */
  mediaId: Id | null
  /** 视频名称（弹窗标题用） */
  title?: string
}>()

const loading = ref(false)
const playUrl = ref('')

watch(visible, async (opened) => {
  playUrl.value = ''
  if (!opened || props.mediaId === null) return

  loading.value = true
  try {
    const res: ApiResponse<VideoPlayVO> = await request.get(
      `${MEDIA_API_PREFIX}/v2/medias/signature/preview`,
      { params: { mediaId: props.mediaId } },
    )
    playUrl.value = unwrapData(res)?.mediaUrl ?? ''
  } catch {
    // 拿不到凭证就走下面的空状态，不再额外提示（拦截器已经提示过一次）
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="props.title ? `视频预览：${props.title}` : '视频预览'"
    width="720px"
  >
    <div v-loading="loading" class="fx-ct video-preview">
      <video v-if="playUrl" :src="playUrl" controls class="video-player" />
      <el-empty v-else description="暂无播放地址（后端未返回 mediaUrl）" />
    </div>
  </el-dialog>
</template>

<style lang="scss" scoped>
/* 播放器尺寸是弹窗内独有的固定比例，用 SCSS 更直观 */
.video-preview {
  min-height: 320px;
}

.video-player {
  width: 100%;
  max-height: 420px;
}
</style>
