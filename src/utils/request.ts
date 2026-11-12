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
import proxy from '../config/proxy'
import { SESSION_EXPIRED_EVENT, cancelTokenRefresh, tryRefreshToken } from './refreshToken'
import { applySignature, paramsSerializer } from './sign'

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
type ProxyEnv = keyof typeof proxy
const env = (import.meta.env.MODE || 'development') as ProxyEnv | 'mock'
const defaultHost = proxy[env as ProxyEnv]?.host ?? proxy.development.host

/**
 * 接口地址的**构建期覆盖**，用于容器化部署（见 `Dockerfile` 与
 * `TJ_Project_Api/docker/docker-compose.yaml`）。
 *
 * <p>`src/config/proxy.ts` 那张表是按 `MODE` 索引的，生产地址写死在源码里；
 * 容器部署需要指向 compose 里的网关（宿主端口 10010），而那个地址因环境而异 ——
 * 给一个环境变量出口，比为部署改源码安全得多。</p>
 *
 * <p><b>未设置时行为与改动前完全一致</b>：走 `??` 右侧原来那一行。
 * 所以本地开发、现有 CI、原有部署都不受影响。</p>
 *
 * <p>⚠️ 这是**构建期**变量（Vite 会把它内联进产物），改它必须重新构建，
 * 运行时改环境变量无效。</p>
 */
const apiHostOverride = import.meta.env.VITE_API_HOST as string | undefined
const host =
  typeof apiHostOverride === 'string' && apiHostOverride.length > 0
    ? // 去掉结尾斜杠：业务路径会自己拼 `/course/v2/...`
      apiHostOverride.replace(/\/+$/, '')
    : defaultHost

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
  /**
   * 查询串序列化交给签名模块。
   *
   * 为什么必须接管：DPoP 签名要对规范字符串里的 QUERY 段签名，而**签名用的查询串
   * 必须与实际发出去的那一份逐字节一致**。如果签名用一套序列化、axios 发送用另一套
   * （axios 默认不排序），网关算出来的规范字符串就与客户端不同 —— 表现为验签全部失败，
   * 而且很难往"参数顺序"上想。
   *
   * 这里让两者共用同一个函数，从根上消除这种不一致。
   * （已确认本项目没有数组型 params、也没有自定义序列化，接管的风险很低。）
   */
  paramsSerializer,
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
    // DPoP 签名：失败时内部已降级为"不带签名发出"，不会打断业务请求
    await applySignature(config)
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
    return Promise.reject(new Error(body.msg ?? `错误码：${body.code}`))
  },
  async (err: AxiosError<{ msg?: string }>) => {
    const status = err.response?.status

    if (status === 401 && isLogin) {
      return refreshToken(err)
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
