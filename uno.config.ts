/**
 * UnoCSS 配置（对齐用户端 `TJ_Project_Protal/uno.config.ts` 的做法）。
 *
 * 设计约定：
 *   1. 颜色统一走 CSS 变量（定义在 `src/assets/base.scss` 的 `:root`），
 *      UnoCSS 工具类、Element Plus 主题、手写样式共用同一套色板；
 *   2. 老项目 `style/index.scss` 里的原子类（`fx-*` / `ft-*` / `pd-*` …）改由这里 shortcuts 实现，
 *      迁移过来的模板可以继续用这些类名，但产物是 UnoCSS 工具类；
 *   3. 新代码优先用原生工具类，只有品牌语义（按钮、卡片）才用 shortcut。
 *
 * ⚠️ 不配 `safelist`：所有 shortcut 都是模板里静态写死的类名，UnoCSS 能静态扫描到；
 * 加了 safelist 反而会把无用样式塞进每个页面。
 */
import { defineConfig, presetWind3, transformerVariantGroup } from 'unocss'

export default defineConfig({
  presets: [presetWind3()],

  transformers: [
    // 支持 `hover:(bg-main text-white)` 这类分组写法
    transformerVariantGroup(),
  ],

  theme: {
    colors: {
      main: 'var(--color-main)',
      hover: 'var(--color-hover)',
      active: 'var(--color-active)',
      success: 'var(--color-success)',
      warning: 'var(--color-warning)',
      danger: 'var(--color-error)',
      'danger-hover': 'var(--color-error1)',
      'danger-active': 'var(--color-error2)',
      'danger-soft': 'var(--color-error3)',

      surface: 'var(--color-background1)',
      'surface-2': 'var(--color-background2)',
      'surface-3': 'var(--color-background3)',
      'surface-4': 'var(--color-background4)',
      'surface-5': 'var(--color-background5)',
      'surface-6': 'var(--color-background6)',

      ink: 'var(--color-font1)',
      'ink-2': 'var(--color-font2)',
      'ink-3': 'var(--color-font3)',
      'ink-4': 'var(--color-font4)',
      'ink-5': 'var(--color-font5)',
      'ink-7': 'var(--color-font7)',

      white: 'var(--color-white)',
      black: 'var(--color-black)',
    },

    breakpoints: {
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1220px',
      '2xl': '1440px',
    },
  },

  shortcuts: [
    // ===== flex =====
    ['fx', 'flex'],
    ['fx-fd-col', 'flex flex-col'],
    ['fx-sb', 'w-full flex justify-between'],
    ['fx-ct', 'flex justify-center items-center'],
    ['fx-cl-ct', 'flex flex-col justify-center items-center'],
    ['fx-al-ct', 'flex items-center'],
    ['fx-wp', 'flex flex-wrap justify-between'],
    ['fx-1', 'flex-1'],

    // ===== 定位 / 光标 =====
    ['pt-rt', 'relative'],
    ['pt-at', 'absolute'],
    ['pt-fx', 'fixed'],
    ['cur-pt', 'cursor-pointer'],
    ['cur-na', 'cursor-not-allowed'],

    // ===== 间距 =====
    ['marg-bt-10', 'mb-10px'],
    ['marg-bt-15', 'mb-15px'],
    ['marg-bt-20', 'mb-20px'],
    ['marg-rt-10', 'mr-10px'],
    ['marg-rt-15', 'mr-15px'],
    ['marg-lf-10', 'ml-10px'],
    ['marg-0', 'm-0'],
    // 上/垂直外边距：分页器、表格与查询卡片之间最常用（UnoCSS 原生写法 `mt-15px` 也能用，
    // 这里补 shortcut 是为了让「老类名 -> 本项目类名」的迁移表保持一一对应）
    ['marg-tp-10', 'mt-10px'],
    ['marg-tp-15', 'mt-15px'],
    ['marg-tp-20', 'mt-20px'],
    ['marg-tb-10', 'my-10px'],
    ['pd-10', 'p-10px'],
    ['pd-tp-10', 'pt-10px'],
    ['pd-bt-10', 'pb-10px'],
    ['pd-lr-10', 'px-10px'],

    // ===== 文字 =====
    ['ft-12', 'text-12px'],
    ['ft-14', 'text-14px'],
    ['ft-16', 'text-16px'],
    ['ft-18', 'text-18px'],
    ['ft-wt-500', 'font-500'],
    ['ft-wt-600', 'font-600'],
    ['ft-cl-1', 'text-ink'],
    ['ft-cl-2', 'text-ink-2'],
    ['ft-cl-des', 'text-ink-3'],
    ['ft-cl-err', 'text-danger'],
    ['ft-cl-wt', 'text-white'],
    ['ft-cl-main', 'text-main'],
    ['text-ellipsis-1', 'truncate'],
    ['text-ellipsis-2', 'line-clamp-2'],

    // ===== 常用组合 =====
    ['br-4', 'rounded-4px'],
    ['br-8', 'rounded-8px'],
    ['bd-non', 'border-none'],
    ['card', 'bg-white rounded-4px'],
    ['card-pad', 'card p-20px'],
    ['divider-b', 'border-b border-solid border-surface-2'],
  ],

  preflights: [
    {
      // 图片自适应兜底：课程封面/用户头像经常是外链图
      getCSS: () => `
        img { max-width: 100%; }
      `,
    },
  ],
})
