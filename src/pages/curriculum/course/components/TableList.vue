<script setup lang="ts">
/**
 * 课程列表表格 + 分页 + 行操作。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/components/TableList.vue`：
 *   - 条件列：`报名人数` / `课程评分` / `上架时间` 只在"非待上架"页签显示（老项目 `v-if="props.status !== 1"`）；
 *   - 价格：0 分显示"免费"，否则 `￥` + 分转元；
 *   - 行操作：查看（已上架 / 已完结）、编辑（待上架 / 已下架）、上架（待上架 / 已下架）、
 *     下架（已上架 / 已完结）、删除（只有待上架能删）。
 *
 * 与老项目的差异：
 *   1. 老项目的"置灰"只是 CSS —— 置灰按钮点下去照样会调接口（例如 `step !== 5` 的课程也能上架）。
 *      这里改成 `el-button link :disabled`，置灰即不可点，语义与视觉一致；
 *   2. 上/下架确认弹层、删除弹层统一用 `ElMessageBox.confirm`（老项目是自定义弹层组件）；
 *   3. 列表接口给的 `price` 不再就地改写成字符串（老代码 `val.price = ￥xx.xx` 之后排序就乱了），
 *      展示交给 `priceText()`，排序用 `sortByPrice()` 读原始分值。
 */
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRouter } from 'vue-router'

import {
  checkBeforeUpShelf,
  deleteCourse,
  downShelf,
  upShelf,
  type CoursePageVO,
} from '@/api/course'
import { PERMISSION } from '@/config/permission-codes'
import { usePermission } from '@/stores/permission'
import { decimalsReplenish } from '@/utils/format'
import { formatTimeOrdinary, isBeforeNow } from '@/utils/datetime'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import type { SkeletonColumn } from '@/components/skeleton'

const props = defineProps<{
  /** 列表数据 */
  rows: CoursePageVO[]
  /** 加载中 */
  loading: boolean
  /** 总条数 */
  total: number
  /** 当前页签对应的课程状态：1 待上架 / 2 已上架 / 3 已下架 / 4 已完结 */
  status: number
  /** 首屏骨架列宽（与下面的 `el-table-column` 一一对应，由页面提供） */
  columns: SkeletonColumn[]
  /** 当前页 */
  pageNo: number
  /** 每页条数 */
  pageSize: number
}>()

const emit = defineEmits<{
  (e: 'refresh'): void
  (e: 'page-change', pageNo: number): void
  (e: 'size-change', pageSize: number): void
}>()

const router = useRouter()
/** 行操作权限：编辑/上下架/删除都要求 course:manage */
const { has } = usePermission()

/**
 * el-table 的插槽 `row` 是 Element Plus 的 `DefaultRow`（`Record<PropertyKey, any>`），
 * 结构上就是后端返回的行；这里集中收窄一次（接口没有索引签名，所以要经 `unknown` 转），
 * 免得在每个单元格里到处写断言（与 `pages/marketing/index.vue` 的写法一致）。
 */
function toCourseRow(row: Record<PropertyKey, unknown>): CoursePageVO {
  return row as unknown as CoursePageVO
}

/** 价格展示：后端单位是分，0 分显示"免费"（老项目判断的是字符串 "0"） */
function priceText(row: CoursePageVO): string {
  const fen = Number(row.price ?? 0)
  return fen > 0 ? `￥${decimalsReplenish(fen)}` : '免费'
}

/** 价格列排序：必须按分值排，不能按展示文本排 */
function sortByPrice(a: CoursePageVO, b: CoursePageVO): number {
  return Number(a.price ?? 0) - Number(b.price ?? 0)
}

/** 评分展示：后端给 0-50，页面按十分制显示 */
function scoreText(row: CoursePageVO): string {
  return `${(row.score ?? 0) / 10}分`
}

/** 已上架 / 已完结的课程只能查看（详情页由 `/curriculum/course/details` 承担） */
function handleView(row: CoursePageVO): void {
  void router.push({ path: '/curriculum/course/details', query: { id: String(row.id) } })
}

/** 待上架 / 已下架的课程可以继续编辑向导 */
function handleEdit(row: CoursePageVO): void {
  void router.push({ path: '/curriculum/course/add', query: { id: String(row.id) } })
}

/**
 * 上架 / 下架。
 *
 * 与老项目一致的守卫顺序：
 *   1. `purchaseEndTime` 早于当前时间 → 直接报"下架时间需要晚于当前时间"，不弹确认框；
 *   2. "已下架"页签（status 3）先调 `checkBeforeUpShelf` 校验，通过才允许确认上架；
 *   3. 确认后按页签决定调 `upShelf` 还是 `downShelf`。
 */
