/**
 * 路由组装单元测试。
 *
 * 为什么测这个文件：`build-routes.ts` 里「首页重定向必须排在最前、兜底必须排在最后」
 * 是**顺序敏感**的约定（顺序错了要么首页空白、要么全部 404），而它又很容易在重构时被顺手改掉。
 * 这里直接断言真实实现（不是复刻一份等价逻辑），改动一旦破坏顺序就会红。
 */
import { describe, expect, it } from 'vite-plus/test'
import type { RouteRecordRaw } from 'vue-router'

import { buildRouteList, getPageRoutes } from '../router/build-routes'

const autoRoutes: RouteRecordRaw[] = [
  { path: '/', name: 'root-shell', component: { template: '<router-view />' } },
  { path: '/main', name: 'main', component: { template: '<div />' } },
  { path: '/order', name: 'order', component: { template: '<div />' } },
]

describe('getPageRoutes', () => {
  it('去掉自动生成的根路由（它只是个空壳，会挡住首页重定向）', () => {
    const routes = getPageRoutes(autoRoutes)
    expect(routes.map((r) => r.path)).toEqual(['/main', '/order'])
  })
})

describe('buildRouteList', () => {
  it('顺序是：首页重定向 → 文件式路由 → 兜底', () => {
    const routes = buildRouteList(autoRoutes)
    expect(routes[0]?.path).toBe('/')
    expect(routes[0]?.redirect).toBe('/main')
    // 用下标取最后一个元素而不是 `Array.prototype.at`：
    // tsconfig.vitest.json 的 `lib` 是空的（继承 @vue/tsconfig 的 ES2020），`at` 会报 TS2550
    expect(routes[routes.length - 1]?.path).toBe('/:pathMatch(.*)*')
  })

  it('兜底路由重定向到 /result/404 且命名固定', () => {
    const routes = buildRouteList(autoRoutes)
    const fallback = routes[routes.length - 1]
    expect(fallback?.name).toBe('notFound')
    expect(fallback?.redirect).toBe('/result/404')
  })

  it('文件式路由原样保留在中间，不丢页面', () => {
    const routes = buildRouteList(autoRoutes)
    expect(routes.map((r) => r.path)).toEqual(['/', '/main', '/order', '/:pathMatch(.*)*'])
  })
})
