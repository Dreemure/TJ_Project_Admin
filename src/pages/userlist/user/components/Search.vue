<script setup lang="ts">
/**
 * 后台用户列表查询区（迁移自 `user/components/Search.vue`）。
 *
 * 筛选项与文案与老项目一致：后台用户状态 / 后台用户名称 / 后台用户手机号。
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
    <el-form-item label="后台用户状态" prop="status">
      <el-select v-model="model.status" clearable placeholder="请选择">
        <el-option
          v-for="item in STATUS_OPTIONS"
          :key="item.value"
          :label="item.label"
          :value="item.value"
        />
      </el-select>
    </el-form-item>

    <el-form-item label="后台用户名称" prop="name">
      <el-input v-model="model.name" placeholder="请输入" clearable />
    </el-form-item>

    <el-form-item label="后台用户手机号" prop="phone">
      <el-input v-model="model.phone" placeholder="请输入" clearable />
    </el-form-item>

    <el-form-item>
      <el-button type="primary" :loading="loading" @click="emit('search')">搜索</el-button>
      <el-button @click="emit('reset')">重置</el-button>
    </el-form-item>
  </el-form>
</template>
