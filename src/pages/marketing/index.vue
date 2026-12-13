<script setup lang="ts">
/**
 * 优惠券管理列表。
 *
 * 对应老项目 `tj-admin/src/pages/marketing/index.vue` + `components/{Search,TableList}.vue`，
 * 行为逐条对齐 docs/tj-admin-inventory.md §2.8.1：
 *   - 筛选项：优惠券类型 / 优惠券状态 / 优惠券名称；
 *   - 「优惠券规则」不是后端字段，前端用 `formatCouponRule` 拼串（老项目 formatRule）；
 *   - 行内动作：查看、编辑、发放、暂停、查看兑换码、删除，每个动作都自带状态判断
 *     （老项目点上去"没反应"其实就是这些前置 return）；
 *   - 确认文案与成功提示沿用老项目原文，错误提示统一交给响应拦截器，页面不再重复弹。
 *
 * 老项目 `handleLookOpen` 里那段注释掉的 Excel 下载（`codeDownload` → `优惠券兑换码.xls`）
 * **不迁移**：后端没有兑换码导出接口（docs/tj-admin-inventory.md §6 第 9 条），不臆造 URL。
 */
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import {
  COUPON_STATUS_OPTIONS,
  COUPON_TYPE_OPTIONS,
  deleteCoupon,
  formatCouponRule,
  getCouponStatusLabel,
  getObtainWayLabel,
  pauseCoupon,
  queryCouponByPage,
  type CouponPageVO,
} from '@/api/marketing'
import type { SkeletonColumn } from '@/components/skeleton'
import { unwrapData, type PageDTO } from '@/api/types'
import { PERMISSION } from '@/config/permission-codes'
import { usePermission } from '@/stores/permission'
import { formatDateTime, formatTime } from '@/utils/datetime'

import Grant from './components/Grant.vue'
import RedeemLook from './components/RedeemLook.vue'

definePage({ meta: { title: '优惠券管理' } })

/**
 * 表格列宽（首屏骨架与真实表格共用，说明见 `order/index.vue` 的同一段注释）。
 * 顺序与本文件模板里的 `el-table-column` 一一对应：序号 / 优惠券名称 / 优惠券规则 /
 * 使用范围 / 推广方式 / 使用·领取·发放 / 创建时间 / 领用期限 / 使用期限 / 状态 / 操作。
 */
const COLUMNS: SkeletonColumn[] = [
  { width: 80 },
  { minWidth: 200 },
  { minWidth: 320 },
  { minWidth: 150 },
  { minWidth: 150 },
  { minWidth: 180 },
  { minWidth: 200 },
  { minWidth: 220 },
  { minWidth: 220 },
  { minWidth: 120 },
  { minWidth: 255 },
]

const router = useRouter()
/** 按钮级权限：新增/编辑/发放/暂停/兑换码/删除都要求 promotion:manage */
const { has } = usePermission()

/** 查询条件：`el-select` 清空后写回 undefined，axios 会自动丢掉这些参数 */
interface CouponQueryForm {
  name: string
  type?: number
  status?: number
  pageNo: number
  pageSize: number
}

const query = reactive<CouponQueryForm>({
  name: '',
  type: undefined,
  status: undefined,
  pageNo: 1,
  pageSize: 10,
})

// 老项目分页字段是 pageSize/pageNo（后端 PageQuery 认的是 pageNo，写 page 会"翻页永远停在第 1 页"）。
// 不加 `initialData`：vue-hooks-plus 的「formatResult + initialData」重载把 initialData 当成原始响应体，
// 传解包后的结构反而过不了类型检查；数据一律用 `?? []` / `?? 0` 兜底。
const { data, loading, refresh } = useRequest(() => queryCouponByPage({ ...query }), {
  formatResult: unwrapData<PageDTO<CouponPageVO>>,
})

const rows = computed<CouponPageVO[]>(() => data.value?.list ?? [])
const total = computed<number>(() => data.value?.total ?? 0)

/**
 * el-table 的插槽 `row` 是 Element Plus 的 `DefaultRow`（`Record<PropertyKey, any>`），
 * 结构上就是后端返回的行；在这里集中收窄一次（接口没有索引签名，所以要经 `unknown` 转），
 * 免得在每个单元格里到处写断言。
 */
function toCouponRow(row: Record<PropertyKey, unknown>): CouponPageVO {
  return row as unknown as CouponPageVO
}

/**
 * 表格时间列 formatter。
 * el-table 的 formatter 不允许返回 null，这里把 `formatTime` 的 null 兜成 `--`。
 */
