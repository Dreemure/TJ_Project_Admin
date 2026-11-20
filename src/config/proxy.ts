/**
 * 各环境接口地址。
 *
 * 本机连接 Java 网关的 10010 端口。旧环境通过反向代理使用 `/api` 前缀，
 * 前缀由此处的根地址提供。各业务接口仍使用网关路径，例如 `/course/v2/...`。
 */
export default {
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
