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
import { ref } from 'vue'

import { getStaffPage, type StaffVO } from '@/api/user'
import type { Id } from '@/api/types'
import { PERMISSION } from '@/config/permission-codes'
import type { SkeletonColumn } from '@/components/skeleton'
import { usePermission } from '@/stores/permission'

import { useUserPage } from '../components/use-user-page'
import Edit from './components/edit.vue'
import Search from './components/Search.vue'
import TableList from './components/TableList.vue'

definePage({ meta: { title: '后台用户管理' } })

/** 按钮级权限：新增后台用户要求 user:manage */
const { has } = usePermission()

/**
 * 表格列宽（首屏骨架与真实表格共用，说明见 `order/index.vue` 的同一段注释）。
 * 顺序与 `components/TableList.vue` 里的 `el-table-column` 一一对应。
 */
const COLUMNS: SkeletonColumn[] = [
  { width: 100 },
  { minWidth: 240 },
  { minWidth: 160 },
  { minWidth: 150 },
  { minWidth: 220 },
  { minWidth: 120 },
  { width: 190 },
]

/**
 * 列表取数：与 `student/index.vue`、`teacher/index.vue` 共用同一份实现
 * （`query` / `rows` / `total` / `loading` + 五个分页回调，说明见 `../components/use-user-page.ts`）。
 */
const { query, rows, total, loading, refresh, search, reset, changePage, changeSize } =
  useUserPage(getStaffPage)

/** 新增 / 编辑共用一个弹窗：`editId` 为 null 就是新增 */
const editVisible = ref(false)
const editId = ref<Id | null>(null)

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
      <Search v-model="query" :loading="loading" @search="search" @reset="reset" />
    </div>

    <div class="page-card">
      <div class="fx-sb marg-bt-15">
        <span class="ft-16 ft-wt-600">后台用户管理</span>
        <el-button v-if="has(PERMISSION.USER_MANAGE)" type="primary" @click="handleAdd">
          新增后台用户
        </el-button>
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
