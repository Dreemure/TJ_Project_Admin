/**
 * 互动问答模块内部的表格辅助函数（页面级代码，不是组件）。
 *
 * 放在 `components/` 下：`vite.config.ts` 已把 `**\/components/**` 排除出文件式路由，
 * 该目录不会被当成页面；`.ts` 文件更不会被 vue-router 的扫描器收进路由表。
 */
import { formatTime } from '@/utils/datetime'

/**
 * `el-table-column` 的 `formatter`：把时间格格式化成 `YYYY.MM.DD HH:mm:ss`。
 *
 * 为什么需要这一层：`formatTime` 在时间字段缺失时返回 `null`（避免 "Invalid Date"），
 * 而 Element Plus 的 formatter 声明是 `(...) => VNode | string`，**不接受 null**，
 * 直接 `:formatter="formatTime"` 会被 `vue-tsc` 判为类型错误。这里补空串兜底。
 */
export function tableTimeFormatter(
  row: Record<string, unknown>,
  column: { property?: string },
): string {
  return formatTime(row, column) ?? ''
}

/**
 * 章 / 节拼接（列表里的"课程所属章节"、"所属章节"列）。
 *
 * 后端两个字段都可能为 null，直接写 `{{ chapter }}-{{ section }}` 会渲染出一个孤零零的 `-`。
 */
export function joinChapterSection(chapter?: string, section?: string): string {
  return [chapter, section].filter((item) => typeof item === 'string' && item !== '').join('-')
}
