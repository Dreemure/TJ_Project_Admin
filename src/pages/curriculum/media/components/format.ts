/**
 * 媒资模块内部的小格式化工具。
 *
 * 为什么不放 `@/utils/format`：那是共享文件（其他模块在用），迁移期间不改别人的文件；
 * 而文件大小换算只有媒资模块用得上（列表的「大小（MB）」列 + 上传中的同名列）。
 */

/**
 * 字节数 → 两位小数的 MB（老项目两处表格都写的 `(size / 1024 / 1024).toFixed(2)`）。
 *
 * 后端 `MediaVO.size` 是 `Long`（字节），拿不到值时返回 `-`，
 * 避免出现 `NaN` 或者把 `0` 显示成 `0.00`（没探测到大小的媒资）。
 */
export function formatMediaSize(size?: number | null): string {
  if (size == null || !Number.isFinite(size) || size <= 0) return '-'
  return (size / 1024 / 1024).toFixed(2)
}
