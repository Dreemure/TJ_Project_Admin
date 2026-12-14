/**
 * 营销中心 / 优惠券接口（tj-promotion，网关前缀 `/promotion`）。
 *
 * 对应后端：
 *   - `CouponController`       `/promotion/v2/coupons/**`（定义 + 发放 + 暂停 + 删除）
 *   - `ExchangeCodeController` `/promotion/v2/codes/page`（兑换码分页，只能查不能建/导出）
 *
 * 与老项目 `tj-admin/src/api/marketing.js` 的差异（**照抄必 404**）：
 *   - 老前缀 `/prs` 已废弃，真实前缀是 `/promotion`，且所有路径都带 `/v2`
 *     （网关 `StripPrefix=1`，子服务只看到 `/v2/...`）；
 *   - 老项目把「优惠券规则」文案写在前端 `formatRule` 里，本项目保留同名逻辑
 *     `formatCouponRule`（后端 `CouponPageVO` 里确实没有 rule 字段）。
 *
 * 字段口径（见 docs/api-controllers.md §2.0 / §2.11）：
 *   - 金额 `thresholdAmount` / `discountValue` / `maxDiscountAmount` 单位是**分**，
 *     展示前用 `decimalsReplenish`（÷100 保留两位）；
 *   - 折扣券的 `discountValue` 是「折 × 10」（8.5 折 → 85），展示前 ÷10；
 *   - id 是雪花号，前端一律当 `Id = number | string` 透传，不要 `Number(id)`。
 */
import { PROMOTION_API_PREFIX } from '@/api/prefix'
import type { ApiResponse, Id, PageDTO, PageQuery } from '@/api/types'
import { decimalsReplenish } from '@/utils/format'
import request from '@/utils/request'

// ========== 枚举 ==========

/**
 * 优惠券类型，等同后端 `DiscountType`：
 * `1` 每满减 / `2` 折扣 / `3` 无门槛 / `4` 满减。
 *
 * ⚠️ 顺序不是 1-2-3-4：老项目 `commonData.js#couponsTypeData` 的展示顺序是 1/4/2/3，
 * 单选项顺序按老项目保留（见 `COUPON_TYPE_OPTIONS`）。
 */
export type CouponDiscountType = 1 | 2 | 3 | 4

/** 推广方式，等同后端 `ObtainType`：`1` 手动领取 / `2` 发放兑换码 */
export type CouponObtainWay = 1 | 2

/** 优惠券状态，等同后端 `CouponStatus`：`1` 待发放 / `2` 未开始 / `3` 发放中 / `4` 发放结束 / `5` 暂停 */
export type CouponStatus = 1 | 2 | 3 | 4 | 5

/** 字典项：`value` 直接提交给后端，`label` 只用于展示 */
export interface DictOption<T = number> {
  value: T
  label: string
}

// ========== 字典（值逐条来自老项目，不要"顺手"改文案） ==========

/**
 * 优惠券类型下拉/单选。
 * 来源：老项目 `tj-admin/src/utils/commonData.js#couponsTypeData`（顺序也照抄：1 每满减 / 4 满减 / 2 折扣 / 3 无门槛）。
 */
export const COUPON_TYPE_OPTIONS: DictOption<CouponDiscountType>[] = [
  { value: 1, label: '每满减' },
  { value: 4, label: '满减' },
  { value: 2, label: '折扣' },
  { value: 3, label: '无门槛' },
]

/**
 * 折扣类型（后端 `DiscountType` 枚举口径）。
 * 来源：老项目 `tj-admin/src/api/marketing.js#formatRule` 里的常量命名
 * （`PER_PRICE_DISCOUNT=1` / `RATE_DISCOUNT=2` / `NO_THRESHOLD=3` / `PRICE_DISCOUNT=4`）。
 */
export const DISCOUNT_TYPE_OPTIONS: DictOption<CouponDiscountType>[] = [
  { value: 1, label: '每满减（PER_PRICE_DISCOUNT）' },
  { value: 2, label: '折扣（RATE_DISCOUNT）' },
  { value: 3, label: '无门槛（NO_THRESHOLD）' },
  { value: 4, label: '满减（PRICE_DISCOUNT）' },
]

