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

/** 不需要登录就能访问的路由（与 `src/permission.ts` 的白名单一致） */
export const WHITE_LIST_ROUTES: readonly string[] = ['/login', '/result/404']
