<script setup lang="ts">
/**
 * 课程分类查询区。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/type/components/Search.vue`：
 * 分类状态（1 正常 / 0 禁用）+ 分类名称 + 搜索 / 重置。
 *
 * 这里不再像老项目那样把父组件的 `searchData` 当 prop 双向修改，
 * 而是自己持有表单状态、搜索时把快照 emit 上去（避免父组件数据被隐式改写）。
 */
import { reactive } from 'vue'

import type { CategoryListDTO } from '@/api/category'

const emit = defineEmits<{
  (e: 'search', params: CategoryListDTO): void
  (e: 'reset'): void
}>()

/** 分类状态字典（对齐老项目 `statusData` 的顺序：正常在前、禁用在后） */
const statusOptions: { label: string; value: number }[] = [
  { label: '正常', value: 1 },
  { label: '禁用', value: 0 },
]

const query = reactive<{ status?: number; name?: string }>({
  status: undefined,
  name: undefined,
})

function handleSearch(): void {
  emit('search', {
    // el-select 清空后可能给到空串，统一收敛成 undefined，避免后端按空串做模糊匹配
    status: typeof query.status === 'number' ? query.status : undefined,
    name: query.name?.trim() || undefined,
  })
}

function handleReset(): void {
  query.status = undefined
  query.name = undefined
  emit('reset')
}
</script>

<template>
  <div class="page-card query-form">
    <el-form :inline="true" :model="query" @submit.prevent>
      <el-form-item label="分类状态">
        <el-select v-model="query.status" placeholder="请选择" clearable>
          <el-option
            v-for="item in statusOptions"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>

      <el-form-item label="分类名称">
        <el-input v-model="query.name" placeholder="请输入" clearable />
      </el-form-item>

      <el-form-item>
        <el-button type="primary" @click="handleSearch">搜索</el-button>
        <el-button @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>
  </div>
</template>
