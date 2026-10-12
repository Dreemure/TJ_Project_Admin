/**
 * 刷新访问令牌。
 *
 * 与用户端的差异：管理端走 `GET /auth/v2/accounts/admin/refresh`（Cookie 名 `admin-refresh`），
 * 用户端是 `/auth/v2/accounts/refresh`（Cookie 名 `refresh`）。
 * 两者的 Cookie 都是 **HttpOnly**，所以必须 `withCredentials: true`，前端读不到也不需要读。
 *
 * 这里用裸 axios 而不是 `@/utils/request`：刷新接口本身是白名单接口，
 * 走带拦截器的实例会形成「401 → 刷新 → 又 401」的递归。
 */
import { AUTH_API_PREFIX } from '@/api/prefix'
import axios, { type AxiosResponse } from 'axios'
import proxy from '../config/proxy'
import { TOKEN_NAME } from '../config/global'

type ProxyEnv = keyof typeof proxy
const env = (import.meta.env.MODE || 'development') as ProxyEnv | 'mock'
const host = proxy[env as ProxyEnv]?.host ?? proxy.development.host

const sleep = (delay: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, delay))

/** 是否有正在进行的刷新请求（并发请求共享同一次刷新结果） */
let isRefresh = false
/** 最近一次刷新结果 */
let success = false

interface RefreshTokenResponse {
  code: number
  msg?: string
  data: string
}

/**
 * 尝试刷新 token。
 *
 * @returns 刷新是否成功；成功时会把新 token 写回 sessionStorage
 */
export async function tryRefreshToken(): Promise<boolean> {
  // 已有刷新在进行：等它结束并复用同一个结果，避免并发重复刷新把服务端的旧 Cookie 提前作废
  if (isRefresh) {
    while (isRefresh) {
      await sleep(10)
    }
    return success
  }

  isRefresh = true

  try {
    const resp: AxiosResponse<RefreshTokenResponse> = await axios.get(
      `${host}${AUTH_API_PREFIX}/accounts/admin/refresh`,
      { withCredentials: true, timeout: 5000 },
    )

    if (resp.status === 200 && resp.data?.code === 200 && resp.data.data) {
      sessionStorage.setItem(TOKEN_NAME, resp.data.data)
      success = true
    } else {
      sessionStorage.removeItem(TOKEN_NAME)
      success = false
    }
  } catch {
    // 网络异常 / Cookie 过期都按刷新失败处理
    sessionStorage.removeItem(TOKEN_NAME)
    success = false
  } finally {
    isRefresh = false
  }

  return success
}
