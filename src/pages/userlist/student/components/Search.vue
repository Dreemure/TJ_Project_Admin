<script setup lang="ts">
/**
 * 学员列表查询区（迁移自 `student/components/Search.vue`）。
 *
 * 筛选项与文案与老项目一致：学员状态 / 学员昵称 / 学员手机号。
 * 条件对象由父级持有（`v-model`），这里只负责收集与触发查询 —— 老项目是子组件直接改父级传进来的对象，
 * 用 `defineModel` 语义更清楚。
 */
import type { UserPageQuery } from '@/api/user'

import { STATUS_OPTIONS } from '../../components/constants'

const model = defineModel<UserPageQuery>({ required: true })

defineProps<{
  /** 查询中：搜索按钮转圈，避免连点 */
  loading?: boolean
}>()

const emit = defineEmits<{
  (e: 'search'): void
  (e: 'reset'): void
}>()
</script>

<template>
  <el-form :inline="true" :model="model">
    <el-form-item label="学员状态" prop="status">
      <el-select v-model="model.status" clearable placeholder="请选择">
        <el-option
          v-for="item in STATUS_OPTIONS"
          :key="item.value"
          :label="item.label"
          :value="item.value"
        />
      </el-select>
    </el-form-item>

    <el-form-item label="学员昵称" prop="name">
      <el-input v-model="model.name" placeholder="请输入" clearable />
    </el-form-item>

    <el-form-item label="学员手机号" prop="phone">
      <el-input v-model="model.phone" placeholder="请输入" clearable />
    </el-form-item>

    <el-form-item>
      <el-button type="primary" :loading="loading" @click="emit('search')">搜索</el-button>
      <el-button @click="emit('reset')">重置</el-button>
    </el-form-item>
  </el-form>
</template>
