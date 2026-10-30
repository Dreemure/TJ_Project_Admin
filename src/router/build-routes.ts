/**
 * 路由表组装（纯函数，可单测）——与用户端 `TJ_Project_Protal/src/router/build-routes.ts` 同构。
 *
 * 为什么单独抽出来：
 *   `src/router/index.ts` 需要 `virtual:generated-layouts` 提供的 `setupLayouts`，
 *   而该虚拟模块在 vitest 下无法解析。把顺序逻辑放在这个不依赖虚拟模块的文件里，
 *   测试就能直接断言**真实实现**，而不是复刻一份等价代码。
 */
import type { RouteRecordRaw } from 'vue-router'

/** 后台首页是工作台；`/` 必须重定向过去，否则会渲染 `src/pages/index.vue` 这个空壳 */
const homeRedirect: RouteRecordRaw = {
  path: '/',
  redirect: '/main',
}

/** 兜底路由必须放在**最后**，否则会吃掉所有文件式路由 */
const catchAllRedirect: RouteRecordRaw = {
  path: '/:pathMatch(.*)*',
  name: 'notFound',
  redirect: '/result/404',
}

/**
 * 组装最终路由表（尚未经 `setupLayouts` 包装）。
 *
 * 顺序：首页重定向 → 文件式路由（去掉自动生成的 `/`）→ 兜底。
 */
export function buildRouteList(autoRoutes: readonly RouteRecordRaw[]): RouteRecordRaw[] {
  return [homeRedirect, ...getPageRoutes(autoRoutes), catchAllRedirect]
}

/**
 * 文件式路由生成的页面路由（已去掉自动生成的 `/`）。
 *
 * 单独导出是为了兼容 `src/stores/permission.ts`：老项目用它做基于角色的菜单过滤，
 * 这里保持同一份列表，避免两处各算一遍。
 */
export function getPageRoutes(autoRoutes: readonly RouteRecordRaw[]): RouteRecordRaw[] {
  return autoRoutes.filter((route) => route.path !== '/')
}