/**
 * 优惠券状态。
 * 来源：老项目 `commonData.js#couponsStatusData`（1 待发放 / 2 未开始 / 3 进行中 / 4 已结束 / 5 已暂停）。
 */
export const COUPON_STATUS_OPTIONS: DictOption<CouponStatus>[] = [
  { value: 1, label: '待发放' },
  { value: 2, label: '未开始' },
  { value: 3, label: '进行中' },
  { value: 4, label: '已结束' },
  { value: 5, label: '已暂停' },
]

/** 使用范围：来源老项目 `commonData.js#couponsScopeData`（0 不限定 / 1 指定课程分类） */
export const COUPON_SCOPE_OPTIONS: DictOption<0 | 1>[] = [
  { value: 0, label: '不限定' },
  { value: 1, label: '指定课程分类' },
]

/** 推广方式：来源老项目 `commonData.js#couponsWayData`（1 手动领取 / 2 指定发放） */
export const COUPON_WAY_OPTIONS: DictOption<CouponObtainWay>[] = [
  { value: 1, label: '手动领取' },
  { value: 2, label: '指定发放' },
]

/** 发放方式：来源老项目 `commonData.js#grantTypeData`（1 立刻发放 / 2 定时发放） */
export const GRANT_TYPE_OPTIONS: DictOption<1 | 2>[] = [
  { value: 1, label: '立刻发放' },
  { value: 2, label: '定时发放' },
]

/** 使用期限方式：来源老项目 `commonData.js#grantDeadlineData`（1 固定天数 / 2 固定时间段） */
export const GRANT_DEADLINE_OPTIONS: DictOption<1 | 2>[] = [
  { value: 1, label: '固定天数' },
  { value: 2, label: '固定时间段' },
]

/** 兑换码状态：来源老项目 `commonData.js#redeemTypeData`（1 未兑换 / 2 已兑换），对应后端 `ExchangeCodeStatus` */
export const REDEEM_TYPE_OPTIONS: DictOption<1 | 2>[] = [
  { value: 1, label: '未兑换' },
  { value: 2, label: '已兑换' },
]

/** 状态文案：未知/空返回 `''`，页面用 `|| '--'` 兜底 */
export function getCouponStatusLabel(status?: number | null): string {
  return COUPON_STATUS_OPTIONS.find((item) => item.value === status)?.label ?? ''
}

/** 优惠券类型文案：未知/空返回 `''` */
export function getCouponTypeLabel(type?: number | null): string {
  return COUPON_TYPE_OPTIONS.find((item) => item.value === type)?.label ?? ''
}

/** 推广方式文案：老项目用 `obtainWay === 1 ? 手动领取 : 指定发放`，这里对未知值也给同一兜底 */
export function getObtainWayLabel(way?: number | null): string {
  return way === 1 ? '手动领取' : '指定发放'
}

// ========== VO / DTO ==========

/** 优惠券列表行，对应后端 `CouponPageVO` */
export interface CouponPageVO {
  id: Id
  name?: string
  /** 是否限定使用范围 */
  specific?: boolean
  discountType?: CouponDiscountType
  /** 满减门槛，单位分 */
  thresholdAmount?: number
  /** 优惠值：满减/无门槛是分，折扣是「折 × 10」 */
  discountValue?: number
  /** 最高减免，单位分 */
  maxDiscountAmount?: number
  obtainWay?: CouponObtainWay
  /** 已使用 / 已领取 / 总发放 */
  usedNum?: number
  issueNum?: number
  totalNum?: number
  createTime?: string
  issueBeginTime?: string
  issueEndTime?: string
  termDays?: number
  termBeginTime?: string
  termEndTime?: string
  status?: CouponStatus
}

/** 优惠券使用范围，对应后端 `CouponDetailVO.scopes[]`（只有三级分类 id + name） */
export interface CouponScopeVO {
  id: Id
  name?: string
}

