<script setup lang="ts">
/**
 * 工作台（迁移自 `tj-admin/src/pages/main/index.vue`，见 `docs/tj-admin-inventory.md` §2.11）。
 *
 * 工作台上的待办和消息使用真实接口；没有数据时展示空状态，不编造数字或消息。
 *   - 退款待审批数量来自退款分页接口；优惠券待发布数量来自优惠券分页接口；
 *   - 消息动态来自当前管理员的收件箱；
 *   - 关键词TOP10（十个绝对定位的 `<span>`）改用 `/data/v2/data/top10` 的真实课程榜单数据；
 *   - 老项目 `main/index.vue` 里的 `params1..4` / `getChartsData` / `watchArr` / `chartsHandle` 是从未被调用的死代码，不搬；
 *   - 看板的 4 个 tab 老项目是 4 个组件各自发请求、各自拼 option，这里合并成一个图表 + 一份配置
 *     （`components/chart-options.ts` 的 `BOARD_TABS`），图例"最多同时选 2 个"的点击规则也不再复刻。
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useRequest } from 'vue-hooks-plus'

import {
  getTodayData,
  getTop10Data,
  type CourseInfo,
  type TodayDataVO,
  type Top10DataVO,
} from '@/api/data'
import { getInboxPage, type InboxMessageVO } from '@/api/message'
import { queryCouponByPage, type CouponPageVO } from '@/api/marketing'
import { getRefundPage, type RefundApplyPageVO } from '@/api/refund'
import { unwrapData, type PageDTO } from '@/api/types'
import { formatTimeOrdinary } from '@/utils/datetime'
import { decimalsReplenish } from '@/utils/format'
import BoardChart from './components/BoardChart.vue'
import EchartsBox from './components/EchartsBox.vue'
import {
  BOARD_TABS,
  buildCategoryPieOption,
  buildCourseRankOption,
  type RankMetric,
} from './components/chart-options'

definePage({ meta: { title: '工作台' } })

const router = useRouter()

/** 指标单位沿用 API。 */
const STAT_META = [
  { key: 'visits', label: '今日访问量', unit: '万次', color: '#2080f7' },
  { key: 'orderAmount', label: '今日订单金额', unit: '万元', color: '#FF734F' },
  { key: 'orderNum', label: '今日订单笔数', unit: '笔', color: '#FFB057' },
  { key: 'stuNewNum', label: '今日新增学员', unit: '人', color: '#27ba9b' },
] as const satisfies readonly {
  key: keyof TodayDataVO
  label: string
  unit: string
  color: string
}[]

// ==================== 今日数据 ====================

const todayReadTime = ref<string | null>(null)
const statNumber = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 6 })

const {
  data: todayData,
  error: todayError,
  loading: todayLoading,
  refresh: refreshToday,
} = useRequest(
  async () => {
    const snapshot = unwrapData(await getTodayData())
    if (!snapshot || !STAT_META.every(({ key }) => Number.isFinite(snapshot[key]))) {
      throw new Error('今日数据格式有误')
    }
    return snapshot
  },
  {
    onSuccess: () => {
      todayReadTime.value = formatTimeOrdinary(new Date())
    },
  },
)

const statCards = computed(() => {
  const snapshot = todayData.value
  return STAT_META.map((meta) => ({
    ...meta,
    value: snapshot ? statNumber.format(snapshot[meta.key]) : '—',
  }))
})
const todayErrorMessage = computed(() =>
  todayData.value ? '刷新失败，当前显示上次读取结果。' : '今日数据加载失败，请刷新重试。',
)

// ==================== 待办与消息 ====================

/** 退款状态 1 = 待审批；只取总数，避免工作台加载整页数据。 */
const {
  data: refundTodoPage,
  loading: refundTodoLoading,
  refresh: refreshRefundTodo,
} = useRequest(() => getRefundPage({ refundStatus: 1, pageNo: 1, pageSize: 1 }), {
  formatResult: unwrapData<PageDTO<RefundApplyPageVO>>,
})

/** 优惠券状态 1 = 待发放；只取总数。 */
const {
  data: couponTodoPage,
  loading: couponTodoLoading,
  refresh: refreshCouponTodo,
} = useRequest(() => queryCouponByPage({ status: 1, pageNo: 1, pageSize: 1 }), {
  formatResult: unwrapData<PageDTO<CouponPageVO>>,
})

/** 当前管理员最近收到的 5 条消息。消息接口按当前登录用户过滤，不传 userId。 */
const {
  data: inboxPage,
  loading: inboxLoading,
  refresh: refreshInbox,
} = useRequest(() => getInboxPage({ pageNo: 1, pageSize: 5 }), {
  formatResult: unwrapData<PageDTO<InboxMessageVO>>,
})

const refundTodoCount = computed(() => refundTodoPage.value?.total ?? 0)
const couponTodoCount = computed(() => couponTodoPage.value?.total ?? 0)
const inboxMessages = computed<InboxMessageVO[]>(() => inboxPage.value?.list ?? [])
const todoLoading = computed(() => refundTodoLoading.value || couponTodoLoading.value)

