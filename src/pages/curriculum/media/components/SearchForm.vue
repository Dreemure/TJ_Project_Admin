<script setup lang="ts">
/**
 * 媒资查询表单（迁移自 `tj-admin/src/pages/curriculum/media/components/Search.vue`）。
 *
 * 老项目这里只有一个筛选条件「视频名称」：筛选字段与后端 `MediaQuery` 完全一致（只有 `name`），
 * 因此不做课程/上传人等条件 —— 后端没有对应字段，传了也会被 Spring 静默忽略。
 * 老项目这个表单没有「重置」按钮，这里按本项目列表页骨架（`docs/migration-conventions.md` §5）补一个。
 * 老项目还挂了一个 `prefix-icon` 并用 CSS 把它藏起来（等于没有），本项目不引图标包，直接不写。
 */
defineProps<{
  /** 视频名称（`v-model:name`） */
  name?: string
  /** 搜索按钮的 loading，跟列表请求共用 */
  loading?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:name', value: string): void
  (e: 'search'): void
  (e: 'reset'): void
}>()
</script>

<template>
  <div class="page-card query-form">
    <el-form :inline="true" :model="{ name }">
      <el-form-item label="视频名称">
        <el-input
          :model-value="name"
          placeholder="请输入"
          clearable
          @update:model-value="emit('update:name', $event)"
          @keyup.enter="emit('search')"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="loading" @click="emit('search')">搜索</el-button>
        <el-button @click="emit('reset')">重置</el-button>
      </el-form-item>
    </el-form>
  </div>
</template>
