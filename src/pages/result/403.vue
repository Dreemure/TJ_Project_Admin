<script setup lang="ts">
/**
 * 403 页：登录了，但当前账号没有访问该路由的权限。
 *
 * 触发点有两处：
 *   - 侧边栏：`filterMenuList()` 直接不渲染无权限菜单；
 *   - 直接输 URL/收藏夹：`src/permission.ts` 守卫命中 `findMenuPermission()`
 *     后重定向到这里，并带上 `redirect` 方便排查。
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

definePage({
  meta: {
    layout: 'blank',
    title: '无访问权限',
  },
})

const route = useRoute()
const router = useRouter()

/** 被拦截的原始地址，仅用于展示（不自动回跳，避免死循环） */
const from = computed<string>(() => {
  const redirect = route.query.redirect
  return typeof redirect === 'string' ? redirect : ''
})
</script>

<template>
  <div class="fx-cl-ct h-screen">
    <img src="@/assets/assets-result-403.svg" alt="403" class="w-300px" />
    <p class="ft-16 ft-cl-2 marg-bt-20">抱歉，你没有访问该页面的权限</p>
    <p v-if="from" class="ft-13 ft-cl-3 marg-bt-20">被拦截的地址：{{ from }}</p>
    <div class="fx-gap-10">
      <el-button type="primary" @click="router.push('/main')">返回工作台</el-button>
      <el-button @click="router.back()">返回上一页</el-button>
    </div>
  </div>
</template>
