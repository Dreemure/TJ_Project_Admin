<script setup lang="ts">
/**
 * 空布局：登录页与 404 页用它。
 *
 * 用法（页面里声明即可，不需要在 `vite.config.ts` 里配例外）：
 * ```ts
 * definePage({ meta: { layout: 'blank' } })
 * ```
 * `vite-plugin-vue-layouts` 的 `defaultLayout` 是 `index`，其余页面自动挂主布局。
 */
</script>

<template>
  <router-view />
</template>
