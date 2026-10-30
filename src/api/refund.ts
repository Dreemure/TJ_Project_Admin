/**
 * 退款接口（tj-trade，网关前缀 `/trade`）。
 *
 * 对应后端 `RefundApplyController`（`tj-trade\...\Controller\RefundApplyController.java`）：
 *   - `GET  /trade/v2/refund-apply/page`     —— 退款申请分页（admin-only）
 *   - `GET  /trade/v2/refund-apply/{id}`     —— 退款详情（admin-only）
 *   - `PUT  /trade/v2/refund-apply/approval` —— 审批（admin-only）
 *   - `GET  /trade/v2/refund-apply/next`     —— 下一个待审批（admin-only，可能为 null）
 *   - `POST /trade/v2/refund-apply`          —— 学员发起退款（订单详情页的「发起退款」复用）
 *
 * ⚠️ 老项目的「强制退款 / 重试退款 / 重新查询渠道」**没有后端接口**：
 *    `docs/api-controllers.md` §6.10 明确「approval 是唯一能推动状态的调用」，
 *    渠道侧的 `POST /pay/v2/refund-orders` 是内部接口（要 `bizOrderNo` / `bizRefundOrderNo` /
 *    `refundAmount`，由 trade 服务组装调用），管理端不能直接打。
 *    所以本项目不提供这两个动作，页面也不放按钮 —— 不臆造 URL。
 */
import { TRADE_API_PREFIX } from '@/api/prefix'
import type { ApiResponse, Id, PageDTO, PageQuery } from '@/api/types'
import request from '@/utils/request'

// ============================================================
//  状态字典
// ============================================================

/**
 * 退款状态字典（退款列表筛选 + 退款详情 + 订单列表的退款状态列共用）。
 *
 * 1 待审批、2 取消退款、3 同意退款、4 拒绝退款、5 退款成功、6 退款失败。
 * ⚠️ 老项目 `commonData.refundStatusData` 把 2 写成「学员取消退款」，
 *    但三个页面渲染的都是「取消退款」（见 `docs/tj-admin-inventory.md` §4.4），这里取页面文案。
 */
export const refundStatusData = [
  { value: 1, label: '待审批' },
  { value: 2, label: '取消退款' },
  { value: 3, label: '同意退款' },
  { value: 4, label: '拒绝退款' },
  { value: 5, label: '退款成功' },
  { value: 6, label: '退款失败' },
] as const

/** 退款状态取值：1 待审批 2 取消退款 3 同意退款 4 拒绝退款 5 退款成功 6 退款失败 */
export type RefundStatus = (typeof refundStatusData)[number]['value']

/**
 * 退款状态 → 中文标签（表格单元格用）。
 *
 * 由 `refundStatusData` 派生；类型写成 `Record<number, string>`，
 * 后端给出字典外取值时页面显示 `--`，不是空白。
 */
export const refundStatusLabelMap: Record<number, string> = Object.fromEntries(
  refundStatusData.map((item) => [item.value, item.label]),
)

/**
 * 审批结果字典，对应老项目 `commonData.resultData`。
 *
 * 后端 `ApproveFormDTO.approveType` 是 `Integer`，1 = 同意，2 = 拒绝（无独立枚举类）。
 */
export const refundApproveTypeData = [
  { value: 1, label: '同意' },
  { value: 2, label: '拒绝' },
] as const

/**
 * 退款原因选项（「发起退款」弹层里的单选）。
 *
 * 取值与老项目 `order/components/refund.vue` 完全一致：老项目 `:label="item.label"`
 * 绑的就是**中文字符串**，提交的也是这个字符串（后端 `RefundFormDTO.refundReason` 是 `String`），
 * 所以这里不要改成数字，否则和订单详情页的展示口径对不上。
 */
export const refundReasonOptions = [
  '由于技术故障引发课程无法学习',
  '未使用优惠券',
  '个人原因（个人网络原因、计划有变、账号异常等）',
  '课程内容不感兴趣',
  '其他',
] as const

// ============================================================
//  类型
// ============================================================