/** 优惠券详情，对应后端 `CouponDetailVO` */
export interface CouponDetailVO {
  id: Id
  name?: string
  scopes?: CouponScopeVO[]
  discountType?: CouponDiscountType
  thresholdAmount?: number
  discountValue?: number
  maxDiscountAmount?: number
  issueBeginTime?: string
  issueEndTime?: string
  termDays?: number
  termBeginTime?: string
  termEndTime?: string
  totalNum?: number
  userLimit?: number
  obtainWay?: CouponObtainWay
}

/** 优惠券分页查询，对应后端 `CouponQuery extends PageQuery` */
export interface CouponQuery extends PageQuery {
  type?: number
  status?: number
  name?: string
}

/**
 * 新增/修改优惠券请求体，字段名逐条对应后端 `CouponFormDTO`。
 *
 * 注意 `scopes` 是**三级分类 id 数组**（不是级联路径），`specific` 为 false 时不生效。
 */
export interface CouponFormDTO {
  id?: Id
  name?: string
  specific?: boolean
  scopes?: Id[]
  discountType?: CouponDiscountType
  thresholdAmount?: number
  discountValue?: number
  maxDiscountAmount?: number
  totalNum?: number
  userLimit?: number
  obtainWay?: CouponObtainWay
}

/**
 * 发放（领用/使用期限）请求体，对应后端 `CouponIssueFormDTO`。
 *
 * 二选一：`termDays`（固定天数）或 `termBeginTime` + `termEndTime`（固定时间段）；
 * `issueBeginTime` 只有「定时发放」才传，立刻发放只传 `issueEndTime`。
 */
export interface CouponIssueFormDTO {
  id?: Id
  issueBeginTime?: string
  issueEndTime?: string
  termDays?: number
  termBeginTime?: string
  termEndTime?: string
}

/** 兑换码分页查询，对应后端 `CodeQuery extends PageQuery` */
export interface CodeQuery extends PageQuery {
  couponId?: Id
  /** 1 未兑换 / 2 已兑换（`ExchangeCodeStatus`） */
  status?: number
}

/** 兑换码，对应后端 `ExchangeCodeVO`（唯一 id 是 `Integer` 的 VO） */
export interface ExchangeCodeVO {
  id: number
  code?: string
}

/** `formatCouponRule` 的入参：列表行/详情都满足 */
export interface CouponRuleSource {
  discountType?: number
  thresholdAmount?: number
  discountValue?: number
  maxDiscountAmount?: number
}

// ========== 接口函数 ==========

/**
 * 优惠券分页查询。
 *
 * `GET /promotion/v2/coupons/page`，query `CouponQuery{type,status,name,pageNo,pageSize}`（仅 admin）。
 * 返回 `PageDTO<CouponPageVO>`。
 */
export function queryCouponByPage(
  params: CouponQuery,
): Promise<ApiResponse<PageDTO<CouponPageVO>>> {
  return request.get(`${PROMOTION_API_PREFIX}/v2/coupons/page`, { params })
}

/**
 * 优惠券详情（列表「查看」、编辑回填、发放弹层都用这一个）。
 *
 * `GET /promotion/v2/coupons/{id}`，返回 `CouponDetailVO`（不含状态与统计字段）。
 */
export function queryCouponById(id: Id): Promise<ApiResponse<CouponDetailVO>> {
  return request.get(`${PROMOTION_API_PREFIX}/v2/coupons/${id}`)
}

/**
 * 新增优惠券。
 *
 * `POST /promotion/v2/coupons`，body `CouponFormDTO`；返回 `R<Void>`（不返回新 id，
 * 所以「保存并继续」只能停留在新增态，不能跳到新券的编辑页）。
 */
export function saveCoupon(data: CouponFormDTO): Promise<ApiResponse<void>> {
  return request.post(`${PROMOTION_API_PREFIX}/v2/coupons`, data)
}