function messageTime(value: unknown): string {
  return formatTimeOrdinary(value) ?? '--'
}

function openAdminPage(path: string): void {
  void router.push(path)
}

async function refreshTodos(): Promise<void> {
  await Promise.allSettled([refreshRefundTodo(), refreshCouponTodo()])
}

// ==================== 数据看板（近 15 天） ====================

/** 当前看板 tab 的下标（tab 配置见 `components/chart-options.ts` 的 `BOARD_TABS`） */
const boardTabIndex = ref(0)

const activeBoardTab = computed(() => BOARD_TABS[boardTabIndex.value] ?? BOARD_TABS[0])

// ==================== 课程榜单 TOP10 ====================

const {
  data: top10Data,
  loading: top10Loading,
  error: top10Error,
  refresh: refreshTop10,
} = useRequest(() => getTop10Data(), {
  formatResult: unwrapData<Top10DataVO>,
})
// 同样不传 `initialData`（原因见上）；后端 Redis 没数据时 `hot` / `hotSales` 是 null，
// 兜底在 `topList` 里做：`?? []` → 空表格 + 空图表，不白屏。

/** 榜单 tab：热门（后端按 `newStuNum` 降序）/ 热销（后端按 `orderAmount` 降序） */
const topTab = ref<'hot' | 'hotSales'>('hot')

/** 当前榜单的排序口径：与后端 `getTop10Data` 的两种排序一一对应 */
const topMetric = computed<RankMetric>(() => (topTab.value === 'hot' ? 'newStuNum' : 'orderAmount'))

const topList = computed<CourseInfo[]>(() => top10Data.value?.[topTab.value] ?? [])

/** 图表标题里的口径文案 */
const topMetricLabel = computed<string>(() => (topTab.value === 'hot' ? '学员数' : '实付金额'))

/** 两张图表跟着当前榜单走，口径与表格一致；没有数据时构造器返回 null，渲染空状态 */
const pieOption = computed(() => buildCategoryPieOption(topList.value, topMetric.value))
const rankOption = computed(() => buildCourseRankOption(topList.value, topMetric.value))
</script>

