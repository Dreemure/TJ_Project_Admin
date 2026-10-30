<script setup lang="ts">
/**
 * 订单列表查询卡片（迁移自 `tj-admin/src/pages/order/components/Search.vue`）。
 *
 * 筛选项逐个对齐老项目：子订单ID / 订单状态 / 退款状态 / 支付方式 / 学员手机号 / 下单时间区间。
 * 老项目把 `searchData` 用 props 传进来直接改（隐式双向绑定），这里改成
 * 「`query` 由父页面持有、子组件只做 v-model 透传」的写法，数据流单向，好排查。
 *
 * 两个 id 输入框用 `el-input` 而不是老项目的 `type="number"`：
 * 雪花号超出 JS 安全整数，number 输入框会把它截断成 `1.9e18` 再去查，必然查不到。
 */
import { ElMessageBox } from 'element-plus'

import type { OrderDetailPageQuery } from '@/api/order'

/**
 * 下拉选项：只要 value/label 两个字段，具体字典值由父页面从 `@/api/order` 传入。
 *
 * `value` / `label` 都声明成只读，这样 `@/api/order` 里 `as const` 出来的字典
 * 可以直接当 props 传进来（可变类型接不了只读字面量数组）。
 */
interface SelectOption {
  readonly value: number | string
  readonly label: string
}

defineProps<{
  /** 查询条件（父页面持有，子组件直接改字段） */
  query: OrderDetailPageQuery
  /** 下单时间区间 */
  range: [string, string] | null
  orderStatusOptions: readonly SelectOption[]
  refundStatusOptions: readonly SelectOption[]
  payChannelOptions: readonly SelectOption[]
  loading: boolean
}>()

const emit = defineEmits<{
  (e: 'update:range', value: [string, string] | null): void
  (e: 'search'): void
  (e: 'reset'): void
}>()

/**
 * `el-date-picker` 的 change 事件值类型在 Element Plus 里是宽松的联合类型，
 * 这里收窄成「字符串数组 → 二元组 / null」，避免把 null 之外的怪值写进查询条件。
 */
function handleRangeChange(value: unknown): void {
  if (Array.isArray(value) && value.length === 2 && value[0] && value[1]) {
    emit('update:range', [String(value[0]), String(value[1])])
    return
  }
  emit('update:range', null)
}

/** 重置：清空条件后交给父页面统一刷新（父页面负责把字段置空） */
function handleReset(): void {
  emit('reset')
}

/**
 * 重置前确认。
 *
 * 老项目重置是「立即清空 + 立即刷新」，误触就丢失已填条件；这里沿用老项目
 * 用户管理/题目管理里同一套中文提示口径，只多一步确认。
 */
async function handleResetConfirm(): Promise<void> {
  try {
    await ElMessageBox.confirm('确定要重置查询条件吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    handleReset()
  } catch {
    // 用户点了取消：什么都不做
  }
}
</script>

<template>
  <div class="page-card query-form">
    <el-form :inline="true" :model="query" @submit.prevent>
      <el-form-item label="子订单ID">
        <el-input v-model="query.id" placeholder="请输入" clearable />
      </el-form-item>
      <el-form-item label="订单状态">
        <el-select v-model="query.status" placeholder="请选择" clearable>
          <el-option
            v-for="item in orderStatusOptions"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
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
      <el-form-item label="支付方式">
        <el-select v-model="query.payChannel" placeholder="请选择" clearable>
          <el-option
            v-for="item in payChannelOptions"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="学员手机号">
        <el-input v-model="query.mobile" placeholder="请输入" clearable maxlength="11" />
      </el-form-item>
      <el-form-item label="下单时间">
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
