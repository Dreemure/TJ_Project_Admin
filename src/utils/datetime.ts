/**
 * 时间处理（本项目**所有**时间格式化与比较的唯一出口）。
 *
 * ── 为什么单独建这个文件 ────────────────────────────────────────────────────
 * 迁移时的时间处理散在三处，各自手写、口径还不完全一致：
 *   1. `utils/format.ts` 里混着金额、字符串、UUID 与时间（`formatSeconds` 自己
 *      `Math.floor(total / 3600)` + `padStart`）；
 *   2. `pages/main/index.vue` 直接 `import dayjs` 拼「上一个整点」；
 *   3. `Grant.vue` / `StepBaseInfo.vue` 用 `new Date(x.replace(/-/g,'/')).getTime()`
 *      这种"给内核打补丁"的写法比较时间，注释里还写着"用不着为这点事引 dayjs"。
 *
 * 现在时间相关的一律走本文件；`utils/format.ts` **不再导入 dayjs**。
 * 这样的好处不是"看起来整齐"，而是：**格式只有一处定义**。
 * 之前 `formatTimeOrdinary` 的点分隔格式在 4 个文件里各写一遍，
 * 将来要改成 `-` 分隔就得满项目找。
 *
 * ── 为什么格式一个都不能动 ──────────────────────────────────────────────────
 * 这些函数的返回值**直接渲染在页面上**，被老后台的用户当既定习惯用。
 * 所以本文件只做"换实现"，不做"顺手统一格式"：
 *   | 函数                  | 格式                    | 与原实现逐字一致 |
 *   |-----------------------|-------------------------|------------------|
 *   | `formatTimeOrdinary`  | `YYYY.MM.DD HH:mm:ss`   | ✅ 点分隔        |
 *   | `formatDateTime`      | `YYYY-MM-DD HH:mm:ss`   | ✅               |
 *   | `formatDate`          | `YYYY-MM-DD`            | ✅               |
 *   | `formatYear`          | `YYYY-MM-DD`（今天）    | ✅               |
 *   | `formatSeconds`       | `HH:mm:ss`（左补零）    | ✅               |
 *   | `formatDurationParts` | `H:mm:ss` / `mm:ss`     | ✅               |
 * 单元测试 `src/__tests__/datetime.spec.ts` 把这些格式**逐条锁死**，
 * 谁改格式谁的红灯亮 —— 这是回归风险最高的地方，值得专门写测试。
 */
import dayjs from 'dayjs'
import duration from 'dayjs/plugin/duration'
import 'dayjs/locale/zh-cn'

// ⚠️ 插件必须显式 extend，否则 `dayjs.duration()` 在运行时才报 undefined，
//    而 vue-tsc 因为类型声明是全局的（`dayjs/plugin/duration` 的 d.ts）**不会报错** ——
//    属于"类型过了、页面白"的典型坑。
dayjs.extend(duration)

// 中文语言包：`format('MMM')` 之类会用到，也保证 duration 的 humanize 输出中文
dayjs.locale('zh-cn')

/**
 * 常用格式表。
 *
 * ⚠️ 这里的取值是**既有页面的既定格式**，不是"建议值"。
 * 尤其是 `dateTimeDot`：老后台的表格时间列全是点分隔（`2026.10.12 14:03:45`），
 * 换成横杠会被当成"改版"，所以它必须与 `dateTime` 并存。
 */
export const DATE_FORMAT = {
  /** `2026-10-12` */
  date: 'YYYY-MM-DD',
  /** `2026-10-12 14:03:45`（`formatDateTime` 用） */
  dateTime: 'YYYY-MM-DD HH:mm:ss',
  /** `2026.10.12 14:03:45`（老后台表格时间列的既定格式，**不要**改成横杠） */
  dateTimeDot: 'YYYY.MM.DD HH:mm:ss',
  /** `2026-10-12 14:03` */
  dateTimeShort: 'YYYY-MM-DD HH:mm',
  /** `14:03` */
  time: 'HH:mm',
} as const

