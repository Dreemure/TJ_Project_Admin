<script setup lang="ts">
/**
 * 退款管理列表（迁移自 `tj-admin/src/pages/refund/index.vue`，老路由 `/order/refund`）。
 *
 * 数据源：`GET /trade/v2/refund-apply/page` → `PageDTO<RefundApplyPageVO>`。
 *
 * 筛选项逐个对齐老项目：退款ID / 退款状态 / 子订单号 / 总订单号 / 学员手机号 / 退款申请时间区间。
 * 老项目 `api/refund.js` 打的是 `/ts/refund-apply/page`（旧前缀已废弃），这里换成真实路径。
 *
 * 后端缺口：`docs/api-controllers.md` §6.10 —— 审批只有 `PUT /v2/refund-apply/approval`，
 * 没有「强制退款 / 重试退款 / 重新查询渠道」，所以本页除了「处理 / 查看」不放任何退款动作按钮。
 */
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useRequest } from 'vue-hooks-plus'

import {
  getRefundPage,
  refundStatusData,
  type RefundApplyPageQuery,
  type RefundApplyPageVO,
} from '@/api/refund'
import { unwrapData, type PageDTO } from '@/api/types'
import type { SkeletonColumn } from '@/components/skeleton'

import SearchForm from './components/SearchForm.vue'
import TableList from './components/TableList.vue'

definePage({
  meta: {
    title: '退款管理',
  },
})

/**
 * 表格列宽（首屏骨架与真实表格共用，见 `order/index.vue` 里同一段注释的详细说明）。
 * 顺序与 `TableList.vue` 一一对应：序号 / 退款ID / 子订单ID / 总订单ID / 退款金额 /
 * 申请人 / 申请人手机号 / 状态 / 申请时间 / 处理人 / 处理时间 / 退款时间 / 操作。
 */
const COLUMNS: SkeletonColumn[] = [
  { width: 80 },
  { minWidth: 210 },
  { minWidth: 210 },
  { minWidth: 210 },
  { width: 120 },
  { width: 130 },
  { minWidth: 140 },
  { minWidth: 120 },
  { minWidth: 170 },
  { width: 130 },
  { minWidth: 170 },
  { minWidth: 170 },
  { width: 90 },
]

const router = useRouter()

/** 查询条件：字段名与后端 `RefundApplyPageQuery` 一致，直接透传 */
const query = reactive<RefundApplyPageQuery>({
  pageNo: 1,
  pageSize: 10,
})

/** 「退款申请时间」区间（老项目默认空，默认值没有意义，这里也不预填） */
const applyTimeRange = ref<[string, string] | null>(null)

/** 时间区间 → 接口参数：起止都选了才下发 */
function buildTimeParams(): Pick<RefundApplyPageQuery, 'applyStartTime' | 'applyEndTime'> {
  const range = applyTimeRange.value
  if (!range || !range[0] || !range[1]) return {}
  return { applyStartTime: range[0], applyEndTime: range[1] }
}

const {
  data,
  loading,
  run: loadRefunds,
} = useRequest(() => getRefundPage({ ...query, ...buildTimeParams() }), {
  formatResult: unwrapData<PageDTO<RefundApplyPageVO>>,
  refreshDeps: [
    () => query.pageNo,
    () => query.pageSize,
    () => query.id,
    () => query.refundStatus,
    () => query.orderDetailId,
    () => query.orderId,
    () => query.mobile,
    () => applyTimeRange.value?.[0],
    () => applyTimeRange.value?.[1],
  ],
  // 拦截器已统一提示错误；失败时列表回空数组，页面走 #empty 空状态
  onError: () => undefined,
})

const rows = computed(() => data.value?.list ?? [])
const total = computed(() => Number(data.value?.total ?? 0))

function handleSearch(): void {
  query.pageNo = 1
  void loadRefunds()
}

function handleReset(): void {
  query.id = undefined
  query.refundStatus = undefined
  query.orderDetailId = undefined
  query.orderId = undefined
  query.mobile = undefined
  query.pageNo = 1
  void loadRefunds()
}

function handlePageChange(pageNo: number): void {
  query.pageNo = pageNo
}

function handleSizeChange(pageSize: number): void {
  query.pageSize = pageSize
  query.pageNo = 1
}

/** 处理 / 查看：都进同一个详情页，id 走 query 字符串（雪花号不做 Number 转换） */
function handleDetail(id: string | number): void {
  void router.push({ path: '/refund/details', query: { id: String(id) } })
}
</script>

<template>
  <div>
    <SearchForm
      :query="query"
      v-model:range="applyTimeRange"
      :refund-status-options="refundStatusData"
      :loading="loading"
      @search="handleSearch"
      @reset="handleReset"
    />

    <div class="page-card">
      <div class="fx-sb marg-bt-15">
        <span class="ft-16 ft-wt-600">退款管理</span>
      </div>

      <TableList
        :rows="rows"
        :total="total"
        :columns="COLUMNS"
        :page-no="query.pageNo ?? 1"
        :page-size="query.pageSize ?? 10"
        :loading="loading"
        @detail="handleDetail"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      />
    </div>
  </div>
</template>
