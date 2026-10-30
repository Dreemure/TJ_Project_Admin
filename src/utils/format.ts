/**
 * 通用格式化工具（金额 / 字符串 / 序号 / 杂项）。
 *
 * ⚠️ **时间相关的一律不在这里**：日期、时长、时间比较全部搬到 `@/utils/datetime`。
 * 拆开的理由：本文件早前既做金额换算又做日期格式化，还为了日期把 dayjs 引进来 ——
 * 结果是"想知道时间格式在哪定义"要先翻完这个文件。现在按**职责**分：
 *   - `format.ts`    不依赖任何第三方库的纯函数（金额、字符串、UUID、序号）
 *   - `datetime.ts`  唯一 import dayjs 的地方
 *
 * 老项目 `tj-admin/src/utils/index.js` 里那堆手写日期拼接（`time()` / `formatTimeOrdinary`）
 * 已在 `datetime.ts` 用 dayjs 重写 —— 手写版本没有时区概念、也没有非法日期兜底，
 * `new Date('')` 会静默产出 `NaN.NaN.NaN`。函数名保留老项目语义，页面迁移时按名替换即可。
 */

/**
 * 金额：后端统一用**分**，展示成两位小数的元。
 * 老项目的 `decimalsReplenish` 会顺便加千分位，这里保留「只补小数」的行为，
 * 千分位交给页面（`toLocaleString` 更好控制）。
 */
export function decimalsReplenish(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '0.00'
  return (value / 100).toFixed(2)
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
