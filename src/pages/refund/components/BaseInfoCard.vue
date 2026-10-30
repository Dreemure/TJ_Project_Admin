<script setup lang="ts">
/**
 * 退款订单信息（迁移自 `tj-admin/src/pages/refund/components/BaseInfo.vue`）。
 *
 * 展示口径按后端 `RefundApplyVO` 的真实字段：
 *   - 顶部两行是「申请原因：`refundReason`」「退款说明：`questionDesc`」（VO 上没有
 *     `refundMessage` 之外的说明字段，两个名字都读一遍，取到哪个显示哪个）；
 *   - 「课程信息」块：`name` 课程名、`price` 课程价格（分）、`studyValidDuration`
 *     课程有效期（`studyValidTime` 兜底）；
 *   - 价格块：`price` 子订单总价、`couponDesc` 优惠券、`discountAmount` 优惠金额、
 *     `realPayAmount` 实付金额 —— 全部是**分**，统一 `decimalsReplenish`。
 *
 * ⚠️ 老项目在「课程有效期」下面无条件渲染一行 `退款课程无法学习`（`p.warnTip`）；
 *    这一行只在「退款成功（5）」时才成立，所以这里补上条件，其它状态不再出现误导性提示。
 */
import { computed } from 'vue'

import type { RefundApplyVO } from '@/api/refund'
import { decimalsReplenish } from '@/utils/format'
import { formatTimeOrdinary } from '@/utils/datetime'

const props = defineProps<{
  detail?: RefundApplyVO
  loading: boolean
}>()

/** 空值统一显示「无」（老项目逐字段写 `x === '' ? '无' : x`） */
function text(value: unknown): string {
  if (value === null || value === undefined || value === '') return '无'
  return String(value)
}

/** 时间字段：展示成 `YYYY.MM.DD HH:mm:ss`，解析不出来时显示「无」 */
function timeText(value: unknown): string {
  if (value === null || value === undefined || value === '') return '无'
  return formatTimeOrdinary(value) ?? String(value)
}

/** 退款说明：VO 上说明字段在 `questionDesc`，部分 VO 叫 `refundMessage`，两个都读 */
const refundMessage = computed(() => props.detail?.questionDesc ?? props.detail?.refundMessage)

/** 课程有效期：优先时长文案，其次截止时间 */
const validDuration = computed(
  () => props.detail?.studyValidDuration ?? props.detail?.studyValidTime ?? '',
)

/** 优惠券文案：没用到券时显示「未使用优惠券」（老项目文案） */
const couponText = computed(() => props.detail?.couponDesc || '未使用优惠券')

/** 优惠金额 / 实付金额：0 分显示「0.00元」（老项目对 0 有单独分支） */
function moneyText(fen: number | undefined): string {
  return `${decimalsReplenish(fen ?? 0)}元`
}
</script>

<template>
  <div v-loading="loading">
    <div class="ft-16 ft-wt-600 marg-bt-15">订单信息</div>

    <el-alert type="info" :closable="false" class="marg-bt-15">
      <p>申请原因：{{ text(detail?.refundReason) }}</p>
      <p>退款说明：{{ text(refundMessage) }}</p>
    </el-alert>

    <el-descriptions :column="3" border>
      <el-descriptions-item label="总订单">{{ text(detail?.orderId) }}</el-descriptions-item>
      <el-descriptions-item label="子订单ID">
        {{ text(detail?.orderDetailId) }}
      </el-descriptions-item>
      <el-descriptions-item label="支付流水号">{{ text(detail?.payOrderNo) }}</el-descriptions-item>
      <el-descriptions-item label="退款ID">{{ text(detail?.id) }}</el-descriptions-item>
      <el-descriptions-item label="退款流水号">
        {{ text(detail?.refundOrderNo) }}
      </el-descriptions-item>
      <el-descriptions-item label="学员名称">
        {{ text(detail?.studentName) }}
      </el-descriptions-item>
      <el-descriptions-item label="手机号">{{ text(detail?.mobile) }}</el-descriptions-item>
      <el-descriptions-item label="退款申请人">
        {{ text(detail?.refundProposerName) }}
      </el-descriptions-item>
      <el-descriptions-item label="支付方式">
        {{ text(detail?.payChannel) }}
      </el-descriptions-item>
      <el-descriptions-item label="退款方式">
        {{ text(detail?.refundChannel) }}
      </el-descriptions-item>
      <el-descriptions-item label="下单时间">
        {{ timeText(detail?.orderTime) }}
      </el-descriptions-item>
      <el-descriptions-item label="支付时间">
        {{ timeText(detail?.paySuccessTime) }}
      </el-descriptions-item>
      <el-descriptions-item label="退款申请时间">
        {{ timeText(detail?.createTime) }}
      </el-descriptions-item>
      <el-descriptions-item label="退款审批时间">
        {{ timeText(detail?.approveTime) }}
      </el-descriptions-item>
      <!-- 退款失败原因只有失败（6）时后端才给，有值才展示 -->
      <el-descriptions-item v-if="detail?.failedReason" label="退款失败原因">
        {{ text(detail?.failedReason) }}
      </el-descriptions-item>
    </el-descriptions>

    <div class="ft-16 ft-wt-600 marg-tp-20 marg-bt-15">课程信息</div>

    <el-table :data="detail ? [detail] : []" border>
      <el-table-column label="课程名称" prop="name" min-width="220" />
      <el-table-column label="课程价格(元)" width="140">
        <template #default="{ row }">{{ decimalsReplenish(row.price) }}</template>
      </el-table-column>
      <el-table-column label="课程有效期" min-width="200">
        <template #default>
          <div>{{ validDuration || '--' }}</div>
          <div v-if="detail?.status === 5" class="tip-warning">退款课程无法学习</div>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无课程信息" :image-size="60" />
      </template>
    </el-table>

    <div class="price-box marg-tp-15">
      <p>
        子订单总价：<span>{{ moneyText(detail?.price) }}</span>
      </p>
      <p>
        优惠券：<span>{{ couponText }}</span>
      </p>
      <p>
        优惠金额：<span>{{ moneyText(detail?.discountAmount) }}</span>
      </p>
      <p class="paid">
        实付金额：<span class="paid-amount">{{ moneyText(detail?.realPayAmount) }}</span>
      </p>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.tip-warning {
  margin-top: 4px;
  font-size: 13px;
  color: var(--color-warning);
}

.price-box {
  p {
    margin-bottom: 6px;
    color: var(--color-font2);
  }

  .paid {
    font-weight: 600;
  }

  .paid-amount {
    font-size: 18px;
    color: var(--color-error1);
  }
}
</style>
