/**
 * 工作台图表的 ECharts 配置构造器（**纯函数**，不碰 DOM、不发请求）。
 *
 * 为什么单独一个文件：
 *   1. `echarts/core` 只导出 `ComposeOption`，不带全量的 `EChartsOption`；
 *      按需注册的图表/组件（见 `src/main.ts` 的 `echarts.use([...])`）必须在这里显式组合，
 *      否则 `setOption` 的参数在 vue-tsc 下一路是 `any`；
 *   2. 「初始化 / resize / dispose / 空状态」是组件的事，「画什么」是这里的事，
 *      混在一个组件里既不好读也没法复用（看板 4 个 tab 只有一份配置差异）。
 *
 * **所有构造器在没有可用数据时返回 `null`**，由 `EchartsBox` 换成 `el-empty`。
 * 为什么把"空"判得这么细：`GET /data/v2/data/board` 即使 Redis 里什么都没有，
 * 也会返回完整的 `xAxis` + `yAxis` + `series`（只是每条 `series[i].data === []`），
 * 只判 `series.length` 就会画出"只有坐标轴、没有柱子"的空画布 —— 那正是老项目的样子。
 */
import type { BarSeriesOption, LineSeriesOption, PieSeriesOption } from 'echarts/charts'
import type {
  GridComponentOption,
  LegendComponentOption,
  TitleComponentOption,
  TooltipComponentOption,
} from 'echarts/components'
import type { ComposeOption } from 'echarts/core'

import type { CourseInfo, EchartsVO } from '@/api/data'

/** 工作台用到的 option 联合类型（与 `src/main.ts` 里注册的图表/组件严格一一对应） */
export type ChartOption = ComposeOption<
  | BarSeriesOption
  | LineSeriesOption
  | PieSeriesOption
  | TitleComponentOption
  | TooltipComponentOption
  | GridComponentOption
  | LegendComponentOption
>

/**
 * tooltip 里显示数值。
 *
 * ECharts 的 `value` 类型是 `string | number | Date | 字典 | 数组`（因为一套类型要覆盖所有图表），
 * 直接塞进模板字符串会得到 `[object Object]`（lint 的 `typescript/no-base-to-string` 也会报错）。
 * 这里只认 string / number，其余一律显示 `-` —— tooltip 是给人看的，宁缺毋滥。
 */
function toTooltipText(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '-'
  return '-'
}

/** 指标的展示元数据 */
export interface MetricMeta {
  /** 中文名（后端 `DataTypeEnum.name` 原文） */
  label: string
  /** 单位（后端 `DataTypeEnum.unit` 原文） */
  unit: string
  /** 系列类型（后端 `DataTypeEnum.axisType` 原文，老项目四个图表组件也按这个画） */
  seriesType: 'bar' | 'line'
}

/** 指标字典：逐条对齐后端 `tj-data` 的 `DataTypeEnum`，**不要在这里造新的口径** */
export const METRIC_META: Record<number, MetricMeta> = {
  1: { label: '访问量', unit: '次', seriesType: 'bar' },
  2: { label: '订单金额', unit: '元', seriesType: 'bar' },
  3: { label: '订单笔数', unit: '笔', seriesType: 'line' },
  4: { label: '新增学员', unit: '人', seriesType: 'line' },
  5: { label: '客单价', unit: '元', seriesType: 'bar' },
  6: { label: '学员总数', unit: '人', seriesType: 'bar' },
  7: { label: '日活用户', unit: '个', seriesType: 'bar' },
  8: { label: '访客数', unit: '个', seriesType: 'bar' },
  9: { label: '购买量', unit: '笔', seriesType: 'line' },
}

/** 系列配色：沿用老项目组件里写死的颜色，迁移前后观感一致 */
const SERIES_COLORS = ['#FF734F', '#FFB057', '#2080f7', '#27ba9b'] as const

const AXIS_LABEL_COLOR = '#19232b'
const AXIS_NAME_COLOR = '#7c7c8a'
const SPLIT_LINE_COLOR = '#eef0f4'

/**
 * 只有有限数才交给 ECharts。
 * 空数据时后端的 `AxisVO.max/min/interval` 可能是 null，直接传进去 ECharts 会画出错乱的轴。
 */
