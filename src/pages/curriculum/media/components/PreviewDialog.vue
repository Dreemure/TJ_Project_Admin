<script setup lang="ts">
/**
 * 视频预览弹层（老项目 `tj-admin/src/components/Preview/index.vue`）。
 *
 * 老项目用腾讯云 `TCPlayer`（CDN 全局变量，appID 写死 `1312394356`）播放，
 * 本项目不引播放器 SDK，退化成**原生 `<video>` 播 `VideoPlayVO.mediaUrl`**；
 * 接口返回的 `signature`（`psign`）只有 TCPlayer 用得上，这里只把 `fileId` 显示出来便于排查。
 *
 * 老项目那条 `/video/:id` 独立路由对应的 `pages/curriculum/media/video.vue` 是 **0 字节空文件**
 * （`docs/tj-admin-inventory.md` §1 / §6.10），本项目不复刻该路由，预览一律走这个弹层。
 */
import { computed, ref, watch } from 'vue'

import { getPreviewSignature, type MediaVO, type VideoPlayVO } from '@/api/media'
import type { Id } from '@/api/types'

const props = defineProps<{
  /** 弹层显隐（`v-model:visible`） */
  visible: boolean
  /** 当前预览的媒资；没有选中时不发请求 */
  media?: MediaVO | null
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
}>()

const loading = ref(false)
const failed = ref(false)
const playInfo = ref<VideoPlayVO | null>(null)
const videoRef = ref<HTMLVideoElement | null>(null)

const dialogVisible = computed({
  get: () => props.visible,
  set: (value: boolean) => emit('update:visible', value),
})

const title = computed(() => (props.media?.filename ? `预览：${props.media.filename}` : '预览'))

/** 取预览签名：接口失败时提示由响应拦截器负责，这里只切到空状态 */
async function loadPlayInfo(mediaId: Id): Promise<void> {
  loading.value = true
  failed.value = false
  playInfo.value = null
  try {
    const res = await getPreviewSignature(mediaId)
    playInfo.value = res?.data ?? null
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

// 打开弹层且拿到了媒资 id 才请求（规范：id 缺失时直接空状态，不发请求）
watch(
  () => [props.visible, props.media?.id ?? null] as const,
  ([visible, mediaId]) => {
    if (!visible || mediaId === null) return
    void loadPlayInfo(mediaId)
  },
  { immediate: true },
)

/** 关闭弹层后停掉播放：原生 video 不随弹层隐藏而暂停，声音会继续放 */
function handleClosed(): void {
  videoRef.value?.pause()
}
</script>

<template>
  <el-dialog v-model="dialogVisible" :title="title" width="60%" @closed="handleClosed">
    <div v-loading="loading" class="preview-box">
      <video
        v-if="playInfo?.mediaUrl"
        ref="videoRef"
        class="preview-video"
        :src="playInfo.mediaUrl"
        controls
        preload="auto"
      />
      <el-empty
        v-else-if="!loading"
        :description="
          failed ? '预览地址获取失败，请检查后端服务是否已启动' : '该媒资没有可播放的地址'
        "
      />
    </div>

    <p v-if="playInfo?.fileId" class="ft-12 ft-cl-2 mt-10px">
      腾讯云点播 fileId：{{ playInfo.fileId }}（本项目未接入 TCPlayer，签名参数仅作排查用）
    </p>
  </el-dialog>
</template>

<style lang="scss" scoped>
/* 弹层在加载 / 空状态之间切换时高度会跳，给个最小高度稳住 */
.preview-box {
  min-height: 180px;
}

.preview-video {
  width: 100%;
  max-height: 60vh;
  background-color: var(--color-black);
}
</style>
