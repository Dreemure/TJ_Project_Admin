/**
 * 网关路由前缀常量。
 *
 * 与 `TJ_Project_Api/docker/nacos/gateway-service.yaml` 逐条对齐
 * （`Path=/<前缀>/**` + `StripPrefix=1`，前缀在网关被剥掉，子服务只看到 `/v2/...`）。
 *
 * ⚠️ 老项目 `tj-admin/src/api/*.js` 用的是另一套短前缀
 * （`/as /us /cs /ts /ps /prs /ds /es`），那是旧网关的写法，
 * 直接照抄会全部 404，必须换成这里的常量。完整对照见 `docs/api-controllers.md`。
 */
export const AUTH_API_PREFIX = '/auth'
export const USER_API_PREFIX = '/user'
export const COURSE_API_PREFIX = '/course'
export const DATA_API_PREFIX = '/data'
export const EXAM_API_PREFIX = '/exam'
export const LEARNING_API_PREFIX = '/learning'
export const MEDIA_API_PREFIX = '/media'
export const MESSAGE_API_PREFIX = '/message'
export const PAY_API_PREFIX = '/pay'
/** 交易：网关同时挂了 `/order` 与 `/trade` 两条路由，都指向 trade-service */
export const TRADE_API_PREFIX = '/trade'
export const ORDER_API_PREFIX = '/order'
export const SEARCH_API_PREFIX = '/search'
export const REMARK_API_PREFIX = '/remark'
export const PROMOTION_API_PREFIX = '/promotion'