function finiteOrUndefined(value: number | null | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/** 看板一个 tab 里的指标绑定（对应老项目各子组件写死的 `yAxisIndex` / `selectedData`） */
export interface BoardMetricBinding {
  /** `DataTypeEnum` 的枚举值 */
  type: number
  /** 绑哪根 y 轴：0 左轴 / 1 右轴 */
  axisIndex: 0 | 1
  /**
   * 图例默认是否选中（老项目 `selectedData` 的初值）。
   * 只影响初始可见性，用户仍可在图例上自由切换 —— 老项目"最多同时选 2 个"的点击规则不再复刻。
   */
  selected?: boolean
  /** 与同轴的第一条系列**叠加**显示（老项目 `客单价` 用 `barGap: '-100%'` 和订单金额叠着看） */
  overlay?: boolean
}

/** 一个看板 tab 的完整配置 */
export interface BoardTabConfig {
  id: number
  /** tab 名（老项目 `main/index.vue` 的 `tableBar`） */
  name: string
  /** 请求参数 `types`：顺序即后端 `series` / `yAxis` 的顺序 */
  types: string
  /** 左右两根 y 轴的名字（老项目各组件写死或取后端系列名的口径） */
  axisNames: [string, string]
  metrics: BoardMetricBinding[]
}

/**
 * 数据看板 4 个 tab（老项目 `coreChart` / `flowStatistics` / `userStatistics` / `tranSaction`）。
 *
 * 写成 4 元组是有意的：`BOARD_TABS[0]` 永远是 `BoardTabConfig`，不用在页面里写非空断言。
 */
export const BOARD_TABS: [BoardTabConfig, BoardTabConfig, BoardTabConfig, BoardTabConfig] = [
  {
    id: 1,
    name: '核心指标',
    types: '2,3,4,1',
    axisNames: ['订单金额（元）', '订单笔数（笔）'],
    metrics: [
      { type: 2, axisIndex: 0, selected: true },
      { type: 3, axisIndex: 1, selected: true },
      { type: 4, axisIndex: 1 },
      { type: 1, axisIndex: 1 },
    ],
  },
  {
    id: 2,
    name: '交易统计',
    types: '2,3,5',
    axisNames: ['金额（元）', '笔数（笔）'],
    metrics: [
      { type: 2, axisIndex: 0 },
      { type: 3, axisIndex: 1 },
      { type: 5, axisIndex: 1, overlay: true },
    ],
  },
  {
    id: 3,
    name: '用户统计',
    types: '6,4,7',
    axisNames: ['学员总数（人）', '新增学员（人）'],
    metrics: [
      { type: 6, axisIndex: 0 },
      { type: 4, axisIndex: 1 },
      { type: 7, axisIndex: 1 },
    ],
  },
  {
    id: 4,
    name: '流量统计',
    types: '8,9',
    axisNames: ['访客数（人）', '购买量（笔）'],
    metrics: [
      { type: 8, axisIndex: 0 },
      { type: 9, axisIndex: 1 },
    ],
  },
]

/**
 * 组装「近 15 天」看板图（柱线混合 + 双 y 轴 + 均值 markLine）。
 *
 * @param board 后端 `EchartsVO`；`series[i].data` 全为空时返回 `null`（页面渲染空状态）
 * @param tab 当前 tab 的配置（决定 axisIndex / 系列类型 / 图例默认选中）
 */
export function buildBoardOption(board: EchartsVO, tab: BoardTabConfig): ChartOption | null {
  // 类目轴恒为单元素（`AxisVO.last15Day()`）；老项目按 series 下标去取 xAxis 是错的，会取到 undefined
  const categories = (board.xAxis?.[0]?.data ?? []).map((item) => String(item))
  const seriesList = board.series ?? []
  const axisList = board.yAxis ?? []

  const series: (BarSeriesOption | LineSeriesOption)[] = []
  const legendData: string[] = []
  const legendSelected: Record<string, boolean> = {}
  /** tooltip 里要展示的峰值/谷值/单位：下标 = **渲染出来的**系列下标，和 ECharts 的 `seriesIndex` 对齐 */
  const peaks: string[] = []
  const valleys: string[] = []
  const units: string[] = []

  tab.metrics.forEach((binding, index) => {
    // 后端按请求的 types 顺序返回，所以用同一个下标配对；少给一条就直接跳过，不画空线
    const raw = seriesList[index]
    const points = (raw?.data ?? []).map((value) =>
      typeof value === 'number' && Number.isFinite(value) ? value : null,
    )
    if (!raw || points.length === 0) return

    const meta = METRIC_META[binding.type]
    const name = raw.name?.trim() || meta?.label || `指标${binding.type}`
    const color = SERIES_COLORS[series.length % SERIES_COLORS.length] ?? SERIES_COLORS[0]
    const average = finiteOrUndefined(axisList[index]?.average)

    legendData.push(name)
    if (binding.selected === false) legendSelected[name] = false
    peaks.push(raw.max ?? '')
    valleys.push(raw.min ?? '')
    units.push(meta?.unit ?? '')

    // 老项目把后端给的均值画成一条 markLine（label 直接显示均值）
    const markLine: BarSeriesOption['markLine'] =
      average === undefined
        ? undefined
        : {
            silent: true,
            symbol: 'none',
            data: [
              {
                yAxis: average,
                label: { position: 'insideEndTop', formatter: `均值 ${average}` },
              },
            ],
          }

    if (meta?.seriesType === 'line') {
      series.push({
        name,
        type: 'line',
        yAxisIndex: binding.axisIndex,
        data: points,
        itemStyle: { color },
        markLine,
        legendHoverLink: false,
      })
    } else {
      series.push({
        name,
        type: 'bar',
        yAxisIndex: binding.axisIndex,
        data: points,
        barWidth: 16,
        // 客单价与订单金额叠在同一根轴上对比（老项目 barGap: '-100%'）
        barGap: binding.overlay ? '-100%' : undefined,
        itemStyle: { borderRadius: [8, 8, 0, 0], color },
        markLine,
        legendHoverLink: false,
      })
    }
  })

  // 一条系列都没有 = Redis 里没有数据：交给页面渲染 el-empty，别画空坐标系
  if (series.length === 0) return null

  const yAxis = tab.axisNames.map((name, index) => {
    const axis = axisList[index]
    return {
      type: 'value' as const,
      name,
      // 双轴必须显式指定左右：不指定时两根轴会叠在同一边
      position: index === 0 ? ('left' as const) : ('right' as const),
      nameTextStyle: { color: AXIS_NAME_COLOR, padding: [0, 0, 0, index === 0 ? 24 : 0] },
      min: finiteOrUndefined(axis?.min),
      max: finiteOrUndefined(axis?.max),
      interval: finiteOrUndefined(axis?.interval),
      axisLabel: { color: AXIS_LABEL_COLOR },
      splitLine: { lineStyle: { color: SPLIT_LINE_COLOR } },
    }
  })

  const tooltip: TooltipComponentOption = {
    trigger: 'axis',
    axisPointer: { type: 'line' },
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderColor: '#e5e5e5',
    textStyle: { color: AXIS_LABEL_COLOR, fontSize: 12 },
    // 老项目的 tooltip 是一段手写 HTML（还依赖 lodash 取峰值/谷值）；这里保留信息量、去掉 HTML 拼接
    formatter: (params) => {
      const list = Array.isArray(params) ? params : [params]
      const first = list[0]
      if (!first) return ''
      const rows = list.map((item) => {
        const marker = typeof item.marker === 'string' ? item.marker : ''
        const value = Array.isArray(item.value) ? item.value[item.value.length - 1] : item.value
        const index = item.seriesIndex ?? -1
        const peak = peaks[index]
        const valley = valleys[index]
        const line = `${marker}${item.seriesName ?? ''}：${toTooltipText(value)}${units[index] ?? ''}`
        return `${line}<br/>峰值 ${toTooltipText(peak)}　谷值 ${toTooltipText(valley)}`
      })
      return `${first.name}<br/>${rows.join('<br/>')}`
    },
  }

  return {
    tooltip,
    legend: {
      top: 0,
      itemGap: 30,
      data: legendData,
      selected: legendSelected,
      selectedMode: 'multiple',
    },
    grid: { left: 8, right: 8, top: 64, bottom: 8, containLabel: true },
    xAxis: {
      type: 'category',
      data: categories,
      boundaryGap: true,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: '#e5e5e5' } },
      axisLabel: { color: AXIS_LABEL_COLOR },
    },
    yAxis,
    series,
  }
}

