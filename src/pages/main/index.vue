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
 *
 * ⚠️ 这个页面的空数据是**常态**：`tj-data` 的三个 GET 是纯 Redis 读、仓库里没有写入方
 * （见 `src/api/data.ts` 文件头），所以每张卡片、每张图都必须能优雅降级。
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
import { formatTimeOrdinary, lastFullHour } from '@/utils/datetime'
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

/**
 * 今日四项 KPI 的展示元数据。
 *
 * 字段名与单位都照抄后端 `TodayDataVO` 的 `@Schema` 说明（访问量 **万次** / 订单金额 **万元**），
 * 页面只负责展示，不做任何换算 —— 换算口径一旦和统计任务不一致，数字就是对不上的。
 * 颜色沿用老项目四张卡片图标的配色。
 */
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

const {
  data: todayData,
  loading: todayLoading,
  refresh: refreshToday,
} = useRequest(() => getTodayData(), {
  // 显式实例化泛型：打断 options → onError → mutate → 返回类型的循环推断（见 docs/migration-conventions.md §4）
  formatResult: unwrapData<TodayDataVO>,
})
// ⚠️ 这里**不能**写 `initialData`：vue-hooks-plus 2.x 把它按**服务端原始返回**（`ApiResponse<TodayDataVO>`）
// 声明，而不是按 formatResult 之后的数据声明（源码里就是 `state.data = initialData` 原样赋值），写了必定 TS2769。
// 兜底放在下面的 `hasTodayData` / `statCards` 里：请求失败时 data 是 undefined，卡片显示 `--`。

/** 更新时间：取「上一个整点」（口径搬进 `@/utils/datetime` 的 `lastFullHour`），格式 `YYYY.MM.DD HH:mm:ss` */
function formatUpdateTime(): string {
  return formatTimeOrdinary(lastFullHour().toDate()) ?? '-'
}

const updateTime = ref<string>(formatUpdateTime())

// ==================== 待办与消息 ====================

/** 退款状态 1 = 待审批；只取总数，避免工作台加载整页数据。 */
const {
  data: refundTodoPage,
  loading: refundTodoLoading,
  refresh: refreshRefundTodo,
} = useRequest(
  () => getRefundPage({ refundStatus: 1, pageNo: 1, pageSize: 1 }),
  { formatResult: unwrapData<PageDTO<RefundApplyPageVO>> },
)

/** 优惠券状态 1 = 待发放；只取总数。 */
const {
  data: couponTodoPage,
  loading: couponTodoLoading,
  refresh: refreshCouponTodo,
} = useRequest(
  () => queryCouponByPage({ status: 1, pageNo: 1, pageSize: 1 }),
  { formatResult: unwrapData<PageDTO<CouponPageVO>> },
)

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
const todoLoading = computed(
  () => refundTodoLoading.value || couponTodoLoading.value,
)

function messageTime(value: unknown): string {
  return formatTimeOrdinary(value) ?? '--'
}

function openAdminPage(path: string): void {
  void router.push(path)
}

/** 四项全为空 = 后端统计任务还没写入（不是"加载中"），给一条说明而不是让四张卡片都显示 0 */
const hasTodayData = computed<boolean>(() =>
  STAT_META.some((meta) => typeof todayData.value?.[meta.key] === 'number'),
)

/** 卡片展示值：字段为 null 时显示 `--`，绝不编一个 0 出来 */
const statCards = computed(() =>
  STAT_META.map((meta) => {
    const value = todayData.value?.[meta.key]
    return {
      label: meta.label,
      unit: meta.unit,
      color: meta.color,
      value: typeof value === 'number' ? String(value) : '--',
    }
  }),
)

/** 刷新：老项目只重算时间字符串，这里顺手把数据也重新拉一次（失败提示由 axios 拦截器统一负责） */
async function handleRefresh(): Promise<void> {
  updateTime.value = formatUpdateTime()
  try {
    await Promise.allSettled([refreshToday(), refreshRefundTodo(), refreshCouponTodo(), refreshInbox()])
  } catch {
    // 拦截器已弹过错误，这里只保证不把 rejection 抛到控制台
  }
}

// ==================== 数据看板（近 15 天） ====================

/** 当前看板 tab 的下标（tab 配置见 `components/chart-options.ts` 的 `BOARD_TABS`） */
const boardTabIndex = ref(0)

const activeBoardTab = computed(() => BOARD_TABS[boardTabIndex.value] ?? BOARD_TABS[0])

// ==================== 课程榜单 TOP10 ====================

