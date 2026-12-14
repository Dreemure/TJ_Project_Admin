/**
 * 订单接口（tj-trade，网关前缀 `/trade`，同时挂了 `/order`）。
 *
 * 对应后端：
 *   - `OrderController`       `/v2/orders/**`        —— **学员本人**订单，管理端不可用
 *   - `OrderDetailController` `/v2/order-details/**` —— **子订单**，唯一跨用户的管理端订单列表
 *   - `PayController`         `/v2/pay/channels`     —— 支付渠道字典
 *
 * 为什么管理端只用 `order-details`：
 *   `docs/api-controllers.md` §6.9 明确 `GET /trade/v2/orders/page` 是「我的订单」，
 *   它按令牌里的 userId 过滤，管理端拿到的永远是当前登录管理员自己的订单（空表）。
 *   老项目 `api/order.js` 的 `getOrderPage` 打的是 `/ts/order-details/page`（旧前缀已废弃），
 *   语义上就是子订单分页，这里换成真实路径 `/trade/v2/order-details/page`。
 *
 * 口径提醒：
 *   1. 金额字段（`price` / `realPayAmount` / `discountAmount`）单位统一是**分**，
 *      展示用 `@/utils/format` 的 `decimalsReplenish`；
 *   2. 老项目 `api/order.js` 里的 `getCourseOrderData` / `getCourseOrderDetail` 是死代码
 *      （调用点被注释、或函数根本没定义），不迁移；免费课报名、下单、购物车等学员侧接口
 *      管理端也不需要，不在这里声明。
 */
import { TRADE_API_PREFIX } from '@/api/prefix'
import type { ApiResponse, Id, PageDTO, PageQuery } from '@/api/types'
import request from '@/utils/request'

// ============================================================
//  状态字典
// ============================================================

/**
 * 订单状态字典（列表筛选项 + 表格状态列共用同一份，避免两处标签写岔）。
 *
 * 标签取老项目表格里的文案，而不是字典里的简化版：
 *   1 未支付、2 已支付、3 已关闭、4 已完成、5 已报名、6 已退款。
 * ⚠️ 后端 `OrderStatus` 枚举把 6 写作「申请退款」、5 写作「已报名」，与页面文案同义但不同字，
 *    页面按老项目习惯显示「已退款」；`6` 在老项目 `commonData.orderStatusData` 里被注释掉了，
 *    但表格确实渲染了该状态，这里保留，否则状态为 6 的订单会显示空白。
 */
export const orderStatusData = [
  { value: 1, label: '未支付' },
  { value: 2, label: '已支付' },
  { value: 3, label: '已关闭' },
  { value: 4, label: '已完成' },
  { value: 5, label: '已报名' },
  { value: 6, label: '已退款' },
] as const

/** 订单状态取值：1 未支付 2 已支付 3 已关闭 4 已完成 5 已报名 6 已退款 */
export type OrderStatus = (typeof orderStatusData)[number]['value']

/**
 * 订单状态 → 中文标签（表格单元格用）。
 *
 * 由 `orderStatusData` 派生，不另写一份字符串，避免字典和表格两处文案写岔。
 * 类型写成 `Record<number, string>`：后端可能返回字典之外的取值，查不到时显示 `--`。
 */
export const orderStatusLabelMap: Record<number, string> = Object.fromEntries(
  orderStatusData.map((item) => [item.value, item.label]),
)

/**
 * 退款状态字典。
 *
 * 与 `@/api/refund` 的 `refundStatusData` 是**同一份数据**（同一套订单/退款状态机，
 * 两处各写一份迟早写岔），所以在这里重导出，页面按模块就近 import 即可。
 * 标签取列表页文案：`2` 用「取消退款」（老项目 `commonData` 里写的是「学员取消退款」，
 * 但订单列表、退款列表、退款详情三处渲染的都是「取消退款」）。
 */
export { refundStatusData, refundStatusLabelMap, type RefundStatus } from '@/api/refund'

/**
 * 支付渠道字典，取值与老项目 `payChannelCodeData` 一致（**字符串编码**）。
 *
 * 后端 `PayChannelVO` / `PayChannelDTO` 的渠道编码常量在
 * `tj-pay\pay-domain\...\Constants\PayConstants.java`，`docs/api-controllers.md` 未展开字面量，
 * 而 `OrderDetailPageQuery.payChannel` 是 `String` —— 所以筛选项用老项目那两个字符串，
 * 同时页面上用 `/v2/pay/channels` 返回的实时渠道再去重合并（见 `pages/order/index.vue`）。
 */
