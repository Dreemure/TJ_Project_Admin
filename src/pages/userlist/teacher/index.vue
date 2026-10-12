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
import { computed, ref } from 'vue'
import { useRequest } from 'vue-hooks-plus'

import { getTeacherPage, type TeacherPageVO, type UserPageQuery } from '@/api/user'
import { unwrapData, type Id, type PageDTO } from '@/api/types'

import { buildUserPageParams } from '../components/query'
import Edit from './components/edit.vue'
import Search from './components/Search.vue'
import TableList from './components/TableList.vue'

definePage({ meta: { title: '教师管理' } })

const query = ref<UserPageQuery>({ pageNo: 1, pageSize: 10 })

/**
 * 渲染数据统一走 `useRequest`。
 *
 * ⚠️ 同 `student/index.vue`：vue-hooks-plus 2.x 的 `initialData` 按服务端原始返回声明，
 * 与 `formatResult` 搭配会 `TS2769`，所以默认值只在 `rows` / `total` 里兜底。
 */
const { data, loading, run } = useRequest(() => getTeacherPage(buildUserPageParams(query.value)), {
  formatResult: unwrapData<PageDTO<TeacherPageVO>>,
})

const rows = computed<TeacherPageVO[]>(() => data.value?.list ?? [])
const total = computed<number>(() => data.value?.total ?? 0)

/** 新增 / 编辑共用一个弹窗：`editId` 为 null 就是新增（老项目用 `id` 存不存在来区分） */
const editVisible = ref(false)
const editId = ref<Id | null>(null)

function handleRefresh(): void {
  void run()
}

function handleSearch(): void {
  query.value.pageNo = 1
  handleRefresh()
}

function handleReset(): void {
  query.value = { pageNo: 1, pageSize: query.value.pageSize ?? 10 }
  handleRefresh()
}

function handlePageChange(page: number): void {
  query.value.pageNo = page
  handleRefresh()
}

function handleSizeChange(size: number): void {
  query.value.pageSize = size
  query.value.pageNo = 1
  handleRefresh()
}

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
      <Search v-model="query" :loading="loading" @search="handleSearch" @reset="handleReset" />
    </div>

    <div class="page-card">
      <div class="fx-sb marg-bt-15">
        <span class="ft-16 ft-wt-600">教师管理</span>
        <el-button type="primary" @click="handleAdd">新增教师</el-button>
      </div>

      <TableList
        :list="rows"
        :loading="loading"
        :total="total"
        :page-no="query.pageNo ?? 1"
        :page-size="query.pageSize ?? 10"
        @refresh="handleRefresh"
        @edit="handleEdit"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      />
    </div>

    <Edit v-model="editVisible" :user-id="editId" @success="handleRefresh" />
  </div>
</template>