/**
 * 退款申请列表行，对应后端 `RefundApplyPageVO`。
 *
 * 表格渲染只需要这几个字段；审批动作在详情页做，列表页只负责跳转。
 * `refundAmount` 单位是**分**；`approveTime` 后端声明是 `String`，`createTime` /
 * `refundSuccessTime` 是 `LocalDateTime`（格式化成 `yyyy-MM-dd HH:mm:ss` 下发）。
 */
export interface RefundApplyPageVO {
  id: Id
  /** 子订单 id */
  orderDetailId?: Id
  /** 总订单 id */
  orderId?: Id
  /** 退款金额（分） */
  refundAmount?: number
  /** 申请人 */
  proposerName?: string
  /** 申请人手机号 */
  proposerMobile?: string
  /** 退款状态：1 待审批 2 取消退款 3 同意退款 4 拒绝退款 5 退款成功 6 退款失败 */
  status?: number
  /** 后端拼好的状态文案 */
  refundStatusDesc?: string
  /** 申请时间 */
  createTime?: string
  /** 处理人 */
  approverName?: string
  /** 处理时间 */
  approveTime?: string
  /** 退款成功时间 */
  refundSuccessTime?: string
}

/**
 * 退款详情，对应后端 `RefundApplyVO`（`GET /trade/v2/refund-apply/{id}`）。
 *
 * 与用户端 `TJ_Project_Protal/src/api/order.ts` 的同名类型是同一份 VO，
 * 这里只补管理端用到的字段说明：
 *   - `questionDesc` 是「申请退款说明」（字段名叫 Desc，不是 question，别被误导）；
 *   - `refundMessage` 在部分 VO 上也承载说明文案，展示时两个都读一遍；
 *   - `price` / `realPayAmount` / `discountAmount` 单位是**分**；
 *   - `payOrderNo` / `refundOrderNo` 后端是 `Long`，按 `Id` 声明、原样展示。
 */
export interface RefundApplyVO {
  id: Id
  orderDetailId?: Id
  orderId?: Id
  /** 支付流水号 */
  payOrderNo?: Id
  /** 退款流水号 */
  refundOrderNo?: Id
  /** 支付方式 */
  payChannel?: string
  /** 退款方式 */
  refundChannel?: string
  /** 申请退款原因 */
  refundReason?: string
  /** 申请退款说明 */
  questionDesc?: string
  /** 申请退款说明（部分 VO 字段名） */
  refundMessage?: string
  /** 学员名称 */
  studentName?: string
  /** 学员手机号 */
  mobile?: string
  /** 退款申请人 */
  refundProposerName?: string
  /** 下单时间 */
  orderTime?: string
  /** 支付时间 */
  paySuccessTime?: string
  /** 退款申请时间 */
  createTime?: string
  /** 审批时间 */
  approveTime?: string
  /** 状态说明文案 */
  message?: string
  /** 审批意见 */
  approveOpinion?: string
  /** 备注 */
  remark?: string
  /** 课程名称 */
  name?: string
  /** 课程价格（分） */
  price?: number
  /** 实付金额（分） */
  realPayAmount?: number
  /** 优惠券文案 */
  couponDesc?: string
  /** 优惠金额（分） */
  discountAmount?: number
  /** 学习有效期 */
  studyValidTime?: string
  /** 学习有效期时长文案 */
  studyValidDuration?: string
  /** 退款状态：1 待审批 2 取消退款 3 同意退款 4 拒绝退款 5 退款成功 6 退款失败 */
  status?: number
  /** 退款失败原因 */
  failedReason?: string
}

/** 退款分页查询，对应后端 `RefundApplyPageQuery`（继承 `PageQuery`） */
export interface RefundApplyPageQuery extends PageQuery {
  /** 退款 id */
  id?: Id
  /** 退款状态 */
  refundStatus?: number
  /** 子订单 id */
  orderDetailId?: Id
  /** 总订单 id */
  orderId?: Id
  /** 学员手机号 */
  mobile?: string
  /** 申请时间起（`yyyy-MM-dd HH:mm:ss`） */
  applyStartTime?: string
  /** 申请时间止 */
  applyEndTime?: string
}

