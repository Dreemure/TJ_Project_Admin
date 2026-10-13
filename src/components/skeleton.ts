/**
 * 骨架屏的列描述类型。
 *
 * 单独放一个 `.ts` 而不是写在 `SkeletonBlock.vue` 的 `<script setup>` 里：
 * 本项目**没有装** `unplugin-vue-components` 这类自动导入插件（`vite.config.ts` 的
 * `lazyPlugins` 里只有路由、布局、Vue、UnoCSS），跨文件复用组件时一律手写 `import`；
 * 而 `<script setup>` 只能 `export default`（组件自身），
 * **不能再导出类型**（`vue/valid-define-options` 与 vue-tsc 都会拦），
 * 因此把"列表页要导出给骨架屏用的列宽描述"放在这里，两边都能引。
 */
export interface SkeletonColumn {
  /** 固定列宽，单位 px（对应 `el-table-column` 的 `width`） */
  width?: number
  /** 弹性列宽，单位 px（对应 `el-table-column` 的 `min-width`） */
  minWidth?: number
  /**
   * 骨架条的宽度：数字按 px，字符串直接当 CSS 宽度用（如 `'60%'`）。
   *
   * 不传时按列的宽度类型自动取：固定列（如序号 80px）→ `40%`，弹性列 → `60%`。
   * 刻意不做成"每一格都一样长"，那样看起来像进度条而不是内容占位。
   */
  barWidth?: number | string
}
