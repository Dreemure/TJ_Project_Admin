<script setup lang="ts">
/**
 * 学员管理（迁移自 `tj-admin/src/pages/userlist/student/index.vue`）。
 *
 * 路由：老项目 `/user/index` → 本项目 `/userlist/student`（文件式路由，见迁移规范 §3）。
 * 接口：老项目 `GET /us/students/page` → 本项目 `GET /user/v2/students/page`。
 *
 * 与老项目的差异（都是"少写代码"或"修掉跑不通的分支"）：
 *   - 老项目这个页面渲染了未导入的 `<CreateSuccee>`，运行时是"未知组件"警告；这里没有这个分支；
 *   - 老项目把详情拉到父级再用 `add.value.photoImg = ...` 反向写子组件，这里详情由弹窗自己按 id 拉；
 *   - 老项目分页器 `v-if="total >= 10"`，本项目统一 `total > 0`（否则 1~9 条时看不到总数）。
 */
import { ref } from 'vue'

import { getStudentPage, type StudentPageVO } from '@/api/user'
import type { Id } from '@/api/types'
import type { SkeletonColumn } from '@/components/skeleton'

import { useUserPage } from '../components/use-user-page'
import Edit from './components/edit.vue'
import Search from './components/Search.vue'
import TableList from './components/TableList.vue'

definePage({ meta: { title: '学员管理' } })

/**
 * 表格列宽（首屏骨架与真实表格共用，说明见 `order/index.vue` 的同一段注释）。
 * 顺序与 `components/TableList.vue` 里的 `el-table-column` 一一对应。
 */
const COLUMNS: SkeletonColumn[] = [
  { width: 100 },
  { minWidth: 240 },
  { minWidth: 160 },
  { minWidth: 100 },
  { minWidth: 180 },
  { minWidth: 220 },
  { minWidth: 120 },
  { width: 190 },
]

/**
 * 列表取数：`query` / `rows` / `total` / `loading` 与五个分页回调全部来自共用组合式函数
 * （与教师、后台用户两个页面同一份实现，说明见 `../components/use-user-page.ts`）。
 */
const { query, rows, total, loading, refresh, search, reset, changePage, changeSize } =
  useUserPage(getStudentPage)

/** 编辑弹窗：只传 id，详情在弹窗里拉 */
const editVisible = ref(false)
const editId = ref<Id | null>(null)

function handleEdit(row: StudentPageVO): void {
  editId.value = row.id
  editVisible.value = true
}
</script>

<template>
  <div>
    <div class="page-card query-form">
      <Search v-model="query" :loading="loading" @search="search" @reset="reset" />
    </div>

    <div class="page-card">
      <div class="fx-sb marg-bt-15">
        <span class="ft-16 ft-wt-600">学员管理</span>
      </div>

      <TableList
        :list="rows"
        :loading="loading"
        :columns="COLUMNS"
        :total="total"
        :page-no="query.pageNo ?? 1"
        :page-size="query.pageSize ?? 10"
        @refresh="refresh"
        @edit="handleEdit"
        @page-change="changePage"
        @size-change="changeSize"
      />
    </div>

    <!-- 编辑学员信息：老项目没有"新增学员"入口（学员只会自己注册），这里保持一致 -->
    <Edit v-model="editVisible" :user-id="editId" @success="refresh" />
  </div>
</template>
