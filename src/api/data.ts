/** 工作台的今日数据、近 15 天看板和课程榜单接口。 */
import { DATA_API_PREFIX } from '@/api/prefix'
import type { ApiResponse } from '@/api/types'
import request from '@/utils/request'

/** 今日四项指标。当天无记录的指标返回 0。 */
export interface TodayDataVO {
  /** 今日访问量，单位：万次。 */
  visits: number
  /** 今日订单金额，**单位：万元** */
  orderAmount: number
  /** 今日订单笔数（笔） */
  orderNum: number
  /** 今日新增学员数（人） */
  stuNewNum: number
}

/** `AxisVO`：看板的一根坐标轴 */
export interface AxisVO {
  /** `value`（数值轴）/ `category`（类目轴） */
  type?: string
  /** 最大值（数值轴上带单位换算后的量纲，直接可用） */
  max?: number
  /** 最小值 */
  min?: number
  /** 平均值（不带单位），老项目用它画 `markLine`；空数据时可能为 0 */
  average?: number
  /** 轴数据：类目轴是「近 15 天」的日期字符串，数值轴为空 */
  data?: unknown[]
  /** 刻度间隔 */
  interval?: number
}

/** `SerierVO`：看板的一条指标线（顺序与请求的 `types` 一一对应） */
export interface SerierVO {
  /** 系列名，后端是 `DataTypeEnum.nameWithUnit()`，例如 `订单金额 (元)` */
  name?: string
  /** `bar` / `line`（后端 `axisType`），前端按自己的配置画，不用它兜底 */
  type?: string
  /** 最近 15 天（含今天）。无活动为 0，尚未启用的采集日期为 null。 */
  data?: unknown[]
  /** 峰值，**字符串且带单位**（例如 `1200.0元`），老项目 tooltip 直接展示 */
  max?: string
  /** 谷值，同上 */
  min?: string
}

/** `EchartsVO`：后端直接产出 ECharts 结构（一根类目轴 + 每个 type 一根 y 轴/一条系列） */
export interface EchartsVO {
  /** 一根日期类目轴，按业务日从早到晚排列。 */
  xAxis?: AxisVO[]
  /** 与请求的 `types` 顺序一一对应（`yAxis[i]` 配 `series[i]`） */
  yAxis?: AxisVO[]
  /** 与请求的 `types` 顺序一一对应 */
  series?: SerierVO[]
}

interface BoardPayload extends EchartsVO {
  XAxis?: AxisVO[]
  YAxis?: AxisVO[]
}

/** `CourseInfo`：top10 榜单行 */
export interface CourseInfo {
  category?: string
  name?: string
  /** 累计购课或报名的去重学员数。 */
  newStuNum?: number
  /**
   * 课程金额，**单位：分**（与老项目 `(orderAmount/100).toFixed(2)` 口径一致，
   * 展示用 `@/utils/format` 的 `decimalsReplenish`）。
   */
  orderAmount?: number
}

/** 累计热门和累计热销各取前 10。 */
export interface Top10DataVO {
  hot?: CourseInfo[]
  hotSales?: CourseInfo[]
}

/** `GET /data/v2/data/board` 的查询参数 */
export interface BoardQuery {
  /**
   * 指标类型，**逗号分隔**（后端 `DataTypeEnum`：1 访问量 / 2 订单金额 / 3 订单笔数 / 4 新增学员 /
   * 5 客单价 / 6 学员总数 / 7 日活用户 / 8 访客数 / 9 购买量）。
   *
   * 后端签名是 `List<Integer>`：必须用 `types=2,3,5` 这种形式（Spring 按逗号切成集合）。
   * 传数组会被 axios 序列化成 `types[]=2&types[]=3`，Spring 认不出来，结果是"轴回来了、系列是空的"。
   */
  types: string
}

/** 今日四项指标（`GET /data/v2/data/today`，仅管理端）。 */
export function getTodayData(): Promise<ApiResponse<TodayDataVO>> {
  return request.get(`${DATA_API_PREFIX}/v2/data/today`)
}

/** 近 15 天数据看板（`GET /data/v2/data/board?types=2,3,5`，admin-only） */
export async function getBoardData(params: BoardQuery): Promise<ApiResponse<EchartsVO>> {
  const result: ApiResponse<BoardPayload> = await request.get(`${DATA_API_PREFIX}/v2/data/board`, {
    params,
  })
  const board = result.data
  if (!board) return result
  return {
    ...result,
    data: {
      xAxis: board.xAxis ?? board.XAxis,
      yAxis: board.yAxis ?? board.YAxis,
      series: board.series,
    },
  }
}

/** 课程 TOP10 榜单（`GET /data/v2/data/top10`，admin-only；行里没有 courseId，所以不能跳课程详情） */
export function getTop10Data(): Promise<ApiResponse<Top10DataVO>> {
  return request.get(`${DATA_API_PREFIX}/v2/data/top10`)
}
