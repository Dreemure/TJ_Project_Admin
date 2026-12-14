<script setup lang="ts">
/**
 * 订单详情（迁移自 `tj-admin/src/pages/order/details.vue`）。
 *
 * 数据源：`GET /trade/v2/order-details/{id}` → `OrderDetailAdminVO`。
 *
 * 与老项目的差异：
 *   1. 老项目用 `provide('getList')` 让弹层反向刷新父页面（`Result.vue` 里还因此漏了
 *      `defineEmits` 直接 `$emit` 报 ReferenceError），这里改成子组件 `emit` + 页面 `run()` 重取；
 *   2. 老项目「订单进度」那行状态图指向 5 张并不存在的 png（§6.8），这里只保留后端给的
 *      `message` 文案 + `el-timeline` 节点，不再渲染破图；
 *   3. 金额一律 `decimalsReplenish`（分 → 元），不再自己写 `(x/100).toFixed(2)`。
 *
 * 页码参数是 **id（子订单号）字符串**：`route.query.id` 缺失时直接空状态，不发请求。
 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRequest } from 'vue-hooks-plus'
import { getOrderDetail, type OrderDetailAdminVO } from '@/api/order'
import { unwrapData } from '@/api/types'
import SkeletonBlock from '@/components/SkeletonBlock.vue'

import OrderInfoCard from './components/OrderInfoCard.vue'
import OrderProgress from './components/OrderProgress.vue'
import RefundDialog from './components/RefundDialog.vue'

definePage({
  meta: {
    title: '订单详情',
    hidden: true,
  },
})

const route = useRoute()
const router = useRouter()

/**
 * 子订单 id：原样取 query 里的字符串。
 *
 * 不写 `Number(id)`：雪花号（≈1.9e18）超出 JS 安全整数，转完就变成
 * `1900000000000000000` 这种错 id，后端必然查不到。
 */
const detailId = computed<string>(() => {
  const raw = route.query.id
  return typeof raw === 'string' ? raw : ''
})

const refundDialogVisible = ref(false)

/** 详情：id 缺失时 `manual: true` + 不调用 `run()`，一次请求都不发 */
const {
  data,
  loading,
  run: loadDetail,
} = useRequest(() => getOrderDetail(detailId.value), {
  formatResult: unwrapData<OrderDetailAdminVO>,
  manual: true,
  onError: () => undefined,
})

if (detailId.value) {
  void loadDetail()
}

const detail = computed<OrderDetailAdminVO | undefined>(() => data.value)

/** 后端判定可退款才给按钮（前端不自己按状态算，避免和后端规则不一致） */
const canRefund = computed(() => detail.value?.canRefund === true)

function handleBack(): void {
  void router.push('/order')
}

/** 退款弹层提交成功：关弹层 + 重取详情（退款状态、进度节点都会变） */
async function handleRefundSuccess(): Promise<void> {
  refundDialogVisible.value = false
  await loadDetail()
}
</script>

<template>
  <div>
    <!-- id 缺失（或不是字符串）：直接空状态，不发请求 -->
    <div v-if="!detailId" class="page-card">
      <el-empty description="缺少订单 id，无法查看详情" />
    </div>

    <template v-else>
      <div v-if="loading && !detail" class="page-card">
        <SkeletonBlock variant="descriptions" :rows="5" :column-count="3" />
      </div>

      <template v-else>
        <div class="page-card">
          <OrderProgress
            :status="detail?.status"
            :refund-status="detail?.refundStatus"
            :message="detail?.message"
            :nodes="detail?.nodes"
            :loading="loading"
          />
        </div>

        <div class="page-card">
          <OrderInfoCard :detail="detail" :loading="loading" />

          <div class="fx-ct marg-tp-15">
            <!-- 后端 canRefund=false 时禁用（老项目也是禁用态），不允许前端绕过判定 -->
            <el-button
              :disabled="!canRefund"
              :title="canRefund ? '' : '当前子订单不可发起退款'"
              @click="refundDialogVisible = true"
            >
              发起退款
            </el-button>
          </div>
        </div>
      </template>

      <div class="page-card fx-ct">
        <el-button @click="handleBack">返回</el-button>
      </div>

      <RefundDialog
        v-if="detail"
        v-model:visible="refundDialogVisible"
        :order-detail-id="detail.id"
        @success="handleRefundSuccess"
      />
    </template>
  </div>
</template>