/**
 * 安全解析。
 *
 * 后端可能给出 `number`（时间戳，秒或毫秒）、`string`（`yyyy-MM-dd HH:mm:ss`）或 null，
 * 也见过把整行数据传进来的调用。解析不出来返回 `null`，由调用方 `?? '-'` 兜底 ——
 * **绝不让 "Invalid Date" 出现在页面上**。
 *
 * ⚠️ 刻意不用 `String(value)`：入参是 `unknown`，对对象做字符串化会得到 `[object Object]`
 * （lint 规则 `typescript/no-base-to-string` 也会直接报错），所以只接受可解析的类型。
 *
 * `Dayjs` 对象单独放行：本项目内部会互相传（`lastFullHour()` 的返回值就直接喂给
 * `formatTimeOrdinary`），如果按"普通对象"拒掉会得到一个很隐蔽的 `null` —— 属于
 * 自己给自己挖的坑，所以显式用 `dayjs.isDayjs()` 认掉。
 */
export function parse(value: unknown): dayjs.Dayjs | null {
  if (value == null || value === '') return null
  if (dayjs.isDayjs(value)) return value.isValid() ? value : null
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date))
    return null

  const d = dayjs(value)
  return d.isValid() ? d : null
}

/**
 * 老后台的「普通时间格式化」：`2026.10.12 14:03:45`。
 *
 * 返回 `null` 而不是 `-`：调用方有的要 `-`、有的要空串（el-table formatter），
 * 由页面决定兜底文案，函数不替它们做主。
 */
export function formatTimeOrdinary(value: unknown): string | null {
  return parse(value)?.format(DATE_FORMAT.dateTimeDot) ?? null
}

/**
 * Element Plus 表格列 `formatter` 用的时间格式化。
 *
 * 用法：`<el-table-column :formatter="formatTime" />`；
 * el-table 的 formatter 签名是 `(row, column, cellValue, index)`，返回类型必须是
 * `VNode | string` —— **不能是 `null`**，否则 `:formatter="formatTime"` 过不了类型检查。
 * 所以这里把无法解析的值统一成空串（页面要 `--` 的话，用插槽 + `??`）。
 */
export function formatTime(row: Record<string, unknown>, column: { property?: string }): string {
  return formatTimeOrdinary(column?.property ? row[column.property] : undefined) ?? ''
}

/** `YYYY-MM-DD HH:mm:ss` */
export function formatDateTime(value: unknown): string | null {
  return parse(value)?.format(DATE_FORMAT.dateTime) ?? null
}

/** 只要日期部分的 `YYYY-MM-DD` */
export function formatDate(value: unknown): string | null {
  return parse(value)?.format(DATE_FORMAT.date) ?? null
}

/** 今天 `YYYY-MM-DD`（老项目 `formatYear`） */
export function formatYear(): string {
  return dayjs().format(DATE_FORMAT.date)
}

/** 现在（`Dayjs` 对象，给需要继续算的场景用） */
export function now(): dayjs.Dayjs {
  return dayjs()
}

/**
 * 「上一个整点」——工作台「今日数据」的更新时间口径。
 *
 * 老项目是 `hour - 1`，0 点会变成 `-1` 点（靠 `Date` 自动借位回退到前一天 23 点）。
 * `dayjs().subtract(1,'hour').startOf('hour')` 语义相同且不用依赖借位这种隐式行为。
 */
export function lastFullHour(): dayjs.Dayjs {
  return dayjs().subtract(1, 'hour').startOf('hour')
}

/**
 * `value` 是否早于当前时刻（用于「下架时间/领用期限已过期」这类判断）。
 *
 * 不可解析时返回 `false`（当作"没过期"）：与改造前的行为一致 ——
 * 原来是 `!Number.isNaN(t) && t < Date.now()`，`NaN` 比较恒为 false。
 */
export function isBeforeNow(value: unknown): boolean {
  const d = parse(value)
  return d ? d.isBefore(dayjs()) : false
}