<template>
  <div>
    <!-- 今日数据 -->
    <section class="page-card" aria-label="今日数据">
      <div class="fx-sb fx-al-ct marg-bt-15">
        <span class="ft-16 ft-wt-600">今日数据</span>
        <span class="fx-al-ct ft-12 ft-cl-des">
          <el-button link type="primary" :loading="todayLoading" @click="refreshToday">
            刷新
          </el-button>
          <span v-if="todayReadTime" class="marg-lf-10">刷新于 {{ todayReadTime }}</span>
        </span>
      </div>

      <el-alert
        v-if="todayError && !todayLoading"
        class="marg-bt-15"
        type="warning"
        show-icon
        :closable="false"
        :title="todayErrorMessage"
      />

      <div v-loading="todayLoading" class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div
          v-for="card in statCards"
          :key="card.label"
          class="fx-al-ct rounded-4px bg-surface-5 p-4"
        >
          <span
            class="mr-15px inline-block h-36px w-4px rounded-2px"
            :style="{ backgroundColor: card.color }"
          />
          <div>
            <div class="ft-18 ft-wt-600">
              <span>{{ card.value }}</span>
              <span class="ft-12 ft-cl-des marg-lf-10">{{ card.unit }}</span>
            </div>
            <div class="ft-14 ft-cl-2">{{ card.label }}</div>
          </div>
        </div>
      </div>
    </section>

    <!-- 待办与消息：全部来自后端；接口失败或暂时没有数据时明确显示空状态。 -->
    <div class="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
      <div class="page-card">
        <div class="fx-sb fx-al-ct marg-bt-15">
          <span class="ft-16 ft-wt-600">待办事项</span>
          <el-button link type="primary" :loading="todoLoading" @click="refreshTodos">
            刷新
          </el-button>
        </div>
        <div v-loading="todoLoading" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            class="todo-card flex flex-col items-start rounded-6px bg-surface p-16px text-left"
            @click="openAdminPage('/refund')"
          >
            <span class="text-14px text-ink-2">退款待审批</span>
            <strong class="mt-8px text-28px leading-none text-main">{{ refundTodoCount }}</strong>
            <span class="mt-12px text-12px text-main">查看退款列表 →</span>
          </button>
          <button
            type="button"
            class="todo-card flex flex-col items-start rounded-6px bg-surface p-16px text-left"
            @click="openAdminPage('/marketing/index')"
          >
            <span class="text-14px text-ink-2">优惠券待发布</span>
            <strong class="mt-8px text-28px leading-none text-main">{{ couponTodoCount }}</strong>
            <span class="mt-12px text-12px text-main">查看优惠券 →</span>
          </button>
        </div>
      </div>

      <div class="page-card">
        <div class="fx-sb fx-al-ct marg-bt-15">
          <span class="ft-16 ft-wt-600">消息动态</span>
          <el-button link type="primary" :loading="inboxLoading" @click="refreshInbox">
            刷新
          </el-button>
        </div>
        <div v-loading="inboxLoading">
          <el-empty
            v-if="!inboxLoading && !inboxMessages.length"
            description="暂无消息"
            :image-size="70"
          />
          <ul v-else class="m-0 list-none p-0">
            <li v-for="message in inboxMessages" :key="message.id" class="message-list__item">
              <div class="flex items-center gap-8px text-14px text-ink-2">
                <span class="font-600 text-main">{{ message.senderName || '系统' }}</span>
                <span>{{ message.title || '未命名消息' }}</span>
                <span class="ml-auto text-12px text-ink-3">{{
                  messageTime(message.createTime)
                }}</span>
              </div>
              <div class="mt-6px truncate text-12px text-ink-3">
                {{ message.content || '暂无内容' }}
              </div>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <!-- 数据看板（近15天）：tab 与老项目一致，图表合并成一个 -->
    <section class="page-card" aria-label="数据看板">
      <div class="fx-sb marg-bt-15">
        <span class="ft-16 ft-wt-600">数据看板（近15天）</span>
      </div>
      <el-tabs v-model="boardTabIndex">
        <el-tab-pane
          v-for="(tab, index) in BOARD_TABS"
          :key="tab.id"
          :label="tab.name"
          :name="index"
        />
      </el-tabs>
      <!-- key 换成 tab id：切 tab 时重建图表，避免上一个 tab 的柱子被合并进来 -->
      <BoardChart :key="activeBoardTab.id" :tab="activeBoardTab" height="380px" />
    </section>

    <!-- 课程榜单 TOP10 -->
    <section class="page-card" aria-label="课程榜单TOP10">
      <div class="fx-sb fx-al-ct marg-bt-15">
        <span class="ft-16 ft-wt-600">课程榜单TOP10</span>
        <el-button link type="primary" :loading="top10Loading" @click="refreshTop10">
          刷新榜单
        </el-button>
      </div>
      <el-tabs v-model="topTab">
        <el-tab-pane label="累计热门课程" name="hot" />
        <el-tab-pane label="累计热销课程" name="hotSales" />
      </el-tabs>
      <el-alert
        v-if="top10Error && !top10Loading"
        class="mb-12px"
        :title="top10Data ? '刷新失败，当前显示上次读取结果。' : '课程榜单加载失败，请刷新重试。'"
        type="warning"
        :closable="false"
        show-icon
      />

      <el-table
        v-if="top10Data || !top10Error"
        v-loading="top10Loading"
        :data="topList"
        border
        stripe
      >
        <!-- 老项目的"排名"是 10 张 base64 图片，这里用序号列 -->
        <el-table-column type="index" label="排名" width="80" align="center" />
        <el-table-column label="课程分类" prop="category" min-width="220" show-overflow-tooltip />
        <el-table-column label="课程名称" prop="name" min-width="250" show-overflow-tooltip />
        <el-table-column label="学员数（人）" prop="newStuNum" min-width="122" align="center" />
        <el-table-column label="实付金额（元）" prop="orderAmount" min-width="125" align="center">
          <!-- 后端给的是**分**，除 100 展示（与老项目 (orderAmount/100).toFixed(2) 一致） -->
          <template #default="{ row }">{{ decimalsReplenish(row.orderAmount) }}</template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无榜单数据" :image-size="80" />
        </template>
      </el-table>

      <!-- 两张图表跟着榜单走；`loading` 透给容器渲染图表骨架（先闪「暂无数据」再出图是最常见的假空态） -->
      <div v-if="top10Data || !top10Error" class="mt-15px grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div>
          <div class="ft-14 ft-cl-2 marg-bt-10">榜单课程分类占比（{{ topMetricLabel }}）</div>
          <EchartsBox
            :option="pieOption"
            :loading="top10Loading"
            height="320px"
            empty-text="暂无分类数据"
          />
        </div>
        <div>
          <div class="ft-14 ft-cl-2 marg-bt-10">课程TOP10（{{ topMetricLabel }}）</div>
          <EchartsBox
            :option="rankOption"
            :loading="top10Loading"
            height="320px"
            empty-text="暂无课程数据"
          />
        </div>
      </div>
    </section>
  </div>
</template>

<style lang="scss" scoped>
.todo-card {
  border: 1px solid var(--color-background2);
  cursor: pointer;
  transition:
    border-color 0.2s,
    box-shadow 0.2s;

  &:hover {
    border-color: var(--color-main);
    box-shadow: 0 2px 8px rgb(32 128 247 / 12%);
  }
}

.message-list__item {
  padding: 10px 0;
  border-bottom: 1px solid var(--color-background2);

  &:first-child {
    padding-top: 0;
  }

  &:last-child {
    padding-bottom: 0;
    border-bottom: 0;
  }
}
</style>
