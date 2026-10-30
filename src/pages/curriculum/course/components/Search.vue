<script setup lang="ts">
/**
 * 课程管理查询区。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/components/Search.vue`：
 * 课程分类（级联，选项来自 `GET /course/v2/categorys/all?admin=1`）、售卖模式（0 免费 / 1 付费）、
 * 课程名称、更新时间区间（daterange），按钮 搜索 / 重置。
 *
 * 与老项目的差异：
 *   1. 分类 / 时间不再用 `reactive([])` 当"伪数组"再 emit 给父组件，而是自己持有 `Id[]` / 字符串区间，
 *      搜索时把快照 emit 上去 —— 老代码里那些 `xxx.value` 的用法本身就是错的（`reactive([])` 没有 `.value`）；
 *   2. 老项目注释掉的「课程状态」下拉框保持注释状态（状态由页签控制，不再重复提供入口）。
 */
import { computed, ref } from 'vue'
import { useRequest } from 'vue-hooks-plus'

import { getSimpleCategoryTree, type SimpleCategoryVO } from '@/api/category'
import { unwrapData, type Id } from '@/api/types'

import { toCascaderOptions, type CategoryCascaderOption, type CourseSearchPayload } from '../types'

const emit = defineEmits<{
  (e: 'search', payload: CourseSearchPayload): void
  (e: 'reset'): void
}>()

/** 售卖模式：0 免费 / 1 付费（对齐老项目 `sellingModelData`） */
const sellingModes: { label: string; value: number }[] = [
  { label: '免费', value: 0 },
  { label: '付费', value: 1 },
]

/** 课程分类树：`admin=1` 才能选到已禁用的分类（禁用分类下可能还挂着历史课程） */
const { data: categoryData } = useRequest(() => getSimpleCategoryTree(true), {
  // 只用 formatResult（该库 formatResult + initialData 的重载不成立，见 course/index.vue 注释）
  formatResult: unwrapData<SimpleCategoryVO[]>,
})

const categoryOptions = computed<CategoryCascaderOption[]>(() =>
  toCascaderOptions(categoryData.value ?? []),
)

const categoryPath = ref<Id[]>([])
const freeMode = ref<number | undefined>(undefined)
const keyword = ref('')
const dateRange = ref<[string, string] | null>(null)

/** 级联回传的是宽类型，收敛成 `Id[]`（只保留 string / number 这两种合法 id） */
function handleCategoryChange(value: unknown): void {
  categoryPath.value = Array.isArray(value)
    ? value.filter((item): item is Id => typeof item === 'string' || typeof item === 'number')
    : []
}

function handleFreeChange(value: unknown): void {
  freeMode.value = typeof value === 'number' ? value : undefined
}

/**
 * 时间区间回传的也是宽类型（Date / Date[] / string[]）。
 * 配了 `value-format` 后一定是字符串数组，这里只做一次收窄。
 */
function handleDateChange(value: unknown): void {
  dateRange.value =
    Array.isArray(value) && typeof value[0] === 'string' && typeof value[1] === 'string'
      ? [value[0], value[1]]
      : null
}

function handleSearch(): void {
  emit('search', {
    categoryPath: categoryPath.value,
    freeMode: freeMode.value,
    keyword: keyword.value.trim() || undefined,
    dateRange: dateRange.value,
  })
}

function handleReset(): void {
  categoryPath.value = []
  freeMode.value = undefined
  keyword.value = ''
  dateRange.value = null
  emit('reset')
}
</script>

<template>
  <div class="page-card query-form">
    <el-form :inline="true" @submit.prevent>
      <el-form-item label="课程分类">
        <el-cascader
          :model-value="categoryPath"
          :options="categoryOptions"
          placeholder="请选择"
          clearable
          filterable
          @update:model-value="handleCategoryChange"
        />
      </el-form-item>

      <el-form-item label="售卖模式">
        <el-select
          :model-value="freeMode"
          placeholder="请选择"
          clearable
          @update:model-value="handleFreeChange"
        >
          <el-option
            v-for="item in sellingModes"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>

      <el-form-item label="课程名称">
        <el-input v-model="keyword" placeholder="请输入" clearable />
      </el-form-item>

      <el-form-item label="更新时间">
        <el-date-picker
          :model-value="dateRange"
          type="daterange"
          format="YYYY-MM-DD HH:mm:ss"
          value-format="YYYY-MM-DD HH:mm:ss"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          clearable
          @update:model-value="handleDateChange"
        />
      </el-form-item>

      <el-form-item>
        <el-button type="primary" @click="handleSearch">搜索</el-button>
        <el-button @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>
  </div>
</template>
