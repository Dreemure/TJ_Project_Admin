/**
 * axios 封装（迁移自 `tj-admin/src/utils/request.js`，按本项目规范重写）。
 *
 * 与用户端 `TJ_Project_Protal/src/utils/request.ts` 的差异只有两处，其余刻意保持一致：
 *   1. 提示组件换成 Element Plus（`ElMessage` / `ElMessageBox`），用户端是 PrimeVue；
 *   2. 刷新令牌走 `GET /auth/v2/accounts/admin/refresh`（Cookie 名 `admin-refresh`）。
 *
 * 老项目的问题在这里一并修掉（都写清楚"为什么"）：
 *   - `withCredentials` 老项目是 `false`，而 refresh token 在 HttpOnly Cookie 里
 *     → token 一过期就再也刷不回来，只能重新登录；这里必须是 `true`。
 *   - 老项目请求头里 `authorization` 为空字符串时也照发，网关会当成"无效令牌"而不是"匿名"；
 *     这里只在有 token 时才挂这个头。
 *   - 老项目的响应拦截器在"业务错误码非 200"时仍旧 `return response.data`，
 *     页面拿到的是一个 `{code: 500}` 的假数据；这里改成 reject，
 *     让 `useRequest` / `try-catch` 能走正常错误分支。
 */
import axios, { type AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios'
import { ElMessage, ElMessageBox } from 'element-plus'

import { SESSION_HINT_KEY, TOKEN_NAME, USER_KEY } from '../config/global'
import { getApiHost } from '../config/proxy'
import { SESSION_EXPIRED_EVENT, cancelTokenRefresh, tryRefreshToken } from './refreshToken'
import { reportError } from './report-error'
import { applyDpopProof } from './sign'

/**
 * 跳转登录页。
 *
 * 必须用动态 import：`@/router` 依赖 `virtual:generated-layouts`
 * （vite-plugin-vue-layouts 的虚拟模块），静态引入会让整个 api 层在单测里无法解析。
 */
async function goLogin(): Promise<void> {
  const { default: router } = await import('@/router')
  const current = router.currentRoute.value
  const redirect = current.path && current.path !== '/login' ? current.fullPath : undefined
  await router.push(redirect ? { path: '/login', query: { redirect } } : '/login')
}

// ========== 环境 / host ==========
// host 的解析规则（VITE_API_HOST 优先、按 Vite 模式回退、去掉结尾斜杠）统一在 config/proxy.ts，
// 错误上报的 sendBeacon 也复用同一个函数，避免两处判断漂移。
const host = getApiHost()

// ========== 业务状态码 ==========
const CODE = {
  LOGIN_TIMEOUT: 1000,
  REQUEST_SUCCESS: 200,
} as const

// 后端统一返回结构与解包函数在 `@/api/types`（纯声明），这里 re-export 保持老 import 路径可用
export type { ApiResponse } from '@/api/types'
export { unwrapData } from '@/api/types'

/** 登录超时弹窗开关：一次导航里只弹一个，避免并发请求弹出一堆对话框 */
let isLogin = true

// ========== 实例 ==========
const instance: AxiosInstance = axios.create({
  baseURL: host,
  timeout: 8000,
  // refresh token 在 HttpOnly Cookie 里，不带凭据就刷不回来
  withCredentials: true,
})

// ========== 请求拦截器 ==========
instance.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const token = sessionStorage.getItem(TOKEN_NAME)
    config.headers.set('Content-Type', 'application/json')
    // 网关接受裸 token，也接受 `Bearer xxx`；老项目传的是裸 token，保持一致
    if (token) {
      config.headers.set('authorization', token)
    }
    // DPoP proof：失败时内部已降级为"不带 proof 发出"，不会打断业务请求
    await applyDpopProof(config)
    return config
  },
  (error: AxiosError) => Promise.reject(error),
)