/** top10 榜单的排序口径：热门看新增学员 / 热销看课程金额 */
export type RankMetric = 'newStuNum' | 'orderAmount'

/** 取一个榜单行的排序值：课程金额是**分**，除 100 变成元（与老项目 `(orderAmount/100)` 一致） */
function metricValue(row: CourseInfo, metric: RankMetric): number {
  if (metric === 'orderAmount') {
    const fen = row.orderAmount
    return typeof fen === 'number' && Number.isFinite(fen) ? Number((fen / 100).toFixed(2)) : 0
  }
  const num = row.newStuNum
  return typeof num === 'number' && Number.isFinite(num) ? num : 0
}

/** 榜单口径对应的单位（并排两个图表的标题/tooltip 都用它） */
export function metricUnit(metric: RankMetric): string {
  return metric === 'orderAmount' ? '元' : '人'
}

/**
 * 组装「课程分类占比」饼图（老项目右栏那个写死关键词的 TOP10 位置，换成真实数据的图表）。
 *
 * @param list 当前榜单行（`hot` / `hotSales`）
 * @param metric 聚合口径；全为 0（或没有行）时返回 `null`
 */
export function buildCategoryPieOption(list: CourseInfo[], metric: RankMetric): ChartOption | null {
  const total = new Map<string, number>()
  for (const row of list) {
    const key = row.category?.trim() || '未分类'
    total.set(key, (total.get(key) ?? 0) + metricValue(row, metric))
  }

  const data = [...total.entries()]
    .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)

  if (data.length === 0) return null

  const unit = metricUnit(metric)
  const seriesName = metric === 'orderAmount' ? '课程金额' : '新增学员'

  return {
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(255, 255, 255, 0.96)',
      borderColor: '#e5e5e5',
      textStyle: { color: AXIS_LABEL_COLOR, fontSize: 12 },
      formatter: `{b}<br/>${seriesName}：{c} ${unit}（{d}%）`,
    },
    legend: { type: 'scroll', bottom: 0, textStyle: { color: AXIS_NAME_COLOR } },
    series: [
      {
        name: seriesName,
        type: 'pie',
        radius: ['42%', '66%'],
        center: ['50%', '46%'],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 4 },
        label: { color: AXIS_LABEL_COLOR, formatter: '{b} {d}%' },
        data,
      },
    ],
  }
}

