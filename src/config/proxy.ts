/**
 * 各环境接口地址。
 *
 * 与用户端 `TJ_Project_Protal/src/config/proxy.ts` 同源：
 * 网关 `tj-gateway` 端口 **10010**，路由规则是 `Path=/<服务名>/**` + `StripPrefix=1`，
 * 所以 host 后面**不带** `/api`，业务路径直接写 `/course/v2/...`、`/user/v2/...`。
 *
 * 老项目这里的 key 是 `product`（少了 t），迁移时保留同名 key，
 * 否则 `import.meta.env.MODE === 'product'` 时会取到 undefined 而崩。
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