/**
 * 退款申请入参，对应后端 `RefundFormDTO`。
 *
 * 按**子订单**（`orderDetailId`）退款，不是按总订单；`applyerType` 是老项目多传的字段，
 * 后端 DTO 上没有，不传。
 */
export interface RefundFormDTO {
  /** 子订单 id（`OrderDetailAdminVO.id`） */
  orderDetailId: Id
  /** 退款原因（选项文案，中文字符串） */
  refundReason: string
  /** 退款说明 */
  questionDesc: string
}

/** 退款审批入参，对应后端 `ApproveFormDTO` */
export interface ApproveFormDTO {
  /** 退款申请 id（`RefundApplyVO.id`，以 body 为准，路径上没有 id） */
  id: Id
  /** 审批结果：1 同意，2 拒绝 */
  approveType: number
  /** 审批意见（拒绝时必填，见页面校验） */
  approveOpinion?: string
  /** 备注 */
  remark?: string
}

// ============================================================
//  接口
// ============================================================

/**
 * 退款申请分页（退款管理列表）。
 *
 * 后端：`GET /trade/v2/refund-apply/page`，query 为 `RefundApplyPageQuery`，
 * 返回 `PageDTO<RefundApplyPageVO>`。
 * 老项目 `api/refund.js#getRefundPage` 打的是 `/ts/refund-apply/page`（旧前缀已废弃）。
 */
export function getRefundPage(
  params: RefundApplyPageQuery,
): Promise<ApiResponse<PageDTO<RefundApplyPageVO>>> {
  return request.get(`${TRADE_API_PREFIX}/v2/refund-apply/page`, { params })
}

/**
 * 退款详情。
 *
 * 后端：`GET /trade/v2/refund-apply/{id}`，路径参数是**退款申请 id**（不是子订单 id），
 * 返回 `RefundApplyVO`。注意还有一个 `GET /v2/refund-apply/detail/{id}` 是按子订单 id 查的
 * （用户端在用），管理端走这个按退款 id 查的即可。
 */
export function getRefundDetail(id: Id): Promise<ApiResponse<RefundApplyVO>> {
  return request.get(`${TRADE_API_PREFIX}/v2/refund-apply/${id}`)
}

/**
 * 审批退款申请（同意 / 拒绝）。
 *
 * 后端：`PUT /trade/v2/refund-apply/approval`，body 为 `ApproveFormDTO{id,approveType,approveOpinion,remark}`，
 * 返回 `R<Void>`。**这是唯一能推动退款状态的接口**：没有强制退款、没有重试、没有重新查询渠道。
 */
export function approveRefund(data: ApproveFormDTO): Promise<ApiResponse<void>> {
  return request.put(`${TRADE_API_PREFIX}/v2/refund-apply/approval`, data)
}

/**
 * 查询下一个待审批的退款申请（「保存并继续」用）。
 *
 * 后端：`GET /trade/v2/refund-apply/next`，返回 `RefundApplyVO`，**没有待审批时 `data` 为 null**，
 * 调用方必须判空（老项目直接把 `res.data.id` 拼进路由，拼出过 `/refundDetails/null`）。
 */
export function getNextRefundApply(): Promise<ApiResponse<RefundApplyVO | null>> {
  return request.get(`${TRADE_API_PREFIX}/v2/refund-apply/next`)
}

/**
 * 发起退款申请（订单详情页的「发起退款」）。
 *
 * 后端：`POST /trade/v2/refund-apply`，body 为 `RefundFormDTO`，返回 `R<Void>`。
 * 接口本身是学员侧的（申请人取令牌里的用户），管理端代申请时后端会按管理员身份记录 ——
 * 老项目也是这么用的（`order/components/refund.vue`），保持一致。
 */
export function applyRefund(data: RefundFormDTO): Promise<ApiResponse<void>> {
  return request.post(`${TRADE_API_PREFIX}/v2/refund-apply`, data)
}
