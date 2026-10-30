<script setup lang="ts">
/**
 * 404 页（迁移自 `tj-admin/src/pages/result/404/index.vue`）。
 *
 * 老项目用一张 `assets-result-404.svg` 插图 + 按钮回首页；
 * 本项目直接复用老项目搬过来的同一张 svg（`src/assets/assets-result-404.svg`）。
 */
import { useRouter } from 'vue-router'

definePage({
  meta: {
    layout: 'blank',
    title: '页面不存在',
  },
})

const router = useRouter()
</script>

<template>
  <div class="fx-cl-ct h-screen">
    <img src="@/assets/assets-result-404.svg" alt="404" class="w-300px" />
    <p class="ft-16 ft-cl-2 marg-bt-20">抱歉，你访问的页面不存在或已被移除</p>
    <el-button type="primary" @click="router.push('/main')">返回工作台</el-button>
  </div>
</template>
