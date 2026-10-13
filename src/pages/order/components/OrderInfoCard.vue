<script setup lang="ts">
/**
 * 订单信息（迁移自 `tj-admin/src/pages/order/components/Result.vue`，
 * 并合并了 `detailBaseInfo.vue` 里除进度条以外的四个信息块）。
 *
 * 老项目把「订单进度」和「ID编号 / 申请人信息 / 支付退款方式 / 申请审批意见」都放在
 * `detailBaseInfo.vue`，又把「课程信息 + 价格块」放在 `Result.vue`；这里按信息分组拆成
 * 「进度」和「订单信息」两个组件，页面里各占一张卡片，内容一个都没少。
 *
 * 展示口径（全部按后端 `OrderDetailAdminVO` 的真实字段名）：
 *   - `name` 课程名称、`price` 课程价格（分）、`studyValidTime` 学习有效期；
 *   - `couponDesc` 优惠券文案（老项目读的是 `couponRule`，VO 上没有这个字段 → 退化成「无」）；
 *   - `discountAmount` 优惠金额（分）、`realPayAmount` 实付金额（分）；
 *   - `refundStatus === 5`（退款成功）时提示「退款课程无法学习」（老项目行为）。
 */
import { computed } from 'vue'

import { decimalsReplenish } from '@/utils/format'

import { formatTimeOrdinary } from '@/utils/datetime'
import type { OrderDetailAdminVO } from '@/api/order'

const props = defineProps<{
  detail?: OrderDetailAdminVO
  loading: boolean
}>()

/** 空值统一显示「无」—— 老项目每个字段都写了一遍 `x === '' ? '无' : x`，这里收敛成一个函数 */
function text(value: unknown): string {
  if (value === null || value === undefined || value === '') return '无'
  return String(value)
}

const refundProposerSuffix = computed(() => {
  const name = props.detail?.refundProposerName
  if (!name) return ''
  // 老项目规则：申请人等于学员本人 → （学员），否则 → （管理员）
  return name === props.detail?.studentName ? '（学员）' : '（管理员）'
})

/** 优惠金额：0 分显示「无」（老项目就是 `!discountAmount ? '无' : …`） */
const discountText = computed(() => {
  const value = props.detail?.discountAmount
  return value ? decimalsReplenish(value) : '无'
})

/** 学习有效期：后端给的是截止时间，空值显示「无」 */
const validTimeText = computed(() => {
  const value = props.detail?.studyValidTime
  if (!value) return '无'
  return formatTimeOrdinary(value) ?? String(value)
})
</script>

<template>
  <div v-loading="loading">
    <div class="ft-16 ft-wt-600 marg-bt-15">订单信息</div>

    <el-descriptions :column="3" border>
      <el-descriptions-item label="总订单">{{ text(detail?.orderId) }}</el-descriptions-item>
      <el-descriptions-item label="子订单ID">{{ text(detail?.id) }}</el-descriptions-item>
      <el-descriptions-item label="支付流水号">{{ text(detail?.payOrderNo) }}</el-descriptions-item>
      <el-descriptions-item label="退款ID">{{ text(detail?.refundApplyId) }}</el-descriptions-item>
      <el-descriptions-item label="退款流水号">
        {{ text(detail?.refundOrderNo) }}
      </el-descriptions-item>
      <el-descriptions-item label="学员名称">
        {{ text(detail?.studentName) }}
      </el-descriptions-item>
      <el-descriptions-item label="手机号">{{ text(detail?.mobile) }}</el-descriptions-item>
      <el-descriptions-item label="退款申请人">
        {{ text(detail?.refundProposerName) }}{{ refundProposerSuffix }}
      </el-descriptions-item>
      <el-descriptions-item label="支付方式">
        {{ text(detail?.payChannel) }}
      </el-descriptions-item>
      <el-descriptions-item label="退款方式">
        {{ text(detail?.refundChannel) }}
      </el-descriptions-item>
      <!-- 退款失败原因只在退款失败（6）时出现，老项目也是这个条件 -->
      <el-descriptions-item v-if="detail?.refundStatus === 6" label="退款失败原因">
        {{ text(detail?.failedReason) }}
      </el-descriptions-item>
      <el-descriptions-item label="申请退款原因">
        {{ text(detail?.refundReason) }}
      </el-descriptions-item>
      <el-descriptions-item label="申请退款说明">
        {{ text(detail?.refundMessage) }}
      </el-descriptions-item>
      <el-descriptions-item label="审批意见">{{ text(detail?.remark) }}</el-descriptions-item>
    </el-descriptions>

    <div class="ft-16 ft-wt-600 marg-tp-20 marg-bt-15">课程信息</div>

    <el-table :data="detail ? [detail] : []" border>
      <el-table-column label="课程名称" prop="name" min-width="220" />
      <el-table-column label="课程价格(元)" width="140">
        <template #default="{ row }">{{ decimalsReplenish(row.price) }}</template>
      </el-table-column>
      <el-table-column label="学习有效期" min-width="200">
        <template #default>
          <div>{{ validTimeText }}</div>
          <!-- 退款成功的课程不能继续学习，老项目用一行橙色小字提示 -->
          <div v-if="detail?.refundStatus === 5" class="tip-warning">退款课程无法学习</div>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无课程信息" :image-size="60" />
      </template>
    </el-table>

    <div class="price-box marg-tp-15">
      <p>
        子订单总价：<span>{{ decimalsReplenish(detail?.price) }} 元</span>
      </p>
      <p>
        优惠券：<span>{{ text(detail?.couponDesc) }}</span>
      </p>
      <p>
        优惠金额：<span>{{ discountText }}</span>
      </p>
      <p class="paid">
        实付金额：<span class="paid-amount">{{ decimalsReplenish(detail?.realPayAmount) }} 元</span>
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
