<script setup lang="ts">
/**
 * 教师管理（迁移自 `tj-admin/src/pages/userlist/teacher/index.vue`）。
 *
 * 路由：老项目 `/user/teacher` → 本项目 `/userlist/teacher`。
 * 接口：老项目 `GET /us/teachers/page` → 本项目 `GET /user/v2/teachers/page`。
 *
 * 与老项目的差异（老项目这里有一条必崩的分支）：
 *   - 老项目 `components/add.vue` 保存时调的是**没导入也没定义**的 `addTeacher(params)` /
 *     `editTeacher(params)`，新建/编辑教师每次都是 `ReferenceError`；这里按接口清单接回
 *     `saveUser` / `updateUser`；
 *   - 老项目教师提交 `type: 3`（`UserType.TEACHER = 3`），这个是对的，见 `@/api/user` 的 `USER_TYPE`；
 *   - 老项目成功提示不统一（新增 `新增成功!`、编辑 `教师账号信息修改成功!`），这里逐字保留。
 */
import { ref } from 'vue'

import { getTeacherPage, type TeacherPageVO } from '@/api/user'
import type { Id } from '@/api/types'
import type { SkeletonColumn } from '@/components/skeleton'

import { useUserPage } from '../components/use-user-page'
import Edit from './components/edit.vue'
import Search from './components/Search.vue'
import TableList from './components/TableList.vue'

definePage({ meta: { title: '教师管理' } })

/**
 * 表格列宽（首屏骨架与真实表格共用，说明见 `order/index.vue` 的同一段注释）。
 * 顺序与 `components/TableList.vue` 里的 `el-table-column` 一一对应。
 */
const COLUMNS: SkeletonColumn[] = [
  { width: 100 },
  { minWidth: 240 },
  { minWidth: 160 },
  { minWidth: 215 },
  { minWidth: 350 },
  { minWidth: 150 },
  { minWidth: 150 },
  { minWidth: 220 },
  { minWidth: 120 },
  { width: 190 },
]

/**
 * 列表取数：与 `student/index.vue`、`user/index.vue` 共用同一份实现
 * （`query` / `rows` / `total` / `loading` + 五个分页回调，说明见 `../components/use-user-page.ts`）。
 */
const { query, rows, total, loading, refresh, search, reset, changePage, changeSize } =
  useUserPage(getTeacherPage)

/** 新增 / 编辑共用一个弹窗：`editId` 为 null 就是新增（老项目用 `id` 存不存在来区分） */
const editVisible = ref(false)
const editId = ref<Id | null>(null)

function handleAdd(): void {
  editId.value = null
  editVisible.value = true
}

function handleEdit(row: TeacherPageVO): void {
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
        <span class="ft-16 ft-wt-600">教师管理</span>
        <el-button type="primary" @click="handleAdd">新增教师</el-button>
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

    <Edit v-model="editVisible" :user-id="editId" @success="refresh" />
  </div>
</template>
