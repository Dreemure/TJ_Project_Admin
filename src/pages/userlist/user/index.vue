<script setup lang="ts">
/**
 * 后台用户管理（迁移自 `tj-admin/src/pages/userlist/user/index.vue`）。
 *
 * 路由：老项目 `/user/users` → 本项目 `/userlist/user`。
 * 接口：老项目 `GET /us/staffs/page` → 本项目 `GET /user/v2/staffs/page`。
 *
 * 与老项目的差异：
 *   - 老项目新建成功后弹一个 `<CreateSuccee>` / `addSuccess` 成功弹层（其中学员页那份还没导入，
 *     运行时是"未知组件"），这里统一改成 `ElMessage.success` + 刷新列表；
 *   - 老项目模板里"删除"动作是注释掉的，且后端也没有删除用户的接口，所以本项目没有删除按钮；
 *   - 老项目提交 `type: 1`（后端 `UserType.STAFF = 1`），这个是对的，见 `@/api/user` 的 `USER_TYPE`。
 */
import { computed, ref } from 'vue'
import { useRequest } from 'vue-hooks-plus'

import { getStaffPage, type StaffVO, type UserPageQuery } from '@/api/user'
import { unwrapData, type Id, type PageDTO } from '@/api/types'

import { buildUserPageParams } from '../components/query'
import Edit from './components/edit.vue'
import Search from './components/Search.vue'
import TableList from './components/TableList.vue'

definePage({ meta: { title: '后台用户管理' } })

const query = ref<UserPageQuery>({ pageNo: 1, pageSize: 10 })

/**
 * 渲染数据统一走 `useRequest`。
 *
 * ⚠️ 同 `student/index.vue`：vue-hooks-plus 2.x 的 `initialData` 按服务端原始返回声明，
 * 与 `formatResult` 搭配会 `TS2769`，所以默认值只在 `rows` / `total` 里兜底。
 */
const { data, loading, run } = useRequest(() => getStaffPage(buildUserPageParams(query.value)), {
  formatResult: unwrapData<PageDTO<StaffVO>>,
})

const rows = computed<StaffVO[]>(() => data.value?.list ?? [])
const total = computed<number>(() => data.value?.total ?? 0)

/** 新增 / 编辑共用一个弹窗：`editId` 为 null 就是新增 */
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

function handleEdit(row: StaffVO): void {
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
        <span class="ft-16 ft-wt-600">后台用户管理</span>
        <el-button type="primary" @click="handleAdd">新增后台用户</el-button>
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