/**
 * `value` 是否比「`days` 天前」还早 —— `el-date-picker` 的 `disabled-date` 用它禁掉过去的日期。
 *
 * ⚠️ 这里刻意**保留老项目的口径**（`getTime() < Date.now() - days * 86400000`），
 * 而没有"顺手改成按天比较"。两者并不等价：今天 10:30 时，
 * `isBeforeDaysAgo(今天 09:00, 1)` 是 true（会被禁），而"早于今天"是 false。
 * 也就是说老口径其实会禁掉今天更早的时刻 —— 看着像 bug，但**它是线上的既有行为**，
 * 用户可能已经习惯了"过了某个点就不能选今天"。本次改造的目标是"换实现、不改输出"，
 * 所以先把 dayjs 版的等价物固化下来；要不要改口径是产品问题，不是这次迁移该决定的事。
 */
export function isBeforeDaysAgo(value: unknown, days: number): boolean {
  const d = parse(value)
  return d ? d.isBefore(dayjs().subtract(days, 'day')) : false
}

/**
 * 当天 23:59:59（`el-date-picker` 的 `default-time` 用）。
 *
 * 老项目借用 `new Date(2000, 2, 1, 23, 59, 59)`（一个 2000 年的日期）来"只取时刻"，
 * Element Plus 正是按"年月日忽略、只取时分秒"来用它的。这里保留该做法（兼容性最稳），
 * 但用 dayjs 算出同一个瞬间，避免 `new Date(年,月,日,...)` 这种月份从 0 开始的坑
 * （`2` 是三月，写错了没人看得出来）。
 */
export function endOfDayDefault(): Date {
  return dayjs('2000-03-01 23:59:59').toDate()
}

/** 时间选择器的 `default-time` 二元组：`[现在, 当天 23:59:59]` */
export function rangeDefaultTime(): [Date, Date] {
  return [dayjs().toDate(), endOfDayDefault()]
}

/**
 * 秒 → `HH:mm:ss`（老项目 `formatSeconds`，媒资时长列在用）。
 *
 * 空值 / 负数 / `NaN` 一律给 `00:00:00`：表格里出现空白或 `NaN:NaN:NaN` 更糟。
 *
 * ⚠️ **不能用 `dayjs.duration(total,'seconds').format('HH:mm:ss')` 一把梭**。
 * `duration` 的 `format` 把 `HH` 当**一天内的钟点**（内部 `_bubble()` 会把 24 小时进位成 1 天），
 * 于是 86400 秒会被格式化成 `00:00:00`；老实现是 `Math.floor(total / 3600)` 直接拼，
 * 给的是 `24:00:00`。两者只差在"超过 24 小时"这个边界上，但正是这种边界最容易漏测。
 * 所以这里先用 `asHours()` 判断，< 24 小时才交给 dayjs（顺便把补零这件事交给库，
 * 免得再写一遍 `padStart`），≥ 24 小时沿用老的"总小时数"口径。
 */
export function formatSeconds(value: number | null | undefined): string {
  const total = Number.isFinite(value) && (value ?? 0) > 0 ? Math.floor(value as number) : 0
  const d = dayjs.duration(total, 'seconds')
  if (d.asHours() < 24) {
    return d.format('HH:mm:ss')
  }
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':')
}

/**
 * 秒 → `H:mm:ss` / `mm:ss`（不足一小时不显示小时位）。
 *
 * 与 {@link formatSeconds} 的区别：那个恒定输出 `HH:mm:ss`（用于表格列，要对齐），
 * 这个用于详情页的「所选时间」这种单值展示，`00:03:20` 看着比 `3:20` 啰嗦。
 * 两者都保留，**不要互相替换** —— 表格列换了会错位。
 */
export function formatDurationParts(value: number | null | undefined): string {
  const total = Number.isFinite(value) && (value ?? 0) > 0 ? Math.floor(value as number) : 0
  const d = dayjs.duration(total, 'seconds')
  return d.asHours() >= 1 ? d.format('H:mm:ss') : d.format('m:ss')
}

/** 时间区间 → 秒级时间戳（报表筛选用；`begin` 取当天 00:00:00，`end` 取 23:59:59） */
export function rangeToSeconds(
  range: [string, string] | null,
): { begin: number; end: number } | null {
  if (!range?.[0] || !range?.[1]) return null
  const begin = dayjs(range[0]).startOf('day')
  const end = dayjs(range[1]).endOf('day')
  if (!begin.isValid() || !end.isValid()) return null
  return { begin: begin.unix(), end: end.unix() }
}

export { dayjs }