const { data: top10Data, loading: top10Loading } = useRequest(() => getTop10Data(), {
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
const topMetricLabel = computed<string>(() => (topTab.value === 'hot' ? '新增学员' : '课程金额'))

/** 两张图表跟着当前榜单走，口径与表格一致；没有数据时构造器返回 null，渲染空状态 */
const pieOption = computed(() => buildCategoryPieOption(topList.value, topMetric.value))
const rankOption = computed(() => buildCourseRankOption(topList.value, topMetric.value))
</script>

<template>
  <div>
    <!-- 今日数据 -->
    <div class="page-card">
      <div class="fx-sb fx-al-ct marg-bt-15">
        <span class="ft-16 ft-wt-600">今日数据</span>
        <span class="fx-al-ct ft-12 ft-cl-des">
          <el-button link type="primary" :loading="todayLoading" @click="handleRefresh">
            刷新
          </el-button>
          <span>更新时间：{{ updateTime }}</span>
        </span>
      </div>

      <!-- 空数据说明：接口本身是 200，只是没有写入方，不当成错误提示 -->
      <el-alert
        v-if="!hasTodayData"
        class="marg-bt-15"
        type="info"
        show-icon
        :closable="false"
        title="暂无数据"
        description="后端统计任务未接入：/data/v2/data/today 直接读 Redis（DATA:TODAY:0），仓库里没有写入方，所以四项指标暂为空。"
      />

      <div v-loading="todayLoading" class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div
          v-for="card in statCards"
          :key="card.label"
          class="fx-al-ct rounded-4px bg-surface-5 p-4"
        >
          <span class="stat-bar marg-rt-15" :style="{ backgroundColor: card.color }" />
          <div>
            <div class="ft-18 ft-wt-600">
              {{ card.value }}
              <span class="ft-12 ft-cl-des marg-lf-10">{{ card.unit }}</span>
            </div>
            <div class="ft-14 ft-cl-2">{{ card.label }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 待办与消息：全部来自后端；接口失败或暂时没有数据时明确显示空状态。 -->
    <div class="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
      <div class="page-card">
        <div class="fx-sb fx-al-ct marg-bt-15">
          <span class="ft-16 ft-wt-600">待办事项</span>
          <el-button link type="primary" :loading="todoLoading" @click="handleRefresh">
            刷新
          </el-button>
        </div>
        <div v-loading="todoLoading" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            class="todo-card"
            @click="openAdminPage('/refund')"
          >
            <span class="todo-card__label">退款待审批</span>
            <strong class="todo-card__count">{{ refundTodoCount }}</strong>
            <span class="todo-card__action">查看退款列表 →</span>
          </button>
          <button
            type="button"
            class="todo-card"
            @click="openAdminPage('/marketing/index')"
          >
            <span class="todo-card__label">优惠券待发布</span>
            <strong class="todo-card__count">{{ couponTodoCount }}</strong>
            <span class="todo-card__action">查看优惠券 →</span>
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
          <el-empty v-if="!inboxLoading && !inboxMessages.length" description="暂无消息" :image-size="70" />
          <ul v-else class="message-list">
            <li v-for="message in inboxMessages" :key="message.id" class="message-list__item">
              <div class="message-list__title">
                <span class="message-list__sender">{{ message.senderName || '系统' }}</span>
                <span>{{ message.title || '未命名消息' }}</span>
                <span class="message-list__time">{{ messageTime(message.createTime) }}</span>
              </div>
              <div class="message-list__content">{{ message.content || '暂无内容' }}</div>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <!-- 数据看板（近15天）：tab 与老项目一致，图表合并成一个 -->
    <div class="page-card">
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
    </div>

    <!-- 课程榜单 TOP10 -->
    <div class="page-card">
      <div class="fx-sb fx-al-ct marg-bt-15">
        <span class="ft-16 ft-wt-600">课程榜单TOP10</span>
        <span class="ft-12 ft-cl-des">
          数据来源 GET /data/v2/data/top10；行内没有 courseId，所以不提供跳转课程详情
        </span>
      </div>
      <el-tabs v-model="topTab">
        <el-tab-pane label="上周热门课程TOP10" name="hot" />
        <el-tab-pane label="上周热销课程TOP10" name="hotSales" />
      </el-tabs>

      <el-table v-loading="top10Loading" :data="topList" border stripe>
        <!-- 老项目的"排名"是 10 张 base64 图片，这里用序号列 -->
        <el-table-column type="index" label="排名" width="80" align="center" />
        <el-table-column label="课程分类" prop="category" min-width="220" show-overflow-tooltip />
        <el-table-column label="课程名称" prop="name" min-width="250" show-overflow-tooltip />
        <el-table-column label="新增学员（人）" prop="newStuNum" min-width="122" align="center" />
        <el-table-column label="课程金额（元）" prop="orderAmount" min-width="125" align="center">
          <!-- 后端给的是**分**，除 100 展示（与老项目 (orderAmount/100).toFixed(2) 一致） -->
          <template #default="{ row }">{{ decimalsReplenish(row.orderAmount) }}</template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无榜单数据" :image-size="80" />
        </template>
      </el-table>

      <!-- 两张图表跟着榜单走；`loading` 透给容器渲染图表骨架（先闪「暂无数据」再出图是最常见的假空态） -->
      <div class="mt-15px grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div>
          <div class="ft-14 ft-cl-2 marg-bt-10">课程分类占比（{{ topMetricLabel }}）</div>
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
    </div>
  </div>
</template>

<style lang="scss" scoped>
/* 卡片左侧的色条：四张 KPI 卡片靠它区分（老项目用的是四张 png 图标，新项目没有这些资源） */
.stat-bar {
  display: inline-block;
  width: 4px;
  height: 36px;
  border-radius: 2px;
}

.todo-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 16px;
  text-align: left;
  background: var(--color-background1);
  border: 1px solid var(--color-background2);
  border-radius: 6px;
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;

  &:hover {
    border-color: var(--color-main);
    box-shadow: 0 2px 8px rgb(32 128 247 / 12%);
  }
}

.todo-card__label {
  color: var(--color-font2);
  font-size: 14px;
}

.todo-card__count {
  margin-top: 8px;
  color: var(--color-main);
  font-size: 28px;
  line-height: 1;
}

.todo-card__action {
  margin-top: 12px;
  color: var(--color-main);
  font-size: 12px;
}

.message-list {
  margin: 0;
  padding: 0;
  list-style: none;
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

.message-list__title {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--color-font2);
  font-size: 14px;
}

.message-list__sender {
  color: var(--color-main);
  font-weight: 600;
}

.message-list__time {
  margin-left: auto;
  color: var(--color-font9);
  font-size: 12px;
}

.message-list__content {
  margin-top: 6px;
  overflow: hidden;
  color: var(--color-font9);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