// ========== 刷新 token ==========
async function refreshToken(err: AxiosError): Promise<unknown> {
  const config = err.config as
    | (InternalAxiosRequestConfig & { sessionRetried?: boolean })
    | undefined
  if (!config) {
    return Promise.reject(err)
  }
  if (config?.sessionRetried) {
    promptLogin('未登录或登录超时', '请先登录！')
    return Promise.reject(err)
  }

  const newToken = await tryRefreshToken()
  if (newToken) {
    // 刷新成功后重发原请求
    config.sessionRetried = true
    return instance(config)
  }

  promptLogin('未登录或登录超时', '请先登录！')
  return Promise.reject(err)
}

/** 统一的登录失效交互 */
function promptLogin(title: string, message: string): void {
  isLogin = false
  cancelTokenRefresh()
  sessionStorage.removeItem(USER_KEY)
  sessionStorage.removeItem(TOKEN_NAME)
  localStorage.removeItem(SESSION_HINT_KEY)
  window.dispatchEvent(new CustomEvent<string>(SESSION_EXPIRED_EVENT))

  ElMessageBox.confirm(message, title, {
    confirmButtonText: '重新登录',
    cancelButtonText: '继续浏览',
    type: 'warning',
  })
    .then(() => {
      void goLogin()
    })
    .catch(() => {
      // 用户选择"继续浏览"：只清掉本地登录态，不强行跳转
    })
    .finally(() => {
      // 下次 401 还能再次提示
      isLogin = true
    })
}

// ========== 响应拦截器 ==========
/**
 * 判断接口错误是否需要上报。
 *
 * <p>取消的请求（路由切换、重复提交）是预期行为，上报只会制造噪音；
 * 上报接口自身（`/client-errors`）失败更不能再报，否则会递归。</p>
 *
 * @param err axios 错误
 * @returns 需要上报时返回 true
 */
function shouldReportError(err: AxiosError): boolean {
  if (axios.isCancel(err) || err.code === 'ERR_CANCELED') {
    return false
  }
  return !err.config?.url?.includes('/client-errors')
}

instance.interceptors.response.use(
  (response) => {
    const body = response.data as { code?: number; msg?: string } | undefined

    // 非统一结构（例如直接返回字符串的接口）原样返回，避免把数据吃掉
    if (!body || typeof body.code !== 'number') {
      return response.data
    }

    if (body.code === CODE.REQUEST_SUCCESS) {
      return response.data
    }

    if (
      body.code === 401 ||
      body.code === CODE.LOGIN_TIMEOUT ||
      body.code === 40100 ||
      body.code === 40101 ||
      body.code === 40102
    ) {
      if (isLogin) {
        promptLogin('登录超时', '您的账号登录超时或在其他机器登录，请重新登录！')
      }
      return Promise.reject(new Error(body.msg ?? '登录超时'))
    }

    // 其它业务错误码：统一提示，并 reject 让调用方能进错误分支
    ElMessage.error(body.msg ?? `请求失败（错误码：${body.code}）`)
    // 非登录态的业务错误上报到 tj-auth；上面的 401 系列已 return，不会重复上报
    reportError(body.msg ?? `错误码：${body.code}`)
    return Promise.reject(new Error(body.msg ?? `错误码：${body.code}`))
  },
  async (err: AxiosError<{ msg?: string }>) => {
    const status = err.response?.status

    if (status === 401 && isLogin) {
      return refreshToken(err)
    }

    // 非 401 的接口错误（含 429/网络错误）上报；取消的请求和上报接口自身除外
    if (shouldReportError(err)) {
      reportError(err)
    }

    if (status === 429) {
      const raw = (err.response?.headers as Record<string, unknown> | undefined)?.['retry-after']
      const seconds = Number(raw)
      ElMessage.warning(
        Number.isFinite(seconds) && seconds > 0
          ? `请求过于频繁，请 ${Math.ceil(seconds)} 秒后再试`
          : '请求过于频繁，请稍后再试',
      )
      return Promise.reject(err)
    }

    if (status === 409) {
      ElMessage.warning(err.response?.data?.msg ?? '数据已变更，请刷新后重新编辑')
      return Promise.reject(err)
    }

    // 后端未启动是常态（`src/config/proxy.ts` 里的本地网关），提示一次即可，不抛栈
    ElMessage.error(status ? `请求失败（HTTP ${status}）` : '网络异常，请检查后端服务是否已启动')
    return Promise.reject(err)
  },
)

export default instance