function dateFormatter(row: Record<string, unknown>, column: { property?: string }): string {
  return formatTime(row, column) ?? '--'
}

/** 领用/使用期限是两行时间，缺失时按老项目显示 `--` */
function showDateTime(value: unknown): string {
  return formatDateTime(value) ?? '--'
}

// ========== 查询 ==========

function handleSearch(): void {
  query.pageNo = 1
  void refresh()
}

function handleReset(): void {
  query.name = ''
  query.type = undefined
  query.status = undefined
  query.pageNo = 1
  void refresh()
}

function handlePageChange(page: number): void {
  query.pageNo = page
  void refresh()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNo = 1
  void refresh()
}

// ========== 行内动作 ==========

function handleAdd(): void {
  // 不带 id 即"新增"（老项目是 /marketing/add/null）
  void router.push('/marketing/add')
}

/** 查看：老项目仅"待发放"以外的状态可看 */
function handleCheck(row: CouponPageVO): void {
  if (row.status === 1) return
  void router.push({ path: '/marketing/details', query: { id: String(row.id) } })
}

/** 编辑：只有"待发放"能改（发放后规则就锁定了） */
function handleEdit(row: CouponPageVO): void {
  if (row.status !== 1) return
  void router.push({ path: '/marketing/add', query: { id: String(row.id) } })
}

const grantVisible = ref(false)
const grantCoupon = ref<CouponPageVO | null>(null)

/** 发放：待发放 / 已暂停 可再次发放 */
function handleGrantOpen(row: CouponPageVO): void {
  if (row.status !== 1 && row.status !== 5) return
  grantCoupon.value = row
  grantVisible.value = true
}

/** 暂停：只有"未开始 / 进行中"能暂停（老项目 `v-else` + 只在 2、3 时可点） */
async function handlePause(row: CouponPageVO): Promise<void> {
  if (row.status !== 2 && row.status !== 3) return
  try {
    await pauseCoupon(row.id)
    ElMessage.success('恭喜你，操作成功！')
    void refresh()
  } catch {
    // 老项目这里会再弹一次"操作失败！"，拦截器已经提示过，不重复
  }
}

const redeemVisible = ref(false)
const redeemCouponId = ref('')

/** 查看兑换码：只有"指定发放"（兑换码领取）且已发放过的券才有码 */
function handleRedeemOpen(row: CouponPageVO): void {
  if (row.obtainWay !== 2 || row.status === 1) return
  redeemCouponId.value = String(row.id)
  redeemVisible.value = true
}

