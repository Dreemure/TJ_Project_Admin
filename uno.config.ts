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
  /*
    ⚠️ 关于尺寸单位：UnoCSS 会把工具类里的 px 编译成 **rem**
    （`h-40px` → `height: 2.5rem`），而 rem 以**根元素字号**为基准。

    这里曾经踩过一个影响全后台的坑：`base.scss` 写的是
    `html, body { font-size: 14px }` —— 把根元素字号从默认 16px 改成了 14px，
    于是 `2.5rem` 只有 **35px**，**所有 rem 尺寸整体缩水 12.5%**
    （登录按钮实测 35px，应为 40px）。

    修法**不在这个文件**，而在 `src/assets/base.scss`：
    字号只设在 `body`，`html` 固定 `16px`。修完实测 `1rem = 16px`、按钮正好 40px。

    （曾尝试在这里传 `presetWind3({ postprocess: [] })` 想直接关掉 px→rem，
     但 `PresetWind3Options` 只扩展了 `important`、**没有 `postprocess`**，
     该选项会被静默忽略 —— 所以别再用这个思路，老老实实守住根字号。）
  */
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
      /* 表单校验类提示文字：老项目 `.fontTip { color: var(--color-fonttip) }` (#ff1b1b)，
         比 --color-error 更醒目，专门用于错误提示 */
      fonttip: 'var(--color-fonttip)',

      surface: 'var(--color-background1)',
      'surface-2': 'var(--color-background2)',
      'surface-3': 'var(--color-background3)',
      'surface-4': 'var(--color-background4)',
      'surface-5': 'var(--color-background5)',
      'surface-6': 'var(--color-background6)',

      /* ⚠️ 文字色的映射规则（这里是踩过坑的地方，不要按"编号对编号"去改）
       *
       * 老项目 `theme.scss` 里的 `--color-font1..9` **不是**按深浅排序的灰色阶，
       * 它们是混用的：`font1` 是正文色，而 `font3`(#e9e9eb) 是**浅色边框**、
       * `font6`(#bdbdbd)/`font9`(#b5abab) 才是"次要说明文字"。
       *
       * 本文件早前做过一次朴素映射（ink→font1、ink-2→font2、ink-3→font3…），
       * 结果是 `ft-cl-des` / `text-ink-3` 渲染成 #e9e9eb —— 几乎看不见。
       * 老项目里 `.ft-cl-des` 的正确取值是 `--color-font9`。
       *
       * 所以现在按**语义**映射，而不是按编号：
       *   ink   正文         -> font1  #332929
       *   ink-2 次级正文     -> font2  #666666
       *   ink-3 辅助说明文字 -> font9  #b5abab   ← 与老 .ft-cl-des 一致
       *   ink-4 更弱的提示   -> font6  #bdbdbd
       *   ink-5 禁用态文字   -> font4  #bac0cd
       */
      ink: 'var(--color-font1)',
      'ink-2': 'var(--color-font2)',
      'ink-3': 'var(--color-font9)',
      'ink-4': 'var(--color-font6)',
      'ink-5': 'var(--color-font4)',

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
    ['ft-cl-2', 'text-ink-3'],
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

    /* ===== 按钮（对齐老项目 style/index.scss 的 .bt / .button / .primary）=====
     * 老项目是用 div 拼按钮的（`<div class="bt button primary">登 录</div>`），
     * 靠三个类叠加出最终样式。这里把同一套拼合关系保留成三个 shortcut，
     * 迁移过来的模板可以继续用，而落地产物是 UnoCSS 工具类。
     *
     * ⚠️ `.primary` 是**暖橙**而不是主题蓝 —— 老后台的双色系统里，
     *    蓝色表达"跳转/链接"，橙色表达"提交/主操作"。这是后台观感的关键，
     *    不要为了"统一"把它改成 bg-main。
     *
     * ⚠️⚠️ 尺寸与间距**必须写成原生的 `h-40px` / `px-30px` 这种形式**，
     *    不要写 `leading-40px` / `text-16px` 这类"会生成 rem"的写法。
     *    实测踩过：UnoCSS 把 `leading-40px` 编译成 `line-height: 2.5rem`，
     *    而本后台的 rem 基准是 14px（来自 `body { font-size: 14px }`），
     *    于是 `2.5rem` = **35px** —— 按钮比老项目矮 5px，而且用户改浏览器字号时还会继续漂。
     *    `h-40px` / `px-30px` 按原值 1:1 输出，不受根字号影响。
     */
    [
      'bt',
      'block w-full h-40px text-16px bg-main text-white rounded-2px text-center cursor-pointer select-none hover:bg-hover active:bg-active',
    ],
    ['button', 'h-40px rounded-20px border-0 px-30px'],
    [
      'primary',
      'bg-[var(--color-btnbackground)] text-white hover:bg-[var(--color-btnhoverbackground)] active:bg-[var(--color-btnhoverbackground)] focus:bg-[var(--color-btnbackground)]',
    ],
    [
      'buttonSub',
      'bg-[var(--color-btnSubbackground)] text-ink hover:bg-[var(--color-btnbackground)] active:bg-[var(--color-btnbackground)] hover:text-white active:text-white',
    ],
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
