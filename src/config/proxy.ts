/**
 * 各环境接口地址。
 *
 * 本机连接 Java 网关的 10010 端口。旧环境通过反向代理使用 `/api` 前缀，
 * 前缀由此处的根地址提供。各业务接口仍使用网关路径，例如 `/course/v2/...`。
 */
const proxyConfig = {
  local: {
    host: 'http://localhost:10010',
  },
  development: {
    host: 'http://localhost:10010',
    cdn: '',
  },
  test: {
    host: 'https://tjxt-user-t.itheima.net/api',
    cdn: '',
  },
  product: {
    host: 'https://tjxt-user-t.itheima.net/api',
    cdn: '',
  },
}

/**
 * 解析当前环境应使用的后端根地址。
 *
 * <p>与 `utils/request.ts` 保持同一套规则：`VITE_API_HOST` 优先（部署时指向浏览器可访问的
 * 网关地址），否则取当前 Vite 模式对应的 host；统一去掉结尾斜杠，业务路径自己拼
 * `/course/v2/...`。</p>
 *
 * <p>抽成函数是为了让不走 axios 的调用方（如 `utils/report-error.ts` 的 sendBeacon）
 * 也能拿到同一地址，避免两处各写一份环境判断而漂移。</p>
 *
 * @returns 后端根地址（不含结尾斜杠）
 */
export function getApiHost(): string {
  const env = (import.meta.env.MODE || 'development') as keyof typeof proxyConfig
  const defaultHost = proxyConfig[env]?.host ?? proxyConfig.development.host
  const override = import.meta.env.VITE_API_HOST as string | undefined
  return typeof override === 'string' && override.length > 0
    ? override.replace(/\/+$/, '')
    : defaultHost
}

export default proxyConfig
