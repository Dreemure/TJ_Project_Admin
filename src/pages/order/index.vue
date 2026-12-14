<script setup lang="ts">
/**
 * 订单管理列表（迁移自 `tj-admin/src/pages/order/index.vue`）。
 *
 * 数据源：`GET /trade/v2/order-details/page`（子订单分页，见 `@/api/order` 顶部说明）。
 *
 * 与老项目的差异（都是有意的）：
 *   1. 顶部 5 张金额统计卡已改为接入真实聚合接口 `GET /trade/v2/order-details/stats`（单位分转元展示），
 *      不再使用老项目写死的假数字；
 *   2. 老项目把 `orderAmount` 除以 100 后格式化，但后端 `OrderDetailPageVO` 上没有这个字段，
 *      列表金额列改用后端真实字段 `price`（§6.12 记录的字段冲突，以后端为准）；
 *   3. 分页参数统一 `pageNo` / `pageSize`；筛选项 `id` / 订单号一律按字符串传，不做 `Number()`。
 */
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useRequest } from 'vue-hooks-plus'

import {
  getOrderDetailPage,
  getOrderPayChannels,
  getOrderStats,
  orderStatusData,
  payChannelCodeData,
  refundStatusData,
  type OrderDetailPageQuery,
  type OrderDetailPageVO,
  type OrderDetailStatsVO,
} from '@/api/order'
import { unwrapData, type PageDTO } from '@/api/types'
import type { SkeletonColumn } from '@/components/skeleton'
import { formatYear } from '@/utils/datetime'

import SearchForm from './components/SearchForm.vue'
import TableList from './components/TableList.vue'

definePage({
  meta: {
    title: '订单管理',
  },
})

/**
 * 表格列宽（**唯一事实来源**）。
 *
 * 为什么要在这里再列一遍列宽：首屏骨架必须和真实表格**列对齐**，否则数据到了会整块横移。
 * `el-table-column` 是声明式模板（含大量 `#default` 插槽），把它改成数据驱动是高风险重构；
 * 所以退一步 —— 把"有多少列、每列多宽"抽成这个数组，同时喂给
 * `TableList.vue` 的 `el-table-column` 和 `SkeletonBlock` 的 `columns`。
 * 加列 / 改列宽时**两边一起改**（顺序、宽度都要一致），这是这个方案唯一的成本。
 *
 * 顺序与 `TableList.vue` 一一对应：
 * 序号 / 子订单ID / 总订单ID / 学员昵称 / 学员手机号 / 实付金额 / 订单金额 /
 * 订单状态 / 退款状态 / 支付方式 / 下单时间 / 操作。
 */
const COLUMNS: SkeletonColumn[] = [
  { width: 80 },
  { minWidth: 210 },
  { minWidth: 210 },
  { width: 150 },
  { minWidth: 140 },
  { minWidth: 120 },
  { minWidth: 120 },
  { minWidth: 110 },
  { minWidth: 120 },
  { minWidth: 110 },
  { minWidth: 170 },
  { width: 90 },
]

const router = useRouter()

/** 查询条件：字段名与后端 `OrderDetailPageQuery` 完全一致，直接透传给接口 */
const query = reactive<OrderDetailPageQuery>({
  pageNo: 1,
  pageSize: 10,
})

/** 「下单时间」区间。老项目默认填今天，这里保留（清空后不下发这两个参数） */
const today = formatYear()
const orderTimeRange = ref<[string, string] | null>([`${today} 00:00:00`, `${today} 23:59:59`])

/**
 * 支付方式下拉。
 *
 * 老项目只有 `weixinPay` / `aliPay` 两个写死的选项，而真实渠道编码由后端决定
 * （`GET /trade/v2/pay/channels`）。所以这里「以接口为准、老选项兜底」：
 * 接口通了用接口的 `channelCode`，接口挂了（本地后端常态）也能筛。
 */
const { data: payChannelResult } = useRequest(() => getOrderPayChannels(), {
  formatResult: unwrapData<{ channelCode?: string; name?: string }[]>,
})

const payChannelOptions = computed(() => {
  const live = (payChannelResult.value ?? [])
    .filter((item) => !!item.channelCode)
    .map((item) => ({
      value: item.channelCode as string,
      label: item.name ?? item.channelCode ?? '',
    }))
  return live.length > 0 ? live : payChannelCodeData.map((item) => ({ ...item }))
})

/** 顶部金额汇总统计卡片（`GET /trade/v2/order-details/stats`，单位：分） */
const { data: statsData, loading: statsLoading } = useRequest(() => getOrderStats(), {
  formatResult: unwrapData<OrderDetailStatsVO>,
  onError: () => undefined,
})