/**
 * 修改优惠券：老项目 `updateCoupon`。
 *
 * `PUT /promotion/v2/coupons/{id}`，body `CouponFormDTO`（id 以**路径**为准，body 里的 id 后端会忽略）。
 */
export function updateCoupon(id: Id, data: CouponFormDTO): Promise<ApiResponse<void>> {
  return request.put(`${PROMOTION_API_PREFIX}/v2/coupons/${id}`, data)
}

/**
 * 删除优惠券（仅「待发放」状态可删）。
 *
 * `DELETE /promotion/v2/coupons/{id}`，返回 `R<Void>`。
 */
export function deleteCoupon(id: Id): Promise<ApiResponse<void>> {
  return request.delete(`${PROMOTION_API_PREFIX}/v2/coupons/${id}`)
}

/**
 * 发放优惠券（开始发放/定时发放，同时设置领用与使用期限）。
 *
 * `PUT /promotion/v2/coupons/{id}/issue`，body `CouponIssueFormDTO`；兑换码在这一步由后端生成。
 */
export function issueCoupon(id: Id, data: CouponIssueFormDTO): Promise<ApiResponse<void>> {
  return request.put(`${PROMOTION_API_PREFIX}/v2/coupons/${id}/issue`, data)
}

/**
 * 暂停发放：老项目 `configStopGrant`。
 *
 * `PUT /promotion/v2/coupons/{id}/pause`，**无请求体**，返回 `R<Void>`。
 */
export function pauseCoupon(id: Id): Promise<ApiResponse<void>> {
  return request.put(`${PROMOTION_API_PREFIX}/v2/coupons/${id}/pause`)
}

/**
 * 兑换码分页（列表「查看兑换码」弹层）。
 *
 * `GET /promotion/v2/codes/page`，query `CodeQuery{couponId,status,pageNo,pageSize}`（仅 admin）。
 */
export function queryExchangeCodePage(
  params: CodeQuery,
): Promise<ApiResponse<PageDTO<ExchangeCodeVO>>> {
  return request.get(`${PROMOTION_API_PREFIX}/v2/codes/page`, { params })
}

/**
 * 导出兑换码 CSV 文件（UTF-8 带 BOM）。
 *
 * `GET /promotion/v2/codes/export?couponId=...&status=...`，返回 `text/csv` 字节流。
 */
export function exportExchangeCodes(couponId: Id, status?: number): Promise<Blob> {
  return request.get(`${PROMOTION_API_PREFIX}/v2/codes/export`, {
    params: status !== undefined ? { couponId, status } : { couponId },
    responseType: 'blob',
  }) as unknown as Promise<Blob>
}

/**
 * 优惠券规则文案（纯前端函数，不请求后端）。
 *
 * 迁移自老项目 `tj-admin/src/api/marketing.js#formatRule`，文案模板逐字保留：
 *   1 每满减 `每满{满}元减{减}元，不超过{最高减}元`
 *   4 满减   `满{满}元减{减}元`
 *   3 无门槛 `无门槛抵扣{减}元`
 *   2 折扣   `满{满}元打{折}折，不超过{最高减}元`
 * 金额字段是分（走 `decimalsReplenish`），折扣字段是「折 × 10」（÷10 后去掉多余小数）。
 */
export function formatCouponRule(d: CouponRuleSource): string {
  const threshold = decimalsReplenish(d.thresholdAmount)
  const amount = decimalsReplenish(d.discountValue)
  const max = decimalsReplenish(d.maxDiscountAmount)
  switch (d.discountType) {
    case 1:
      return `每满${threshold}元减${amount}元，不超过${max}元`
    case 4:
      return `满${threshold}元减${amount}元`
    case 3:
      return `无门槛抵扣${amount}元`
    case 2:
      // 85 → 8.5折；80 → 8折（老项目直接 ÷10，会打印 8.000000000000002 这类浮点噪声）
      return `满${threshold}元打${Number(((d.discountValue ?? 0) / 10).toFixed(1))}折，不超过${max}元`
    default:
      return ''
  }
}
