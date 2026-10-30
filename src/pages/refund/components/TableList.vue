<script setup lang="ts">
/**
 * 退款列表表格（迁移自 `tj-admin/src/pages/refund/components/TableList.vue`）。
 *
 * 列与老项目一致：序号 / 退款ID / 子订单ID / 总订单ID / 退款金额 / 申请人 / 申请人手机号 /
 * 状态 / 申请时间 / 处理人 / 处理时间 / 退款时间 / 操作。
 *
 * 三处细节口径：
 *   1. 退款金额后端单位是**分**，老项目写 `(refundAmount / 100).toFixed(2)`，这里用
 *      `decimalsReplenish`（同口径，且 null 安全）；
 *   2. 时间列老项目用 `moment('YYYY.MM.DD HH:mm:ss')`，本项目 `formatTimeOrdinary` 就是同一格式；
 *   3. 操作列文案：`status === 1` 显示「处理」，其余显示「查看」（老项目 token 行为）。
 */
import { decimalsReplenish } from '@/utils/format'
import { formatTimeOrdinary } from '@/utils/datetime'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import type { SkeletonColumn } from '@/components/skeleton'
import { refundStatusLabelMap, type RefundApplyPageVO } from '@/api/refund'

defineProps<{
  rows: RefundApplyPageVO[]
  total: number
  pageNo: number
  pageSize: number
  loading: boolean
  /** 首屏骨架列宽（与下面的 `el-table-column` 一一对应，由页面提供） */
  columns: SkeletonColumn[]
}>()

const emit = defineEmits<{
  (e: 'detail', id: string | number): void
  (e: 'page-change', pageNo: number): void
  (e: 'size-change', pageSize: number): void
}>()

/** 时间列：空值显示 `--`（老项目对处理时间/退款时间都是这个兜底） */
function timeText(value: unknown): string {
  return formatTimeOrdinary(value) ?? '--'
}

/** 状态标签样式：待审批/退款失败醒目，同意/成功为正向色，取消/拒绝为中性色 */
function statusType(status: number | undefined): 'danger' | 'info' | 'success' | 'warning' {
  if (status === 1) return 'warning'
  if (status === 6) return 'danger'
  if (status === 3 || status === 5) return 'success'
  return 'info'
}
</script>

<template>
  <div>
    <!-- 首屏骨架：仅当"加载中且尚无数据"。翻页时表格保留上一页数据 + v-loading 遮罩，不替换 -->
    <SkeletonBlock
      v-if="loading && rows.length === 0"
      variant="table"
      :columns="columns"
      :rows="pageSize"
    />

    <el-table v-else v-loading="loading" :data="rows" border stripe>
      <el-table-column type="index" label="序号" align="center" width="80" />
      <el-table-column label="退款ID" prop="id" min-width="210" />
      <el-table-column label="子订单ID" prop="orderDetailId" min-width="210" />
      <el-table-column label="总订单ID" prop="orderId" min-width="210" />
      <el-table-column label="退款金额" width="120">
        <template #default="{ row }">
          {{ row.refundAmount == null ? '--' : decimalsReplenish(row.refundAmount) }}
        </template>
      </el-table-column>
      <el-table-column label="申请人" prop="proposerName" width="130" />
      <el-table-column label="申请人手机号" prop="proposerMobile" min-width="140" />
      <el-table-column label="状态" min-width="120">
        <template #default="{ row }">
          <el-tag v-if="row.status" :type="statusType(row.status)" disable-transitions>
            {{ refundStatusLabelMap[row.status] ?? '--' }}
          </el-tag>
          <span v-else>--</span>
        </template>
      </el-table-column>
      <el-table-column label="申请时间" min-width="170">
        <template #default="{ row }">{{ timeText(row.createTime) }}</template>
      </el-table-column>
      <el-table-column label="处理人" width="130">
        <template #default="{ row }">{{ row.approverName || '--' }}</template>
      </el-table-column>
      <el-table-column label="处理时间" min-width="170">
        <template #default="{ row }">{{ timeText(row.approveTime) }}</template>
      </el-table-column>
      <el-table-column label="退款时间" min-width="170">
        <template #default="{ row }">{{ timeText(row.refundSuccessTime) }}</template>
      </el-table-column>
      <el-table-column label="操作" fixed="right" align="center" width="90">
        <template #default="{ row }">
          <el-button link type="primary" @click="emit('detail', row.id)">
            {{ row.status === 1 ? '处理' : '查看' }}
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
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
  </div>
</template>
