/**
 * 路由表组装（纯函数，可单测）——与用户端 `TJ_Project_Protal/src/router/build-routes.ts` 同构。
 *
 * 为什么单独抽出来：
 *   `src/router/index.ts` 需要 `virtual:generated-layouts` 提供的 `setupLayouts`，
 *   而该虚拟模块在 vitest 下无法解析。把顺序逻辑放在这个不依赖虚拟模块的文件里，
 *   测试就能直接断言**真实实现**，而不是复刻一份等价代码。
 */
import type { RouteRecordRaw } from 'vue-router'

/** 后台根路径重定向到工作台。 */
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

/** 过滤根路径，避免文件式路由覆盖显式首页重定向。 */
export function getPageRoutes(autoRoutes: readonly RouteRecordRaw[]): RouteRecordRaw[] {
  return autoRoutes.filter((route) => route.path !== '/')
}
