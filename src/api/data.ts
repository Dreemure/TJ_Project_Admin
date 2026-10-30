/**
 * 工作台（数据看板）接口 —— tj-data 服务，网关前缀 `/data`（`docs/api-controllers.md` §2.13）。
 *
 * ⚠️ 后端这三个 GET 都是**纯 Redis 读**，而本仓库里**没有写入方**，所以空数据是合法状态：
 *   - 读的 key 是 `DATA:TODAY:0` / `DATA:BORAD:0` / `DATA:TOP10:0`
 *     （`DataUtils.getVersion(1)` 恒为 0，setter 传的 `version` 在读取时被忽略）；
 *   - 写接口 `PUT /data/v2/data/{today,board,top10}/set` 是留给**外部统计任务**的，
 *     而那个任务不在本仓库里（老项目由 statistics / canal 链路喂数，见 `docs/api-controllers.md` §5.1）。
 *
 * 于是接口的"空"长这样，页面必须逐条降级，**不能崩、更不能拿假数据顶上**：
 *   - `today`  → 200 + 空 VO（四个字段全是 null），页面显示 `--` 并给一句说明；
 *   - `top10`  → 200 + `{}`（`hot` / `hotSales` 是 null），页面走空表格 + 空图表；
 *   - `board`  → 200 + `series[].data = []`（类目轴/数值轴仍在），页面必须按"系列为空"判空，
 *     只看 `series.length` 会画出一张只有坐标轴的空画布。
 */
import { DATA_API_PREFIX } from '@/api/prefix'
import type { ApiResponse } from '@/api/types'
import request from '@/utils/request'

/** `TodayDataVO`：今日四项 KPI；Redis 没写入时字段全为 null（不是 0） */
export interface TodayDataVO {
  /** 今日访问量，**单位：万次**（后端 `@Schema` 原文，页面直接展示，不要再做换算） */
  visits?: number
  /** 今日订单金额，**单位：万元** */
  orderAmount?: number
  /** 今日订单笔数（笔） */
  orderNum?: number
  /** 今日新增学员数（人） */
  stuNewNum?: number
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
  /** 指标值（近 15 天，一天一个点）；Redis 没数据时是**空数组** */
  data?: unknown[]
  /** 峰值，**字符串且带单位**（例如 `1200.0元`），老项目 tooltip 直接展示 */
  max?: string
  /** 谷值，同上 */
  min?: string
}

/** `EchartsVO`：后端直接产出 ECharts 结构（一根类目轴 + 每个 type 一根 y 轴/一条系列） */
export interface EchartsVO {
  /** 恒为单元素数组：`AxisVO.last15Day()` 类目轴 */
  xAxis?: AxisVO[]
  /** 与请求的 `types` 顺序一一对应（`yAxis[i]` 配 `series[i]`） */
  yAxis?: AxisVO[]
  /** 与请求的 `types` 顺序一一对应 */
  series?: SerierVO[]
}

/** `CourseInfo`：top10 榜单行 */
export interface CourseInfo {
  category?: string
  name?: string
  /** 新增学员（人） */
  newStuNum?: number
  /**
   * 课程金额，**单位：分**（与老项目 `(orderAmount/100).toFixed(2)` 口径一致，
   * 展示用 `@/utils/format` 的 `decimalsReplenish`）。
   */
  orderAmount?: number
}

/** `Top10DataVO`：热门（按新增学员降序）/ 热销（按课程金额降序）各取前 10；Redis 没数据时两个字段都是 null */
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

/** 今日四项 KPI（`GET /data/v2/data/today`，admin-only；空数据的表现见文件头注释） */
export function getTodayData(): Promise<ApiResponse<TodayDataVO>> {
  return request.get(`${DATA_API_PREFIX}/v2/data/today`)
}

/** 近 15 天数据看板（`GET /data/v2/data/board?types=2,3,5`，admin-only） */
export function getBoardData(params: BoardQuery): Promise<ApiResponse<EchartsVO>> {
  return request.get(`${DATA_API_PREFIX}/v2/data/board`, { params })
}

/** 课程 TOP10 榜单（`GET /data/v2/data/top10`，admin-only；行里没有 courseId，所以不能跳课程详情） */
export function getTop10Data(): Promise<ApiResponse<Top10DataVO>> {
  return request.get(`${DATA_API_PREFIX}/v2/data/top10`)
}
