/**
 * 全局常量。
 *
 * 键名沿用老项目 `tj-admin`（`adminToken` / `adminUserInfo`）：
 * 迁移期间两边可能同时开着，键名一致可以避免"登录了两个后台却互不相认"。
 */
export const prefix = ''

/** 访问令牌在 sessionStorage 里的键名（老项目同名） */
export const TOKEN_NAME = 'adminToken'

/** 管理员信息在 sessionStorage 里的键名（老项目同名） */
export const USER_KEY = 'adminUserInfo'

/**
 * 非敏感会话提示：只表示当前浏览器曾成功建立管理端会话，
 * 用于避免从未登录的访问误触发一次 refresh 请求；真正的凭据仍在 HttpOnly Cookie。
 */
export const SESSION_HINT_KEY = 'adminSessionHint'

/** 不需要登录就能访问的路由（与 `src/permission.ts` 的白名单一致） */
export const WHITE_LIST_ROUTES: readonly string[] = ['/login', '/result/404']
