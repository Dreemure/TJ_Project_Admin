/**
 * 管理端会话续期。
 *
 * refresh token 在 HttpOnly Cookie 里，前端只负责拿新的 access token。
 * 401 重试、路由恢复和到期前主动续期共用同一个 Promise，避免多个并发请求
 * 同时消费同一个 refresh JTI。
 */
import axios, { AxiosHeaders, type AxiosResponse } from 'axios'

import { AUTH_API_PREFIX } from '@/api/prefix'
import { SESSION_HINT_KEY, TOKEN_NAME } from '@/config/global'
import proxy from '@/config/proxy'
import { applyDpopProof } from './sign'

type ProxyEnv = keyof typeof proxy
const env = (import.meta.env.MODE || 'development') as ProxyEnv | 'mock'
const defaultHost = proxy[env as ProxyEnv]?.host ?? proxy.development.host
const apiHostOverride = import.meta.env.VITE_API_HOST as string | undefined
const host =
  typeof apiHostOverride === 'string' && apiHostOverride.length > 0
    ? apiHostOverride.replace(/\/+$/, '')
    : defaultHost

interface RefreshTokenResponse {
  code: number
  msg?: string
  data: string
}

export const SESSION_REFRESHED_EVENT = 'admin:session-refreshed'
export const SESSION_EXPIRED_EVENT = 'admin:session-expired'

/** access token 剩余不足 2 分钟时主动续期。 */
const REFRESH_AHEAD_MS = 2 * 60 * 1000
const MAX_TIMER_DELAY = 2_147_000_000

let refreshPromise: Promise<string | null> | null = null
let refreshTimer: ReturnType<typeof setTimeout> | null = null
let sessionGeneration = 0

/**
 * 单飞刷新：同一时刻只允许一个刷新请求，所有调用方复用结果。
 *
 * @returns 新 access token；Cookie 失效或网络异常时返回 null
 */
export function tryRefreshToken(): Promise<string | null> {
  if (!refreshPromise) {
    const generation = sessionGeneration
    const pending = refreshWithBrowserLock(generation).finally(() => {
      if (refreshPromise === pending) refreshPromise = null
    })
    refreshPromise = pending
  }
  return refreshPromise
}

/**
 * 同源多标签页共享同一个 HttpOnly refresh Cookie。支持 Web Locks 的浏览器串行化刷新，
 * 避免两个标签页同时提交旧 JTI（新版服务端只允许 refresh token 成功使用一次）。
 */
async function refreshWithBrowserLock(generation: number): Promise<string | null> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request('admin-session-refresh', () => performRefresh(generation))
  }
  return performRefresh(generation)
}

async function performRefresh(generation: number): Promise<string | null> {
  if (generation !== sessionGeneration) return null

  try {
    const refreshUrl = `${host}${AUTH_API_PREFIX}/v2/accounts/admin/refresh`
    const refreshHeaders = new AxiosHeaders()
    // refresh 请求不带 ath：此时 access token 已过期或即将过期
    await applyDpopProof({
      method: 'POST',
      baseURL: host,
      url: refreshUrl,
      headers: refreshHeaders,
    })
    const resp: AxiosResponse<RefreshTokenResponse> = await axios.post(refreshUrl, undefined, {
      withCredentials: true,
      timeout: 5000,
      headers: refreshHeaders,
    })
    if (generation !== sessionGeneration) return null

    const token = resp.status === 200 && resp.data?.code === 200 ? resp.data.data : ''
    if (!token) {
      expireLocalSession()
      return null
    }

    sessionStorage.setItem(TOKEN_NAME, token)
    localStorage.setItem(SESSION_HINT_KEY, '1')
    dispatchSessionEvent(SESSION_REFRESHED_EVENT, token)
    scheduleTokenRefresh(token)
    return token
  } catch {
    if (generation === sessionGeneration) expireLocalSession()
    return null
  }
}

function expireLocalSession(): void {
  cancelTokenRefresh()
  sessionStorage.removeItem(TOKEN_NAME)
  localStorage.removeItem(SESSION_HINT_KEY)
  dispatchSessionEvent(SESSION_EXPIRED_EVENT)
}

function dispatchSessionEvent(name: string, token = ''): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<string>(name, { detail: token }))
}

/** 读取 JWT exp（毫秒）；不是合法 JWT 时返回 null。 */
export function getTokenExpiresAt(token: string): number | null {
  const payload = token.split('.')[1]
  if (!payload) return null

  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as { exp?: unknown }
    return typeof claims.exp === 'number' ? claims.exp * 1000 : null
  } catch {
    return null
  }
}

/**
 * 在 access token 到期前主动续期。
 *
 * 主动续期失败不会弹窗打断用户；后续业务请求收到 401 后仍会走同一条刷新链路，
 * 由请求拦截器统一提示重新登录。
 */
export function scheduleTokenRefresh(token: string): void {
  cancelTokenRefresh()
  const expiresAt = getTokenExpiresAt(token)
  if (expiresAt == null) return

  const delay = Math.min(Math.max(expiresAt - Date.now() - REFRESH_AHEAD_MS, 1000), MAX_TIMER_DELAY)
  refreshTimer = setTimeout(() => {
    refreshTimer = null
    if (delay === MAX_TIMER_DELAY && expiresAt - Date.now() > REFRESH_AHEAD_MS) {
      scheduleTokenRefresh(token)
      return
    }
    void tryRefreshToken()
  }, delay)
}

export function cancelTokenRefresh(): void {
  if (refreshTimer != null) {
    clearTimeout(refreshTimer)
    refreshTimer = null
  }
}

export function invalidateTokenRefresh(): void {
  sessionGeneration++
  refreshPromise = null
  cancelTokenRefresh()
}
