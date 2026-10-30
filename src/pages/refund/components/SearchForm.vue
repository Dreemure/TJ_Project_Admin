<script setup lang="ts">
/**
 * 退款列表查询卡片（迁移自 `tj-admin/src/pages/refund/components/Search.vue`）。
 *
 * 筛选项与老项目一致：退款ID / 退款状态 / 子订单号 / 总订单号 / 学员手机号 / 退款申请时间区间。
 *
 * 三个 id 输入框不用 `type="number"`（老项目用了）：雪花号超出 JS 安全整数，
 * number 输入框会把它变成 `1.9e18` 这种近似值，查询必然落空。
 */
import { ElMessageBox } from 'element-plus'

import type { RefundApplyPageQuery } from '@/api/refund'

/** 下拉选项：只读字段，方便直接接收字典文件里 `as const` 出来的数组 */
interface SelectOption {
  readonly value: number | string
  readonly label: string
}

defineProps<{
  /** 查询条件（父页面持有） */
  query: RefundApplyPageQuery
  /** 退款申请时间区间 */
  range: [string, string] | null
  refundStatusOptions: readonly SelectOption[]
  loading: boolean
}>()

const emit = defineEmits<{
  (e: 'update:range', value: [string, string] | null): void
  (e: 'search'): void
  (e: 'reset'): void
}>()

/** `el-date-picker` 的 change 值收窄成「二元组 / null」，避免怪值进查询条件 */
function handleRangeChange(value: unknown): void {
  if (Array.isArray(value) && value.length === 2 && value[0] && value[1]) {
    emit('update:range', [String(value[0]), String(value[1])])
    return
  }
  emit('update:range', null)
}

/** 重置前确认（老项目是直接清空，误触会丢掉已填条件） */
async function handleResetConfirm(): Promise<void> {
  try {
    await ElMessageBox.confirm('确定要重置查询条件吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    emit('reset')
  } catch {
    // 用户点了取消：什么都不做
  }
}
</script>

<template>
  <div class="page-card query-form">
    <el-form :inline="true" :model="query" @submit.prevent>
      <el-form-item label="退款ID">
        <el-input v-model="query.id" placeholder="请输入" clearable />
      </el-form-item>
      <el-form-item label="退款状态">
        <el-select v-model="query.refundStatus" placeholder="请选择" clearable>
          <el-option
            v-for="item in refundStatusOptions"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="子订单号">
        <el-input v-model="query.orderDetailId" placeholder="请输入" clearable />
      </el-form-item>
      <el-form-item label="总订单号">
        <el-input v-model="query.orderId" placeholder="请输入" clearable />
      </el-form-item>
      <el-form-item label="学员手机号">
        <el-input v-model="query.mobile" placeholder="请输入" clearable maxlength="11" />
      </el-form-item>
      <el-form-item label="退款申请时间">
        <el-date-picker
          :model-value="range"
          type="datetimerange"
          format="YYYY-MM-DD HH:mm:ss"
          value-format="YYYY-MM-DD HH:mm:ss"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          clearable
          @change="handleRangeChange"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="loading" @click="emit('search')">搜索</el-button>
        <el-button @click="handleResetConfirm">重置</el-button>
      </el-form-item>
    </el-form>
  </div>
</template>
