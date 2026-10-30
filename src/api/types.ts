/**
 * 接口层公共类型与纯函数（与用户端 `TJ_Project_Protal/src/api/types.ts` 同构）。
 *
 * 为什么单独放一个文件：
 *   `utils/request.ts` 会创建 axios 实例并 import `@/router`（登录失效跳转用），
 *   而 `@/router` 依赖 `virtual:generated-layouts`
 *   （vite-plugin-vue-layouts 提供的虚拟模块，vitest 下解析不了）。
 *   如果把响应结构写在那里，任何只想引用一下类型的单测都会被拖着拉进整个 axios + 路由。
 */

/** 后端统一返回结构（网关带 `x-request-from: gateway` 时，所有非 R 响应体都会被包成这个形状） */
export interface ApiResponse<T = unknown> {
  code: number
  msg?: string
  data: T
  requestId?: string
}

/**
 * 把统一响应体解包成业务数据，专供 `useRequest` 的 `formatResult` 使用。
 *
 * 后端异常 / 未返回 data 时返回 `undefined`，页面用 `?? []` 之类的兜底即可。
 */
export function unwrapData<T>(res: ApiResponse<T> | undefined | null): T | undefined {
  return res?.data
}

/**
 * 后端分页返回结构，对应 `tj-common` 的 `PageDTO<T>`。
 *
 * `total` / `pages` 是 Java `Long`，但后端只保留了 fastjson2 的 `BrowserCompatible`
 * （没有 `WriteLongAsString`），小数字仍然是 JSON 数字，所以按 `number` 声明。
 */
export interface PageDTO<T> {
  total: number
  pages: number
  list: T[]
}

/**
 * 后端分页请求参数，对应 `tj-common` 的 `PageQuery`。
 *
 * 字段名必须是 `pageNo` / `pageSize`：老前端写的 `page` 会被 Spring 直接忽略，
 * 表现为"翻页永远停在第 1 页"。
 */
export interface PageQuery {
  pageNo?: number
  pageSize?: number
  isAsc?: boolean
  sortBy?: string
}

/**
 * 业务 id（Java `Long`）。
 *
 * 雪花号（≈1.9e18）超出 JS 安全整数范围，后端会序列化成**字符串**；
 * 小 id（如 `42`）是 **number**。所以这里是联合类型，且：
 *   - 传参 / 拼路径一律原样透传（要拼字符串用 `String(id)`，幂等安全）；
 *   - 比较两个 id 用 `sameId`，不要写 `===`。
 */
export type Id = number | string

/** 比较两个业务 id 是否相同（string / number 混用时 `===` 会误判） */
export function sameId(a: Id | null | undefined, b: Id | null | undefined): boolean {
  return a != null && b != null && String(a) === String(b)
}

/** 金额工具：后端金额字段单位统一是**分**，展示前要除 100 */
export function fenToYuan(fen: number | null | undefined): string {
  if (fen == null || Number.isNaN(fen)) return '0.00'
  return (fen / 100).toFixed(2)
}