function formatYuan(cents?: number): string {
  const yuan = Number(cents ?? 0) / 100
  return `¥${yuan.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

const statsCards = computed(() => [
  {
    label: '累计订单金额',
    value: formatYuan(statsData.value?.totalAmount),
    sub: `共 ${Number(statsData.value?.totalCount ?? 0)} 笔子订单`,
  },
  { label: '待支付金额', value: formatYuan(statsData.value?.unpaidAmount), sub: '状态：待支付' },
  { label: '已关闭金额', value: formatYuan(statsData.value?.closedAmount), sub: '状态：已关闭' },
  { label: '已退款金额', value: formatYuan(statsData.value?.refundedAmount), sub: '退款成功' },
  { label: '实收金额', value: formatYuan(statsData.value?.paidAmount), sub: '已支付/完成/报名' },
])

/** 列表：`refreshDeps` 覆盖了筛选条件与分页，任何一项变化都会重新取数 */
const {
  data,
  loading,
  run: loadOrders,
} = useRequest(() => getOrderDetailPage({ ...query, ...buildTimeParams() }), {
  formatResult: unwrapData<PageDTO<OrderDetailPageVO>>,
  refreshDeps: [
    () => query.pageNo,
    () => query.pageSize,
    () => query.id,
    () => query.status,
    () => query.refundStatus,
    () => query.payChannel,
    () => query.mobile,
    () => orderTimeRange.value?.[0],
    () => orderTimeRange.value?.[1],
  ],
  // 拦截器已统一提示错误；这里只需要保证失败时列表是空数组而不是 undefined，页面才不会白屏
  onError: () => undefined,
})

/** 时间区间 → 接口参数：只有起止都选了才下发，避免后端拿半个区间去查 */
function buildTimeParams(): Pick<OrderDetailPageQuery, 'orderStartTime' | 'orderEndTime'> {
  const range = orderTimeRange.value
  if (!range || !range[0] || !range[1]) return {}
  return { orderStartTime: range[0], orderEndTime: range[1] }
}

const rows = computed(() => data.value?.list ?? [])
const total = computed(() => Number(data.value?.total ?? 0))

/** 搜索：只重置页码，取数由 `refreshDeps` 触发 */
function handleSearch(): void {
  query.pageNo = 1
  void loadOrders()
}

/** 重置：清空表单条件并回到第一页（老项目重置后也立刻刷新列表） */
function handleReset(): void {
  query.id = undefined
  query.status = undefined
  query.refundStatus = undefined
  query.payChannel = undefined
  query.mobile = undefined
  query.pageNo = 1
  void loadOrders()
}

function handlePageChange(pageNo: number): void {
  query.pageNo = pageNo
}

function handleSizeChange(pageSize: number): void {
  query.pageSize = pageSize
  query.pageNo = 1
}

/** 查看详情：id 走 query 字符串（雪花号不能用路径参数 / Number()） */
function handleDetail(id: string | number): void {
  void router.push({ path: '/order/details', query: { id: String(id) } })
}
</script>

<template>
  <div>
    <div v-loading="statsLoading" class="stats-grid marg-bt-15">
      <div v-for="card in statsCards" :key="card.label" class="page-card stats-card">
        <div class="stats-label">{{ card.label }}</div>
        <div class="stats-value">{{ card.value }}</div>
        <div class="stats-sub">{{ card.sub }}</div>
      </div>
    </div>

    <SearchForm
      :query="query"
      v-model:range="orderTimeRange"
      :order-status-options="orderStatusData"
      :refund-status-options="refundStatusData"
      :pay-channel-options="payChannelOptions"
      :loading="loading"
      @search="handleSearch"
      @reset="handleReset"
    />

    <div class="page-card">
      <div class="fx-sb marg-bt-15">
        <span class="ft-16 ft-wt-600">订单管理</span>
      </div>

      <!--
        首屏骨架由 `TableList` 自己渲染（它才知道表格有多少列、每页多少行）。
        这里只把列宽描述传下去 —— 表格与骨架共用同一份，改列宽时不会各改各的。
      -->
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

<style lang="scss" scoped>
.stats-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.stats-card {
  margin-bottom: 0;
  padding: 16px 20px;
}

.stats-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  margin-bottom: 8px;
}

.stats-value {
  font-size: 22px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  line-height: 1.25;
}

.stats-sub {
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

@media (max-width: 960px) {
  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
