<script setup lang="ts">
/**
 * 课程管理（列表）。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/index.vue` + `components/Search.vue` / `TableList.vue`：
 * 状态页签（待上架 / 已上架 / 已下架 / 已完结）+ 分类 / 售卖模式 / 课程名称 / 更新时间筛选 + 上架下架删除。
 *
 * 刻意不搬的老代码（都在迁移清单里标明是死代码或假数据）：
 *   1. `handleEdit → getDetailData → GET /categorys/{id}` 这条链路 —— 编辑课程却去查分类接口，
 *      返回值从头到尾没人用，编辑直接进向导即可（见 `docs/tj-admin-inventory.md` §2.1.1 的 Dead code）；
 *   2. 页签下标存 `localStorage`（`store.tabNumber`）—— 只在组件内保存，刷新回到"待上架"。
 * 顶部 5 张统计卡已接入真实接口 `GET /course/v2/courses/stats`。
 */
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useRequest } from 'vue-hooks-plus'

import {
  getCoursePage,
  getCourseStats,
  type CoursePageQuery,
  type CoursePageVO,
  type CourseStatsVO,
} from '@/api/course'
import { unwrapData, type PageDTO } from '@/api/types'
import { PERMISSION } from '@/config/permission-codes'
import { usePermission } from '@/stores/permission'
import type { SkeletonColumn } from '@/components/skeleton'

import Search from './components/Search.vue'
import TableList from './components/TableList.vue'
import type { CourseSearchPayload } from './types'

definePage({ meta: { title: '课程管理' } })

/**
 * 表格列宽（首屏骨架与真实表格共用，说明见 `order/index.vue` 的同一段注释）。
 *
 * 顺序与 `TableList.vue` 一一对应。⚠️ 这张表有两列是**条件列**：
 * 「报名人数」「课程评分」只在"非待上架"页签显示（`v-if="props.status !== 1"`），
 * 所以真实列数在 8 / 10 之间变。骨架**固定给 10 列**，是有意的取舍：
 *   - 按 10 列：待上架页签的骨架比真实表格宽两列（数据到了会收窄）；
 *   - 按 8 列：另外三个页签的骨架比表格窄（数据到了会变宽）。
 * 两者都躲不掉，选"多"的那一种 —— 骨架收窄只是少了两条灰块，
 * 骨架变宽会让整张表横向重排，后者更晃眼。
 */
const COLUMNS: SkeletonColumn[] = [
  { width: 100 },
  { minWidth: 250 },
  { width: 150 },
  { minWidth: 150 },
  { minWidth: 290 },
  { minWidth: 150 },
  { minWidth: 150 },
  { minWidth: 150 },
  { minWidth: 200 },
  { width: 200 },
]

const router = useRouter()
/** 按钮级权限：新增/编辑/上下架/删除都要求 course:manage */
const { has } = usePermission()

/**
 * 状态页签定义。
 *
 * ⚠️ `el-tabs` 的 `name` 用的是**下标**（0 基），后端要的是 `status` 值，
 * 两者差 1 —— 老项目就是靠 `Number(tabNumber) + 1` 转换的，这里用显式表格代替算术。
 * 2/3/4 三个页签额外带 `sortBy: 'publishTime'`（老项目行为：按上架时间倒序）。
 */
interface CourseTab {
  label: string
  status: number
  sortBy?: string
}

const COURSE_TABS: CourseTab[] = [
  { label: '待上架', status: 1 },
  { label: '已上架', status: 2, sortBy: 'publishTime' },
  { label: '已下架', status: 3, sortBy: 'publishTime' },
  { label: '已完结', status: 4, sortBy: 'publishTime' },
]

/** 兜底页签：下标越界时退回"待上架"，避免 `status` 变成 undefined 把列表查空 */
const DEFAULT_TAB: CourseTab = { label: '待上架', status: 1 }

const activeTab = ref(0)
const filters = ref<CourseSearchPayload>({})
const paging = reactive({ pageNo: 1, pageSize: 10 })

/** 当前页签对应的后端 status（表格的"上架/下架"按钮、条件列都依赖它） */
const currentStatus = computed(() => (COURSE_TABS[activeTab.value] ?? DEFAULT_TAB).status)

/** 组装查询参数：每次请求都按"当前页签 + 当前筛选 + 当前分页"现算，避免状态互相覆盖 */
function buildParams(): CoursePageQuery {
  const tab = COURSE_TABS[activeTab.value] ?? DEFAULT_TAB
  const [firstCateId, secondCateId, thirdCateId] = filters.value.categoryPath ?? []
  const freeMode = filters.value.freeMode

  return {
    pageNo: paging.pageNo,
    pageSize: paging.pageSize,
    isAsc: false,
    status: tab.status,
    sortBy: tab.sortBy,
    keyword: filters.value.keyword,
    // 售卖模式 0 免费 / 1 付费 → 后端 `free` 布尔（老项目同样的映射）
    free: freeMode === undefined ? undefined : freeMode === 0,
    // 分类与时间**同时下发**：后端 CoursePageQuery 两个条件都收，
    // 老项目写成 if/else，同时填两项时只有分类生效（这里不再复刻这个 bug）
    firstCateId,
    secondCateId,
    thirdCateId,
    beginTime: filters.value.dateRange?.[0],
    endTime: filters.value.dateRange?.[1],
  }
}

