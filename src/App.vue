<script setup lang="ts">
/**
 * 应用根组件。
 *
 * 与用户端 `TJ_Project_Protal/src/App.vue` 的差异：Element Plus 的 `ElMessage` /
 * `ElMessageBox` 是**命令式**调用的（在 `utils/request.ts` 里），不需要在这里挂组件；
 * 所以根组件只留一个 `router-view`。
 */
</script>

<template>
  <router-view />
</template>

<style lang="scss" scoped></style>