export const payChannelCodeData = [
  { value: 'weixinPay', label: '微信' },
  { value: 'aliPay', label: '支付宝' },
] as const

// ============================================================
//  类型（字段逐个对齐后端 VO，不做"更好听"的重命名）
// ============================================================

/**
 * 子订单列表行，对应后端 `OrderDetailPageVO`。
 *
 * ⚠️ 老项目列表页金额取的是 `orderAmount`（`order/index.vue` 里的格式化代码），
 *    但后端这个 VO 上**没有** `orderAmount`，只有 `price`（子订单总价）。
 *    `docs/tj-admin-inventory.md` §6.12 把这个字段冲突列为待确认项，这里以后端 VO 为准：
 *    列表「订单金额」列展示 `price`，取不到时退化成「免费」，不再显示空白。
 */
export interface OrderDetailPageVO {
  /** 子订单 id（雪花号，可能是字符串） */
  id: Id
  /** 总订单 id */
  orderId?: Id
  /** 课程名称 */
  name?: string
  /** 学员手机号 */
  mobile?: string
  /** 子订单金额（分） */
  price?: number
  /** 实付金额（分） */
  realPayAmount?: number
  /** 订单状态：1 未支付 2 已支付 3 已关闭 4 已完成 5 已报名 6 已退款 */
  status?: number
  /** 后端拼好的状态文案（页面不直接用，保留字段以便排查） */
  statusDesc?: string
  /** 退款状态：1 待审批 2 取消退款 3 同意退款 4 拒绝退款 5 退款成功 6 退款失败，未申请退款时为空 */
  refundStatus?: number
  /** 后端拼好的退款状态文案 */
  refundStatusDesc?: string
  /** 下单时间 */
  createTime?: string
  /** 支付方式（渠道名，可能是中文名也可能是编码） */
  payChannel?: string
}

/**
 * 订单进度节点，对应后端 `OrderProgressNodeVO`。
 *
 * 老项目在这个时间线上用的是 5 张 `icon-*.png`，但那些文件在 `src/assets/` 里**不存在**
 * （`docs/tj-admin-inventory.md` §6.8），所以这里只画节点名称 + 时间。
 */
export interface OrderProgressNodeVO {
  name: string
  time?: string
}

/**
 * 子订单管理端详情，对应后端 `OrderDetailAdminVO`（`GET /trade/v2/order-details/{id}`）。
 *
 * 老项目 `order/details.vue` 的字段全部来自这个 VO —— 它同时承载「订单进度」（`nodes` / `message`）、
 * 「ID 编号 + 申请人信息 + 支付退款方式 + 申请/审批意见」（`refund*` 系列）、
 * 「订单信息」（课程名 `name`、价格 `price`、有效期 `studyValidTime`、`canRefund`）。
 *
 * ⚠️ 金额字段是 `price` / `realPayAmount` / `discountAmount`，**全部单位是分**；
 *    老项目模板里写的 `refundMessage`（申请退款说明）在 VO 上叫 `refundMessage`（一致），
 *    而 `couponRule` 在 VO 上叫 `couponDesc` —— 两个名字都读一遍，取到哪个显示哪个。
 */
export interface OrderDetailAdminVO {
  /** 子订单 id */
  id: Id
  /** 总订单 id */
  orderId?: Id
  /** 关联的退款申请 id（未申请退款时为空） */
  refundApplyId?: Id
  /** 支付流水号（后端 `Long`） */
  payOrderNo?: Id
  /** 退款流水号（后端 `Long`） */
  refundOrderNo?: Id
  /** 学员名称 */
  studentName?: string
  /** 学员手机号 */
  mobile?: string
  /** 退款申请人（等于 `studentName` 表示学员自己申请，否则是管理员代申请） */
  refundProposerName?: string
  /** 支付方式 */
  payChannel?: string
  /** 退款方式 */
  refundChannel?: string
  /** 退款失败原因（`refundStatus = 6` 时展示） */
  failedReason?: string
  /** 申请退款原因 */
  refundReason?: string
  /** 申请退款说明 */
  refundMessage?: string
  /** 审批意见 / 备注 */
  remark?: string
  /** 订单状态：1 未支付 2 已支付 3 已关闭 4 已完成 5 已报名 6 已退款 */
  status?: number
  /** 退款状态：1 待审批 2 取消退款 3 同意退款 4 拒绝退款 5 退款成功 6 退款失败 */
  refundStatus?: number
  /** 当前状态说明文案（进度条顶部那行） */
  message?: string
  /** 订单进度节点 */
  nodes?: OrderProgressNodeVO[]
  /** 课程名称 */
  name?: string
  /** 子订单总价（分） */
  price?: number
  /** 实付金额（分） */
  realPayAmount?: number
  /** 优惠券文案 */
  couponDesc?: string
  /** 优惠金额（分） */
  discountAmount?: number
  /** 学习有效期截止时间 */
  studyValidTime?: string
  /** 是否可发起退款（后端判定，前端不要自己算） */
  canRefund?: boolean
}