async function handleShelfToggle(row: CoursePageVO): Promise<void> {
  // 原来是 `new Date(row.purchaseEndTime).getTime() < Date.now()`：`new Date('')` 得到 NaN
  // （靠 `!Number.isNaN` 兜住），且不同内核对 `yyyy-MM-dd HH:mm:ss` 带空格的解析行为不一致。
  // 换成 dayjs 后解析与比较都只有一个口径，`isBeforeNow` 对不可解析的值返回 false（视作未过期）。
  if (isBeforeNow(row.purchaseEndTime)) {
    ElMessage.error('下架时间需要晚于当前时间')
    return
  }

  const isUp = props.status === 1 || props.status === 3

  if (isUp && props.status === 3) {
    try {
      await checkBeforeUpShelf(row.id)
    } catch {
      // 校验不通过的原因由后端返回、拦截器统一提示；这里只是不再往下走
      return
    }
  }

  try {
    await ElMessageBox.confirm(
      isUp ? '此操作将上架该课程，是否继续？' : '此操作将下架该课程，是否继续？',
      isUp ? '确认上架' : '确认下架',
      { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }

  try {
    if (isUp) {
      await upShelf(row.id, row.version)
      ElMessage.success('上架成功!')
    } else {
      await downShelf(row.id, row.version)
      ElMessage.success('下架成功!')
    }
    emit('refresh')
  } catch {
    // 失败提示由拦截器负责
  }
}

/** 待上架课程可从列表删除草稿。 */
async function handleDelete(row: CoursePageVO): Promise<void> {
  if (row.status !== 1) return

  try {
    await ElMessageBox.confirm('此操作将永久删除该课程，是否继续？', '删除课程', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }

  try {
    await deleteCourse(row.id, row.version)
    ElMessage.success('删除成功!')
    emit('refresh')
  } catch {
    // 同上
  }
}
</script>

<template>
  <div>
    <!-- 首屏骨架：仅当"加载中且尚无数据"；翻页 / 切页签时表格保留旧数据 + v-loading 遮罩 -->
    <SkeletonBlock
      v-if="loading && rows.length === 0"
      variant="table"
      :columns="columns"
      :rows="pageSize"
    />

    <el-table v-else v-loading="loading" :data="rows" row-key="id" border stripe>
      <el-table-column type="index" label="序号" width="100" align="center" />

      <el-table-column label="课程名称" min-width="250">
        <template #default="{ row }">
          <span class="text-ellipsis-2">{{ row.name }}</span>
        </template>
      </el-table-column>

      <!-- 分值排序：直接比较后端给的分，避免"￥12.00"这种展示文本参与排序 -->
      <el-table-column
        label="课程价格"
        prop="price"
        width="150"
        sortable
        :sort-method="sortByPrice"
      >
        <template #default="{ row }">
          <!-- 这一列有 :sort-method，插槽 row 已经被推断成 CoursePageVO，不用再收窄 -->
          <span class="ft-wt-600">{{ priceText(row) }}</span>
        </template>
      </el-table-column>

      <el-table-column prop="sections" label="课时" min-width="150" />

      <el-table-column prop="categories" label="所属分类" min-width="290" />

      <el-table-column v-if="props.status !== 1" prop="sold" label="报名人数" min-width="150" />

      <el-table-column
        v-if="props.status !== 1"
        prop="score"
        label="课程评分"
        min-width="150"
        sortable
      >
        <template #default="{ row }">{{ scoreText(toCourseRow(row)) }}</template>
      </el-table-column>

      <el-table-column prop="updaterName" label="更新人" min-width="150" />

      <el-table-column prop="updateTime" label="更新时间" min-width="200" sortable>
        <template #default="{ row }">{{ formatTimeOrdinary(row.updateTime) ?? '-' }}</template>
      </el-table-column>

      <el-table-column
        v-if="props.status !== 1"
        prop="publishTime"
        label="上架时间"
        min-width="200"
        sortable
      >
        <template #default="{ row }">{{ formatTimeOrdinary(row.publishTime) ?? '-' }}</template>
      </el-table-column>

      <el-table-column label="操作" fixed="right" width="200">
        <template #default="{ row }">
          <el-button
            v-if="row.status === 2 || row.status === 4"
            link
            type="primary"
            @click="handleView(toCourseRow(row))"
          >
            查看
          </el-button>

          <el-button
            v-if="(row.status === 1 || row.status === 3) && has(PERMISSION.COURSE_MANAGE)"
            link
            type="primary"
            @click="handleEdit(toCourseRow(row))"
          >
            编辑
          </el-button>

          <!-- 待上架 / 已下架：上架；只有走完 5 步（step === 5）才允许上架 -->
          <template v-if="has(PERMISSION.COURSE_MANAGE)">
            <el-button
              v-if="props.status === 1 || props.status === 3"
              link
              type="warning"
              :disabled="row.step !== 5"
              @click="handleShelfToggle(toCourseRow(row))"
            >
              上架
            </el-button>

            <!-- 已上架 / 已完结：下架；已完结的课程不允许下架 -->
            <el-button
              v-else
              link
              type="warning"
              :disabled="row.status === 4"
              @click="handleShelfToggle(toCourseRow(row))"
            >
              下架
            </el-button>
          </template>

          <el-button
            v-if="has(PERMISSION.COURSE_MANAGE)"
            link
            type="danger"
            :disabled="row.status !== 1"
            @click="handleDelete(toCourseRow(row))"
          >
            删除
          </el-button>
        </template>
      </el-table-column>

      <template #empty>
        <el-empty description="暂无数据" />
      </template>
    </el-table>

    <el-pagination
      v-if="total > 0"
      class="mt-15px fx-ct"
      layout="total, sizes, prev, pager, next, jumper"
      :total="total"
      :current-page="pageNo"
      :page-size="pageSize"
      :page-sizes="[10, 20, 30, 40]"
      @current-change="emit('page-change', $event)"
      @size-change="emit('size-change', $event)"
    />
  </div>
</template>