/** 删除：只有"待发放"能删，文案与老项目一致 */
async function handleDelete(row: CouponPageVO): Promise<void> {
  if (row.status !== 1) return
  try {
    await ElMessageBox.confirm('此操作将永久删除该优惠券，是否继续？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return // 用户点了取消
  }
  try {
    await deleteCoupon(row.id)
    ElMessage.success('删除成功!')
    void refresh()
  } catch {
    // 错误提示由响应拦截器统一弹出
  }
}
</script>

<template>
  <div class="coupon-page">
    <!-- 查询区：老项目 components/Search.vue -->
    <div class="page-card query-form">
      <el-form :inline="true" :model="query">
        <el-form-item label="优惠券类型">
          <el-select v-model="query.type" clearable placeholder="请选择">
            <el-option
              v-for="item in COUPON_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="优惠券状态">
          <el-select v-model="query.status" clearable placeholder="请选择">
            <el-option
              v-for="item in COUPON_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="优惠券名称">
          <el-input
            v-model="query.name"
            placeholder="请输入"
            clearable
            @keyup.enter="handleSearch"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleSearch">搜索</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </div>

    <!-- 表格区 -->
    <div class="page-card">
      <div class="fx-sb marg-bt-15">
        <span class="ft-16 ft-wt-600">优惠券管理</span>
        <el-button v-if="has(PERMISSION.PROMOTION_MANAGE)" type="primary" @click="handleAdd">
          新增优惠券
        </el-button>
      </div>

      <!-- 首屏骨架：仅当"加载中且尚无数据"；翻页 / 排序时表格保留旧数据 + v-loading 遮罩，不替换 -->
      <SkeletonBlock
        v-if="loading && rows.length === 0"
        variant="table"
        :columns="COLUMNS"
        :rows="query.pageSize"
      />

      <el-table v-else v-loading="loading" :data="rows" border stripe>
        <el-table-column type="index" label="序号" width="80" align="center" />
        <el-table-column label="优惠券名称" min-width="200">
          <template #default="{ row }">
            <div class="text-ellipsis-2">{{ row.name }}</div>
          </template>
        </el-table-column>
        <!-- 规则文案是前端拼的，后端没有 rule 字段 -->
        <el-table-column label="优惠券规则" min-width="320">
          <template #default="{ row }">{{ formatCouponRule(row) }}</template>
        </el-table-column>
        <el-table-column label="使用范围" min-width="150">
          <template #default="{ row }">
            {{ row.specific ? '指定课程分类' : '全部课程分类' }}
          </template>
        </el-table-column>
        <el-table-column label="推广方式" min-width="150">
          <template #default="{ row }">{{ getObtainWayLabel(row.obtainWay) }}</template>
        </el-table-column>
        <el-table-column label="使用/领取/发放" min-width="180">
          <template #default="{ row }">
            {{ row.usedNum ?? 0 }}/{{ row.issueNum ?? 0 }}/{{ row.totalNum ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column
          prop="createTime"
          label="创建时间"
          min-width="200"
          :formatter="dateFormatter"
        />
        <el-table-column label="领用期限" min-width="220">
          <template #default="{ row }">
            <template v-if="row.issueBeginTime && row.issueEndTime">
              <div>{{ showDateTime(row.issueBeginTime) }}</div>
              <div>{{ showDateTime(row.issueEndTime) }}</div>
            </template>
            <template v-else>--</template>
          </template>
        </el-table-column>
        <el-table-column label="使用期限" min-width="220">
          <template #default="{ row }">
            <template v-if="row.termDays">领券起{{ row.termDays }}天有效</template>
            <template v-else-if="row.termBeginTime && row.termEndTime">
              <div>{{ showDateTime(row.termBeginTime) }}</div>
              <div>{{ showDateTime(row.termEndTime) }}</div>
            </template>
            <template v-else>--</template>
          </template>
        </el-table-column>
        <el-table-column label="状态" min-width="120">
          <template #default="{ row }">{{ getCouponStatusLabel(row.status) || '--' }}</template>
        </el-table-column>
        <el-table-column label="操作" fixed="right" min-width="255">
          <template #default="{ row }">
            <el-button
              v-if="row.status !== 1"
              link
              type="primary"
              @click="handleCheck(toCouponRow(row))"
            >
              查看
            </el-button>
            <el-button
              v-if="row.status === 1 && has(PERMISSION.PROMOTION_MANAGE)"
              link
              type="primary"
              @click="handleEdit(toCouponRow(row))"
              >编辑</el-button
            >
            <template v-if="has(PERMISSION.PROMOTION_MANAGE)">
              <el-button
                v-if="row.status === 1 || row.status === 5"
                link
                type="primary"
                @click="handleGrantOpen(toCouponRow(row))"
              >
                发放
              </el-button>
              <el-button
                v-else
                link
                type="primary"
                :disabled="row.status !== 2 && row.status !== 3"
                @click="handlePause(toCouponRow(row))"
              >
                暂停
              </el-button>
            </template>
            <el-button
              v-if="has(PERMISSION.PROMOTION_MANAGE)"
              link
              type="primary"
              :disabled="row.obtainWay !== 2 || row.status === 1"
              @click="handleRedeemOpen(toCouponRow(row))"
            >
              查看兑换码
            </el-button>
            <el-button
              v-if="has(PERMISSION.PROMOTION_MANAGE)"
              link
              type="danger"
              :disabled="row.status !== 1"
              @click="handleDelete(toCouponRow(row))"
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
        class="marg-tp-15 fx-ct"
        layout="total, sizes, prev, pager, next, jumper"
        :total="total"
        :current-page="query.pageNo"
        :page-size="query.pageSize"
        :page-sizes="[10, 20, 30, 40]"
        @current-change="handlePageChange"
        @size-change="handleSizeChange"
      />
    </div>

    <!-- 发放弹层（领用/使用期限） -->
    <Grant v-model:visible="grantVisible" :coupon="grantCoupon" @saved="refresh" />
    <!-- 查看兑换码 -->
    <RedeemLook v-model:visible="redeemVisible" :coupon-id="redeemCouponId" />
  </div>
</template>

<style scoped lang="scss">
/* 老项目用 ellipsisHidden2 截两行；这里靠 UnoCSS 的 line-clamp，仅补一个最小高度让行高对齐 */
.coupon-page :deep(.el-table .cell) {
  word-break: break-word;
}
</style>
