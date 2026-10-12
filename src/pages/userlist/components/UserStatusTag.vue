<script setup lang="ts">
/**
 * 状态列：0 = 禁用，其余（1）= 正常。
 *
 * 老项目用两张 svg 小图标 + 文案（`iconTip forbidIcon/normalIcon`），
 * 这里用 `el-tag`：图标资源在老项目里是位图/svg 雪碧图，本项目图标统一走内联 SVG，
 * 为一个状态点再引一套图标不划算，标签语义也更直白。
 */
defineProps<{
  /** 后端 `UserStatus`：0 = 禁止使用，1 = 已激活 */
  status?: number
}>()
</script>

<template>
  <el-tag :type="status === 0 ? 'danger' : 'success'" disable-transitions>
    {{ status === 0 ? '禁用' : '正常' }}
  </el-tag>
</template>
