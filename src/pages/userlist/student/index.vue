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
import { computed, ref } from 'vue'
import { useRequest } from 'vue-hooks-plus'

import { getStudentPage, type StudentPageVO, type UserPageQuery } from '@/api/user'
import { unwrapData, type Id, type PageDTO } from '@/api/types'

import { buildUserPageParams } from '../components/query'
import Edit from './components/edit.vue'
import Search from './components/Search.vue'
import TableList from './components/TableList.vue'

definePage({ meta: { title: '学员管理' } })

/** 查询条件：分页参数必须是 `pageNo` / `pageSize`（老项目的 `page` 会被后端忽略） */
const query = ref<UserPageQuery>({ pageNo: 1, pageSize: 10 })

/**
 * 渲染数据统一走 `useRequest`（自动 loading + 重新取数）。
 *
 * ⚠️ 这里**不能**写 `initialData: { total: 0, pages: 0, list: [] }`：vue-hooks-plus 2.x 的
 * `initialData` 是按**服务端原始返回**（`ApiResponse<PageDTO<T>>`）声明的，不是按 `formatResult`
 * 之后的数据声明的，写了必定 `TS2769 No overload matches this call`。
 * 兜底改在下面的 `rows` / `total` 里做：后端不可用时就是空表 + 0 条，不白屏。
 */
const { data, loading, run } = useRequest(() => getStudentPage(buildUserPageParams(query.value)), {
  formatResult: unwrapData<PageDTO<StudentPageVO>>,
})

const rows = computed<StudentPageVO[]>(() => data.value?.list ?? [])
const total = computed<number>(() => data.value?.total ?? 0)

/** 编辑弹窗：只传 id，详情在弹窗里拉 */
const editVisible = ref(false)
const editId = ref<Id | null>(null)

function handleRefresh(): void {
  void run()
}

function handleSearch(): void {
  query.value.pageNo = 1
  handleRefresh()
}

/** 重置：清空筛选条件并回到第一页（保留每页条数，与老项目 `resetFields` 效果一致） */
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

function handleEdit(row: StudentPageVO): void {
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
        <span class="ft-16 ft-wt-600">学员管理</span>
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

    <!-- 编辑学员信息：老项目没有"新增学员"入口（学员只会自己注册），这里保持一致 -->
    <Edit v-model="editVisible" :user-id="editId" @success="handleRefresh" />
  </div>
</template>
