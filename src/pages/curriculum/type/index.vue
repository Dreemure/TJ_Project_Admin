<script setup lang="ts">
/**
 * 课程分类管理。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/type/index.vue`：
 * 树形表格 + 新增/编辑弹窗 + 禁用启用 + 删除，搜索项为「分类状态 / 分类名称」。
 *
 * 与老项目刻意的差异（都写清原因）：
 *   1. 老项目给 `GET /categorys/list` 传 `pageNo/pageSize`，但该接口返回的是树、没有分页，
 *      后端直接忽略这两个参数 —— 这里不再传，避免让人误以为有分页；
 *   2. 老项目靠子组件 `defineExpose` 出来的 `isExpandAll` 反过来改子组件状态，
 *      这里改成父组件受控的 `expandAll` prop（搜索展开、重置收起，行为一致）。
 */
import { computed, ref } from 'vue'
import { useBoolean, useRequest } from 'vue-hooks-plus'

import { getCategoryTree, type CategoryListDTO, type CategoryVO } from '@/api/category'
import { unwrapData } from '@/api/types'
import { PERMISSION } from '@/config/permission-codes'
import { usePermission } from '@/stores/permission'

import CategoryForm from './components/CategoryForm.vue'
import Search from './components/Search.vue'
import TableList from './components/TableList.vue'

definePage({ meta: { title: '课程分类' } })

/** 按钮级权限：分类增删改要求 course:manage（待后端补 @RequirePrivilege） */
const { has } = usePermission()

/** 查询条件（由 Search 子组件透传上来，接口失败时也保持上一次条件不变） */
const query = ref<CategoryListDTO>({})
/**
 * 树的展开状态：搜索后展开、重置后收起（对齐老项目）。
 *
 * 用 `useBoolean` 而不是 `ref(false)`：这个布尔量没有"绑 v-model"的需求（只读给 `TableList`
 * 当 prop），写入点又只有两个语义明确的动作，`setTrue` / `setFalse` 比裸赋值更难写反；
 * 返回的 ref 是只读的，顺手挡掉"某处直接赋值把状态改花"这种改错法。
 * ⚠️ 反过来，凡是需要 `v-model` 的布尔量（弹窗显隐）**不要**用它：只读 ref 绑不上 `v-model`，
 * 得自己拼 `:model-value` + `@update:model-value`，反而更长。
 */
const [expandAll, { setTrue: expandTree, setFalse: collapseTree }] = useBoolean(false)

const { data, loading, run } = useRequest(() => getCategoryTree(query.value), {
  // 显式泛型：TNB/tsgo 下省掉泛型会把 data 推成 {}（见 conventions §4）。
  // 注意：vue-hooks-plus 2.4.3 里 `formatResult + initialData` 的组合重载会把 initialData 推成
  // service 的**原始返回**（ApiResponse<...>），两者同时写编译不过；所以这里只用 formatResult，
  // 空值兜底交给下面的 computed。
  formatResult: unwrapData<CategoryVO[]>,
})

/** 表格数据：接口失败时回落到空数组，页面不白屏 */
const rows = computed<CategoryVO[]>(() => data.value ?? [])

// ========== 新增 / 编辑弹窗 ==========

const formVisible = ref(false)
const formMode = ref<'add' | 'edit'>('add')
/** 新增时的父分类：`null` 表示新增一级分类 */
const formParent = ref<CategoryVO | null>(null)
/** 编辑时的目标分类 */
const formRow = ref<CategoryVO | null>(null)

function handleAdd(parent: CategoryVO | null): void {
  formMode.value = 'add'
  formParent.value = parent
  formRow.value = null
  formVisible.value = true
}

function handleEdit(row: CategoryVO): void {
  formMode.value = 'edit'
  formParent.value = null
  formRow.value = row
  formVisible.value = true
}

function handleSearch(params: CategoryListDTO): void {
  query.value = params
  expandTree()
  run()
}

function handleReset(): void {
  query.value = {}
  collapseTree()
  run()
}
</script>

<template>
  <div>
    <Search @search="handleSearch" @reset="handleReset" />

    <div class="page-card">
      <div class="fx-sb marg-bt-15">
        <span class="ft-16 ft-wt-600">课程分类</span>
        <el-button v-if="has(PERMISSION.COURSE_MANAGE)" type="primary" @click="handleAdd(null)">
          新增一级分类
        </el-button>
      </div>

      <TableList
        :rows="rows"
        :loading="loading"
        :expand-all="expandAll"
        @add="handleAdd"
        @edit="handleEdit"
        @refresh="run"
      />
    </div>

    <CategoryForm
      v-model:visible="formVisible"
      :mode="formMode"
      :parent="formParent"
      :row="formRow"
      @success="run"
    />
  </div>
</template>