/**
 * 组装「课程 TOP10」横向柱状图（替代老项目写死的「关键词TOP10」：那十行是源码里的常量，没有接口）。
 *
 * @param list 当前榜单行
 * @param metric 排序口径；没有正数（或没有行）时返回 `null`
 */
export function buildCourseRankOption(list: CourseInfo[], metric: RankMetric): ChartOption | null {
  const rows = list
    .map((row) => ({ name: row.name?.trim() || '未命名课程', value: metricValue(row, metric) }))
    .filter((row) => row.value > 0)
    // 横向柱状图的类目轴自下而上画：升序排列才能让最大值出现在最上面
    .sort((a, b) => a.value - b.value)
    .slice(-10)

  if (rows.length === 0) return null

  const unit = metricUnit(metric)

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: 'rgba(255, 255, 255, 0.96)',
      borderColor: '#e5e5e5',
      textStyle: { color: AXIS_LABEL_COLOR, fontSize: 12 },
      formatter: `{b}<br/>{c} ${unit}`,
    },
    grid: { left: 8, right: 56, top: 16, bottom: 8, containLabel: true },
    xAxis: {
      type: 'value',
      axisLabel: { color: AXIS_LABEL_COLOR },
      splitLine: { lineStyle: { color: SPLIT_LINE_COLOR } },
    },
    yAxis: {
      type: 'category',
      data: rows.map((row) => row.name),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: '#e5e5e5' } },
      axisLabel: { color: AXIS_LABEL_COLOR, width: 120, overflow: 'truncate' },
    },
    series: [
      {
        name: metric === 'orderAmount' ? '课程金额' : '新增学员',
        type: 'bar',
        barWidth: 12,
        data: rows.map((row) => row.value),
        itemStyle: { color: '#FF734F', borderRadius: [0, 6, 6, 0] },
        label: { show: true, position: 'right', color: AXIS_NAME_COLOR, formatter: `{c} ${unit}` },
      },
    ],
  }
}
