/**
 * 认证接口（tj-auth，网关前缀 `/auth`）。
 *
 * ⚠️ 与用户端的关键差异：管理端登录必须走 `/auth/v2/accounts/admin/login`，
 * 它把刷新令牌写进名为 **`admin-refresh`** 的 HttpOnly Cookie；
 * 用用户端的 `/auth/v2/accounts/login` 登录，Cookie 名是 `refresh`，
 * 之后调 `admin/refresh` 会永远 400「登录超时」。
 */
import { AUTH_API_PREFIX } from '@/api/prefix'
import type { ApiResponse } from '@/api/types'
import request from '@/utils/request'

/** 登录表单，对应后端 `LoginFormDTO`（tj-user 模块的同名 DTO） */
export interface LoginFormDTO {
  /** 1 = 账号密码登录，2 = 短信验证码登录 */
  type: number
  /** 用户名（type=1 时使用） */
  username?: string
  /** 手机号（type=2 时使用） */
  cellPhone?: string
  /** 密码（type=1 时使用，后端是 MD5 后的密文） */
  password?: string
  /** 记住我：为 true 时刷新 Cookie 的生命周期是 7 天，否则只到关闭浏览器 */
  rememberMe?: boolean
}

/**
 * 管理端登录。
 *
 * 返回的 `data` 是**访问令牌字符串**（不是对象，也不是用户信息）——
 * 登录后必须再调 `getCurrentUser()` 才有用户资料。
 */
export function adminLogin(params: LoginFormDTO): Promise<ApiResponse<string>> {
  return request.post(`${AUTH_API_PREFIX}/v2/accounts/admin/login`, params)
}

/** 退出登录：服务端删掉 Redis 里的 JTI，并清掉两个刷新 Cookie */
export function logout(): Promise<ApiResponse<void>> {
  return request.post(`${AUTH_API_PREFIX}/v2/accounts/logout`)
}

/** 管理端在线会话（时间字段是 ISO-8601 字符串）。 */
export interface AdminSession {
  id: string
  current: boolean
  createdAt: string
  lastActiveAt: string
  expiresAt: string
  ip: string
  userAgent: string
  roleName?: string
}

/** 当前管理员的全部在线会话。 */
export function getAdminSessions(): Promise<ApiResponse<AdminSession[]>> {
  return request.get(`${AUTH_API_PREFIX}/v2/accounts/admin/sessions`)
}

/** 撤销指定会话；撤销当前会话后应立刻清理本地登录态。 */
export function revokeAdminSession(sessionId: string): Promise<ApiResponse<void>> {
  const path = `${AUTH_API_PREFIX}/v2/accounts/admin/sessions/${encodeURIComponent(sessionId)}`
  return request.delete(path)
}

/** 撤消除当前会话外的全部管理端会话。 */
export function revokeOtherAdminSessions(): Promise<ApiResponse<number>> {
  return request.delete(`${AUTH_API_PREFIX}/v2/accounts/admin/sessions/others`)
}

/** 撤销当前管理员的全部会话，包括当前设备。 */
export function revokeAllAdminSessions(): Promise<ApiResponse<number>> {
  return request.delete(`${AUTH_API_PREFIX}/v2/accounts/admin/sessions`)
}
