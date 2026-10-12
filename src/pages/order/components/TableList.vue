<script setup lang="ts">
/**
 * 订单列表表格（迁移自 `tj-admin/src/pages/order/components/TableList.vue`）。
 *
 * 列与列宽逐个对齐老项目：序号 / 子订单ID / 总订单ID / 学员昵称 / 学员手机号 /
 * 实付金额 / 订单金额 / 订单状态 / 退款状态 / 支付方式 / 下单时间 / 操作(查看)。
 *
 * 「订单金额」列老项目渲染 `price`（而 `order/index.vue` 的格式化代码写的是 `orderAmount`）——
 * 后端 `OrderDetailPageVO` 上只有 `price`，所以按 `price` 展示（字段冲突见 inventory §6.12）。
 *
 * 状态文字沿用老项目的图标色语义，但老项目那批 `iconTip forbidIcon` 之类的图标类
 * 依赖已丢失的精灵图，这里换成 `el-tag` 的 type，语义保持一致：
 * 未支付/退款失败 = danger，已完成/已关闭/取消/拒绝 = info，其余 = success。
 */
import { decimalsReplenish, formatTimeOrdinary } from '@/utils/format'

import { orderStatusLabelMap, refundStatusLabelMap, type OrderDetailPageVO } from '@/api/order'

defineProps<{
  rows: OrderDetailPageVO[]
  total: number
  pageNo: number
  pageSize: number
  loading: boolean
}>()

const emit = defineEmits<{
  (e: 'detail', id: string | number): void
  (e: 'page-change', pageNo: number): void
  (e: 'size-change', pageSize: number): void
}>()

/** 金额展示：0 分显示「免费」（老项目 `realPayAmount === '0' ? '免费' : '￥' + amount`） */
function amountText(fen: number | undefined): string {
  if (fen == null) return '--'
  return fen === 0 ? '免费' : `￥${decimalsReplenish(fen)}`
}

/**
 * 订单状态标签样式。
 *
 * ⚠️ 老项目 `orderStatusData` 里 `6 已退款` 是被注释掉的，但表格确实渲染了这个状态，
 * 所以这里的状态映射比字典多一个 6；`undefined`（后端没给）显示 `--` 而不是空白。
 */
function orderStatusType(status: number | undefined): 'danger' | 'info' | 'success' | 'primary' {
  if (status === 1) return 'danger'
  if (status === 2 || status === 5) return 'success'
  if (status === 6) return 'primary'
  return 'info'
}

/** 退款状态标签样式：与订单状态同一套语义（待审批/退款失败醒目，取消/拒绝灰） */
function refundStatusType(status: number): 'danger' | 'info' | 'success' | 'primary' {
  if (status === 1 || status === 6) return 'danger'
  if (status === 3 || status === 5) return 'success'
  return 'info'
}
</script>

<template>
  <el-table v-loading="loading" :data="rows" border stripe>
    <el-table-column type="index" label="序号" align="center" width="80" />
    <el-table-column label="子订单ID" prop="id" min-width="210" />
    <el-table-column label="总订单ID" prop="orderId" min-width="210" />
    <el-table-column label="学员昵称" prop="name" width="150" />
    <el-table-column label="学员手机号" prop="mobile" min-width="140" />
    <el-table-column label="实付金额" min-width="120">
      <template #default="{ row }">{{ amountText(row.realPayAmount) }}</template>
    </el-table-column>
    <el-table-column label="订单金额" min-width="120">
      <template #default="{ row }">{{ amountText(row.price) }}</template>
    </el-table-column>
    <el-table-column label="订单状态" min-width="110">
      <template #default="{ row }">
        <el-tag v-if="row.status" :type="orderStatusType(row.status)" disable-transitions>
          {{ orderStatusLabelMap[row.status] ?? '--' }}
        </el-tag>
        <span v-else>--</span>
      </template>
    </el-table-column>
    <el-table-column label="退款状态" min-width="120">
      <template #default="{ row }">
        <el-tag
          v-if="row.refundStatus"
          :type="refundStatusType(row.refundStatus)"
          disable-transitions
        >
          {{ refundStatusLabelMap[row.refundStatus] ?? '--' }}
        </el-tag>
        <span v-else>--</span>
      </template>
    </el-table-column>
    <el-table-column label="支付方式" min-width="110">
      <template #default="{ row }">{{ row.payChannel || '--' }}</template>
    </el-table-column>
    <el-table-column label="下单时间" min-width="170">
      <template #default="{ row }">{{ formatTimeOrdinary(row.createTime) ?? '--' }}</template>
    </el-table-column>
    <el-table-column label="操作" fixed="right" align="center" width="90">
      <template #default="{ row }">
        <el-button link type="primary" @click="emit('detail', row.id)">查看</el-button>
      </template>
    </el-table-column>
    <template #empty>
      <!-- 后端不可用时列表回 []，这里给明确空状态，避免"看起来像还在加载" -->
      <el-empty description="暂无数据" />
    </template>
  </el-table>

  <el-pagination
    v-if="total > 0"
    class="marg-tp-15 fx-ct"
    layout="total, sizes, prev, pager, next, jumper"
    :total="total"
    :current-page="pageNo"
    :page-size="pageSize"
    :page-sizes="[10, 20, 30, 40]"
    @current-change="emit('page-change', $event)"
    @size-change="emit('size-change', $event)"
  />
</template>
