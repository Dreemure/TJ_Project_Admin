<script setup lang="ts">
/**
 * 列表里的用户头像 / 教师形象照。
 *
 * 与老项目的差异：老项目点头像弹一个自写的 `ImageMagnify` 放大组件，
 * 这里直接用 `el-image` 自带的预览（点击放大、ESC / 蒙层关闭），少维护一个组件。
 *
 * 后端 `icon` / `photo` 经常是空串或外链失效，所以必须有 `#error` 占位，
 * 否则表格里会出现浏览器的默认破图图标。
 */
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    /** 图片地址：学员/后台用户用 `icon`，教师用 `photo` */
    src?: string
    /** 名字，用于加载失败时的首字占位 */
    name?: string
    /** 头像边长（px） */
    size?: number
  }>(),
  { src: '', name: '', size: 40 },
)

/** 预览列表：没有图片时给空数组，`el-image` 会走 `#error` 分支 */
const previewList = computed<string[]>(() => (props.src ? [props.src] : []))
</script>

<template>
  <el-image
    class="user-avatar"
    :style="{ width: `${size}px`, height: `${size}px` }"
    :src="src"
    :preview-src-list="previewList"
    :preview-teleported="true"
    hide-on-click-modal
    fit="cover"
  >
    <template #error>
      <div class="user-avatar__fallback">{{ (name || '?').slice(0, 1) }}</div>
    </template>
  </el-image>
</template>

<style lang="scss" scoped>
.user-avatar {
  flex: none;
  border-radius: 50%;
  overflow: hidden;
}

.user-avatar__fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-font3);
  background-color: var(--color-background2);
}
</style>
