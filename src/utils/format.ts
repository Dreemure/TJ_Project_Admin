/**
 * 格式化工具。
 *
 * 老项目 `tj-admin/src/utils/index.js` 里那一堆手写日期拼接（`time()` / `formatTimeOrdinary`）
 * 全部换成 dayjs —— 手写版本没有时区、没有非法日期兜底，`new Date('')` 会静默产出 `NaN.NaN.NaN`。
 * 函数名保留老项目语义，页面迁移时按名替换即可。
 */
import dayjs from 'dayjs'

const DATE_TIME = 'YYYY-MM-DD HH:mm:ss'
const DATE_TIME_DOT = 'YYYY.MM.DD HH:mm:ss'
const DATE = 'YYYY-MM-DD'

/**
 * 安全解析时间：后端可能给出时间戳（number）、`yyyy-MM-dd HH:mm:ss`（string）或 null。
 * 解析不出来时返回 `null`，页面用 `?? '-'` 兜底，避免出现 "Invalid Date"。
 *
 * 刻意不用 `String(value)`：入参是 `unknown`，对对象做字符串化会得到 `[object Object]`
 * （lint 规则 `typescript/no-base-to-string` 也会直接报错），所以只接受三种可解析类型。
 */
function parse(value: unknown): dayjs.Dayjs | null {
  if (value == null || value === '') return null
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date))
    return null

  const d = dayjs(value)
  return d.isValid() ? d : null
}

/** 普通时间格式化：`2026.10.12 14:03:45`（老项目 `formatTimeOrdinary` 的格式） */
export function formatTimeOrdinary(value: unknown): string | null {
  const d = parse(value)
  return d ? d.format(DATE_TIME_DOT) : null
}

/**
 * Element Plus 表格列 formatter 用的时间格式化。
 *
 * 用法：`<el-table-column :formatter="formatTime" />`；
 * el-table 的 formatter 签名是 `(row, column, cellValue, index)`，返回类型必须是
 * `VNode | string` —— **不能是 `null`**，否则 `:formatter="formatTime"` 过不了类型检查。
 * 所以这里把无法解析的值统一成空串（页面要显示 `-` 的话，用插槽 + `?? '-'`）。
 */
export function formatTime(row: Record<string, unknown>, column: { property?: string }): string {
  return formatTimeOrdinary(column?.property ? row[column.property] : undefined) ?? ''
}

/** `YYYY-MM-DD HH:mm:ss` */
export function formatDateTime(value: unknown): string | null {
  const d = parse(value)
  return d ? d.format(DATE_TIME) : null
}

/** 只要日期部分的 `YYYY-MM-DD` */
export function formatDate(value: unknown): string | null {
  const d = parse(value)
  return d ? d.format(DATE) : null
}

/** 今天 `YYYY-MM-DD`（老项目 `formatYear`） */
export function formatYear(): string {
  return dayjs().format(DATE)
}

/** 时间范围（用于报表筛选），返回 `[开始, 结束]` 的秒级时间戳 */
export function rangeToSeconds(
  range: [string, string] | null,
): { begin: number; end: number } | null {
  if (!range?.[0] || !range?.[1]) return null
  const begin = dayjs(range[0]).startOf('day')
  const end = dayjs(range[1]).endOf('day')
  if (!begin.isValid() || !end.isValid()) return null
  return { begin: begin.unix(), end: end.unix() }
}

/**
 * 金额：后端统一用**分**，展示成两位小数的元。
 * 老项目的 `decimalsReplenish` 会顺便加千分位，这里保留「只补小数」的行为，
 * 千分位交给页面（`toLocaleString` 更好控制）。
 */
export function decimalsReplenish(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '0.00'
  return (value / 100).toFixed(2)
}

/** 把秒数格式化成 `HH:mm:ss`（老项目 `formatSeconds`） */
export function formatSeconds(value: number | null | undefined): string {
  const total = Math.max(0, Math.floor(value ?? 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${pad(h)}:${pad(m)}:${pad(s)}`
}

/** 数字序号转字母：1 → A，2 → B（题库选项、章节序号会用） */
export function numLetter(val: number): string {
  return String.fromCharCode(64 + Math.max(1, Math.floor(val)))
}

/** 去掉 HTML 标签，用于表格里展示富文本摘要 */
export function removeHTMLTag(str: string | null | undefined): string {
  if (!str) return ''
  return str
    .replace(/<\/?[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim()
}

/**
 * 按「字节宽度」截断文本：中文/全角按 1，英文/数字按 0.5。
 * 老项目 `validateTextLength` 用它做输入长度限制，这里保持同一口径。
 */
export function validateTextLength(
  value: string,
  maxLimit: number,
): { numVal: number; val: string } {
  const cjk = /[\u4e00-\u9fa5\u3000-\u303f\uff00-\uff60]/
  let length = 0
  let result = ''
  for (const ch of value) {
    length += cjk.test(ch) ? 1 : 0.5
    if (length <= maxLimit) result += ch
  }
  return { numVal: Math.floor(Math.min(length, maxLimit)), val: result }
}

/** 只保留正整数（老项目 `inputNum`） */
export function inputNum(val: string): string {
  return val.replace(/^(0+)|[^\d]+/g, '')
}

/** 生成短 UUID（老项目 `buildShortUUID`），用于上传等场景的临时 key */
export function buildShortUUID(prefixKey = ''): string {
  return `${prefixKey}_${Math.floor(Math.random() * 1e9)}${Date.now()}`
}
