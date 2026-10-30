import { setupLayouts } from 'virtual:generated-layouts'
import { createRouter, createWebHistory } from 'vue-router'
import { handleHotUpdate, routes as autoRoutes } from 'vue-router/auto-routes'

import { buildRouteList, getPageRoutes } from './build-routes'

/**
 * 文件式路由（unplugin-vue-router / vue-router 5 的 `vue-router/vite` 插件）。
 *
 * 与用户端 `TJ_Project_Protal` 的两处刻意一致：
 *   1. `createWebHistory`（老后台是 hash 模式 `createWebHashHistory`，本项目统一 history）；
 *   2. 必须 `setupLayouts(...)` 包裹路由，否则 `src/layouts/**` 不会生效
 *      （`vite.config.ts` 里 Layouts 插件的 `defaultLayout: 'index'`）。
 */
export const asyncRouterList = getPageRoutes(autoRoutes)

export const allRoutes = setupLayouts(buildRouteList(autoRoutes))

const router = createRouter({
  history: createWebHistory(),
  routes: allRoutes,
  scrollBehavior(_to, _from, savedPosition) {
    // 浏览器前进/后退恢复位置，其余回顶部（后台页面普遍较长，这点体验很重要）
    return savedPosition ?? { top: 0, behavior: 'smooth' }
  },
})

// 运行时热更新路由，无需刷新页面
if (import.meta.hot) {
  handleHotUpdate(router)
}

export default router