/** 子订单分页查询，对应后端 `OrderDetailPageQuery`（继承 `PageQuery`，所以有 `pageNo` / `pageSize`） */
export interface OrderDetailPageQuery extends PageQuery {
  /** 子订单 id */
  id?: Id
  /** 订单状态 */
  status?: number
  /** 退款状态 */
  refundStatus?: number
  /** 支付渠道编码 */
  payChannel?: string
  /** 学员手机号 */
  mobile?: string
  /** 下单时间起（`yyyy-MM-dd HH:mm:ss`，后端是 `LocalDateTime`，不要传 ISO 带 Z 的串） */
  orderStartTime?: string
  /** 下单时间止 */
  orderEndTime?: string
}

/** 支付渠道，对应后端 `PayChannelVO`（`GET /trade/v2/pay/channels`） */
export interface PayChannelVO {
  id: Id
  name?: string
  /** 渠道编码，筛选时要传这个（不是 id） */
  channelCode?: string
  /** 优先级，越小越靠前 */
  channelPriority?: number
  channelIcon?: string
}

// ============================================================
//  接口
// ============================================================

/**
 * 子订单分页（管理端订单列表）。
 *
 * 后端：`GET /trade/v2/order-details/page`，query 为 `OrderDetailPageQuery`，
 * 返回 `PageDTO<OrderDetailPageVO>`。
 * 这是 tj-trade 里**唯一**跨用户的订单列表接口（`/v2/orders/page` 只能查到自己）。
 */
export function getOrderDetailPage(
  params: OrderDetailPageQuery,
): Promise<ApiResponse<PageDTO<OrderDetailPageVO>>> {
  return request.get(`${TRADE_API_PREFIX}/v2/order-details/page`, { params })
}

/**
 * 子订单详情（含订单进度节点）。
 *
 * 后端：`GET /trade/v2/order-details/{id}`，路径参数是**子订单 id**（不是总订单 id），
 * 返回 `OrderDetailAdminVO`。`id` 原样透传（雪花号不能用 `Number()` 转）。
 */
export function getOrderDetail(id: Id): Promise<ApiResponse<OrderDetailAdminVO>> {
  return request.get(`${TRADE_API_PREFIX}/v2/order-details/${id}`)
}

/** 管理端订单明细金额汇总，对应后端 `OrderDetailStatsVO`（单位：分） */
export interface OrderDetailStatsVO {
  totalCount?: number
  totalAmount?: number
  unpaidAmount?: number
  closedAmount?: number
  refundedAmount?: number
  paidAmount?: number
}

/**
 * 订单明细金额汇总统计（顶部汇总卡片）。
 *
 * 后端：`GET /trade/v2/order-details/stats`，返回 `OrderDetailStatsVO`（金额单位：分）。
 */
export function getOrderStats(): Promise<ApiResponse<OrderDetailStatsVO>> {
  return request.get(`${TRADE_API_PREFIX}/v2/order-details/stats`)
}

/**
 * 支付渠道列表（筛选项用）。
 *
 * 后端：`GET /trade/v2/pay/channels`，返回 `List<PayChannelVO>`。
 * 注意 tj-pay 还有一份 `GET /pay/v2/pay-channels/list`（`PayChannelDTO`，admin-only），
 * 两者字段基本一致；这里用 trade 侧这份，因为订单筛选项传的就是 trade 的 `payChannel` 字符串。
 */
export function getOrderPayChannels(): Promise<ApiResponse<PayChannelVO[]>> {
  return request.get(`${TRADE_API_PREFIX}/v2/pay/channels`)
}
