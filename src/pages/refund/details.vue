<script setup lang="ts">
/**
 * 退款详情（迁移自 `tj-admin/src/pages/refund/details.vue`，老路由 `/order/refundDetails/:id`）。
 *
 * 数据源：`GET /trade/v2/refund-apply/{id}` → `RefundApplyVO`（路径参数是**退款申请 id**）。
 *
 * 结构：订单信息（`BaseInfoCard`）+ 处理结果 / 审批面板（`ApprovalPanel`）+ 底部按钮。
 * 底部按钮与老项目一致：`返回` 恒显；`保存并返回` / `保存并继续` 只在待审批（`status === 1`）时出现。
 *
 * 与老项目的差异：
 *   1. 老项目「保存并继续」在审批请求还没回来时就 `router.push('/order/refundDetails/' + refundId)`，
 *      而 `refundId` 从未赋值 → 跳到 `/refundDetails/null`；本项目由审批面板 `await` 完审批后
 *      `emit('next', id)` 再跳转，取不到 id 就弹「已全部审批完成」；
 *   2. 老项目 `fromData.value = res.data`（`reactive({})` 上不存在的 `value` 属性）导致模板里
 *      `fromData.value` 恒为 undefined，详情字段全靠巧合；这里用 `useRequest` 的 `data` 正常渲染。
 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRequest } from 'vue-hooks-plus'

import { getRefundDetail, type RefundApplyVO } from '@/api/refund'
import { unwrapData } from '@/api/types'
import { PERMISSION } from '@/config/permission-codes'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import { usePermission } from '@/stores/permission'

import AllApprovedDialog from './components/AllApprovedDialog.vue'
import ApprovalPanel from './components/ApprovalPanel.vue'
import BaseInfoCard from './components/BaseInfoCard.vue'

definePage({
  meta: {
    title: '退款详情',
    hidden: true,
  },
})

const route = useRoute()
const router = useRouter()

/** 退款申请 id：原样取 query 字符串（雪花号不能 `Number()`，会丢精度） */
const refundId = computed<string>(() => {
  const raw = route.query.id
  return typeof raw === 'string' ? raw : ''
})

const approvedDialogVisible = ref(false)
const panelRef = ref<InstanceType<typeof ApprovalPanel>>()

/** 详情：id 缺失时不发请求（`manual: true` + 条件调用） */
const {
  data,
  loading,
  run: loadDetail,
} = useRequest(() => getRefundDetail(refundId.value), {
  formatResult: unwrapData<RefundApplyVO>,
  manual: true,
  onError: () => undefined,
})

if (refundId.value) {
  void loadDetail()
}

const detail = computed<RefundApplyVO | undefined>(() => data.value)

/** 待审批且当前账号有退款审批权限，才显示两个保存按钮 */
const { has } = usePermission()
const editable = computed(() => detail.value?.status === 1 && has(PERMISSION.REFUND_MANAGE))

function handleBack(): void {
  void router.push('/refund')
}

/** 保存并返回：审批成功 → 回列表；失败/取消 → 留在当前页（审批面板负责提示） */
async function handleSaveAndBack(): Promise<void> {
  await panelRef.value?.handleSubmit(false)
}

/** 保存并继续：审批成功且还有待审批单 → 面板 emit `next`，这里跳转 */
async function handleSaveAndNext(): Promise<void> {
  await panelRef.value?.handleSubmit(true)
}

/** 跳到下一个待审批退款单：id 走 query 字符串 */
function handleNext(id: string | number): void {
  void router.push({ path: '/refund/details', query: { id: String(id) } })
}

function handleFinished(): void {
  approvedDialogVisible.value = true
}

/** 审批成功后的刷新：`@approved` 会带一个事件参数，这里显式忽略，避免把它当成接口入参 */
function handleApproved(): void {
  void loadDetail()
}
</script>

<template>
  <div>
    <!-- id 缺失（或不是字符串）：空状态，不发请求 -->
    <div v-if="!refundId" class="page-card">
      <el-empty description="缺少退款单 id，无法查看详情" />
    </div>

    <template v-else>
      <div class="page-card">
        <!--
          加载中给骨架，而不是"空卡片 + v-loading 遮罩"：
          详情页是"点进来就要看"的场景，遮罩在空白卡片上是纯粹的等待感。
          `columnCount` 与下面 `BaseInfoCard` 里 `el-descriptions` 的 `:column` 对齐，
          这样数据到达时不会从 2 列跳成 3 列。
        -->
        <SkeletonBlock
          v-if="loading && !detail"
          variant="descriptions"
          :rows="4"
          :column-count="3"
        />
        <BaseInfoCard v-else :detail="detail" :loading="loading" />
      </div>

      <div class="page-card">
        <ApprovalPanel
          ref="panelRef"
          :detail="detail"
          @approved="handleApproved"
          @next="handleNext"
          @finished="handleFinished"
        />

        <div class="fx-ct marg-tp-20">
          <el-button @click="handleBack">返回</el-button>
          <el-button v-if="editable" @click="handleSaveAndBack">保存并返回</el-button>
          <el-button v-if="editable" type="primary" @click="handleSaveAndNext">
            保存并继续
          </el-button>
        </div>
      </div>

      <AllApprovedDialog v-model:visible="approvedDialogVisible" />
    </template>
  </div>
</template>