const { data, loading, run } = useRequest(() => getCoursePage(buildParams()), {
  // 显式泛型：TNB/tsgo 下省掉泛型会把 data 推成 {}（见 conventions §4）。
  // 注意：vue-hooks-plus 2.4.3 里 `formatResult + initialData` 的组合重载会把 initialData 推成
  // service 的**原始返回**（ApiResponse<...>），两者同时写编译不过；所以这里只用 formatResult，
  // 空值兜底交给下面的 computed（与用户端 TJ_Project_Protal 的写法一致）。
  formatResult: unwrapData<PageDTO<CoursePageVO>>,
})

/** 顶部状态统计卡片（`GET /course/v2/courses/stats`） */
const {
  data: statsData,
  loading: statsLoading,
  run: loadStats,
} = useRequest(() => getCourseStats(), {
  formatResult: unwrapData<CourseStatsVO>,
  onError: () => undefined,
})

const statsCards = computed(() => [
  {
    label: '课程总数量',
    value: Number(statsData.value?.total ?? 0),
    tabIndex: null as number | null,
  },
  { label: '待上架课程', value: Number(statsData.value?.pendingCount ?? 0), tabIndex: 0 },
  { label: '已上架课程', value: Number(statsData.value?.onShelfCount ?? 0), tabIndex: 1 },
  { label: '已下架课程', value: Number(statsData.value?.offShelfCount ?? 0), tabIndex: 2 },
  { label: '已完结课程', value: Number(statsData.value?.finishedCount ?? 0), tabIndex: 3 },
])

/** 表格数据：接口失败时 `data` 为 undefined，回落空数组，页面不白屏 */
const rows = computed<CoursePageVO[]>(() => data.value?.list ?? [])
const total = computed(() => data.value?.total ?? 0)

function handleRefresh(): void {
  run()
  void loadStats()
}

function handleSearch(payload: CourseSearchPayload): void {
  filters.value = payload
  paging.pageNo = 1
  run()
}

function handleReset(): void {
  filters.value = {}
  paging.pageNo = 1
  run()
}

/** 页签切换：回到第 1 页再取数（老项目切页签时还会 clearSort，本项目排序是纯前端列排序，无需处理） */
function handleTabChange(name: string | number): void {
  const index = typeof name === 'number' ? name : Number.parseInt(name, 10)
  if (!Number.isFinite(index)) return
  activeTab.value = index
  paging.pageNo = 1
  run()
}

function handlePageChange(pageNo: number): void {
  paging.pageNo = pageNo
  run()
}

function handleSizeChange(pageSize: number): void {
  paging.pageSize = pageSize
  paging.pageNo = 1
  run()
}

/** 新增课程：不带 id 就是新建（老项目用 `/curriculum/add/null` 表示新增） */
function handleAdd(): void {
  void router.push({ path: '/curriculum/course/add' })
}
</script>

<template>
  <div>
    <div v-loading="statsLoading" class="stats-grid marg-bt-15">
      <div
        v-for="card in statsCards"
        :key="card.label"
        class="page-card stats-card"
        :class="{
          'is-clickable': card.tabIndex !== null,
          'is-active': card.tabIndex === activeTab,
        }"
        @click="card.tabIndex !== null && handleTabChange(card.tabIndex)"
      >
        <div class="stats-label">{{ card.label }}</div>
        <div class="stats-value">{{ card.value }}</div>
      </div>
    </div>

    <Search @search="handleSearch" @reset="handleReset" />

    <div class="page-card">
      <div class="fx-sb marg-bt-15">
        <span class="ft-16 ft-wt-600">课程管理</span>
        <el-button v-if="has(PERMISSION.COURSE_MANAGE)" type="primary" @click="handleAdd">
          新增课程
        </el-button>
      </div>

      <el-tabs :model-value="activeTab" class="marg-bt-10" @update:model-value="handleTabChange">
        <el-tab-pane
          v-for="(tab, index) in COURSE_TABS"
          :key="tab.label"
          :label="tab.label"
          :name="index"
        />
      </el-tabs>

      <TableList
        :rows="rows"
        :loading="loading"
        :total="total"
        :status="currentStatus"
        :columns="COLUMNS"
        :page-no="paging.pageNo"
        :page-size="paging.pageSize"
        @refresh="handleRefresh"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      />
    </div>
  </div>
</template>

<style lang="scss" scoped>
.stats-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.stats-card {
  margin-bottom: 0;
  padding: 16px 20px;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;

  &.is-clickable {
    cursor: pointer;

    &:hover {
      border-color: var(--el-color-primary-light-5);
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.05);
    }
  }

  &.is-active {
    border-color: var(--el-color-primary);
  }
}

.stats-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  margin-bottom: 8px;
}

.stats-value {
  font-size: 24px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  line-height: 1.2;
}

@media (max-width: 960px) {
  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
