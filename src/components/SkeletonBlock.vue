<script setup lang="ts">
/**
 * 通用骨架屏（首屏占位）。
 *
 * ── 为什么自己封装而不是各处直接写 `el-skeleton` ──────────────────────────────
 * 后台的骨架需求其实只有四种形态：**表格 / 描述列表 / 卡片 / 图表**。
 * 直接在页面里写 `el-skeleton` 会出现两个问题：
 *   1. 同一个"表格骨架"要在 9 个列表页各抄一遍（列宽、行高、表头高度都得对齐），
 *      抄到第 5 个就开始走样；
 *   2. `el-skeleton` 的默认尺寸（文本条 13px、行距 16px）**和真实表格差得很远** ——
 *      真实表格是「表头 40px + 每行 40px、单元格左右内边距 12px」。
 *      尺寸对不上的骨架，加载完会整块跳动，比不加载还难受。这里把这三组数字
 *      **实测固化**在样式里（见 `--sk-*`），与 `el-table` 的产物一一对应。
 *
 * ── 尺寸是怎么来的（不是估的）────────────────────────────────────────────────
 * 用 Playwright 打开真实的订单列表（1440×900）量出来的：
 *   - `.el-table__header th`：`padding: 8px 0`、`line-height: 21px`，**行高 40px**，
 *     背景 `#fff`（老项目 `.tableBox` 里那套米色表头在当前页面结构下并未生效，
 *     这里以**实测值**为准，不照抄老 CSS）；
 *   - `td.el-table__cell`：`padding: 8px 0` + `.cell { padding: 0 12px }`，
 *     单行文本时**行高 40px**；
 *   - 单元格边框：`1px solid #ebeef5`（即 `--el-table-border-color`）。
 *
 * ── 和真实表格的列宽对齐 ─────────────────────────────────────────────────────
 * `columns` 的取值由**列表页导出**（`export const XXX_COLUMNS`），页面把它同时交给
 * `el-table-column` 与这里。这样列宽只有一个事实来源，改列宽不会出现
 * "骨架 8 列、表格 9 列"这种错位。表格本身是 `el-table-column` 的声明式模板
 * （含大量 `#default` 插槽），**没有**改成数据驱动 —— 那是高风险重构，收益只是"少导出一个数组"。
 *
 * ⚠️ 已知差异（唯一一处）：真实表格里 `fixed="right"` 的操作列是 **el-table 的浮层实现**
 * （脱离正常流、贴在滚动容器右边缘），而骨架按正常栅格排在最后一列，所以表格宽于容器时
 * 那一列的位置对不上（实测学员列表差 168px，只有操作列差、其余逐列重合）。
 * 不为此再引入一套 sticky 定位：这个偏差只存在于加载期的那几百毫秒，
 * 而"多一个 `fixed` 参数要在十来个 COLUMNS 数组里逐个标对"是长期的维护成本。
 *
 * ── 动效 ────────────────────────────────────────────────────────────────────
 * 只用 Element Plus `el-skeleton` 自带的 `animated` 微光。它是**加载语义**的一部分
 * （告诉用户"还在取数"），不是装饰；脉冲、流光、位移这类炫技效果一律不加 ——
 * 后台工具的判断标准是信息密度与状态清晰，不是动效。
 */
import { computed } from 'vue'

import type { SkeletonColumn } from './skeleton'

const props = withDefaults(
  defineProps<{
    /**
     * 形态：
     *  - `table` 表格 / 列表首屏（含表头，列宽与真实表格一致）
     *  - `descriptions` 详情页的「标签 + 值」块（`el-descriptions` 的占位）
     *  - `card` 弹窗 / 抽屉里的小表单
     *  - `chart` 图表区（ECharts 初始化前的占位）
     */
    variant?: 'table' | 'descriptions' | 'card' | 'chart'
    /** 占位行数：表格为数据行数（默认 8），其余为区块数 */
    rows?: number
    /** 表格列描述（`variant === 'table'` 时必传） */
    columns?: SkeletonColumn[]
    /** 每行几列（`descriptions` / `card` 用，默认 3） */
    columnCount?: number
    /** 图表高度（`variant === 'chart'` 用，与 `EchartsBox` 的 `height` 保持一致才不会跳动） */
    height?: string
  }>(),
  { variant: 'table', rows: 8, columnCount: 3, height: '320px' },
)

/**
 * 单个列的网格轨道宽度（对应 `el-table` 内部给每列算出来的 `realWidth`）。
 *
 *   - 固定列（`width`）→ 原样的 px；
 *   - 弹性列（`min-width`）→ `minmax(下限px, 下限fr)`。
 *
 * ⚠️ 弹性列为什么要写成 `240fr` 而不是 `1fr`：`1fr` 是把剩余宽度**平均**分给所有弹性列，
 * 而 `el-table` 是按各列 `min-width` 的**比例**分配剩余宽度的。两者在"弹性列宽度不等"
 * 时结果完全不同（例如 300px 与 150px 两列：按比例是 2:1，平均分是 1:1），
 * 用 `1fr` 会让骨架的竖线与真实表格错开。`minmax(Xpx, Xfr)` 正好复刻按比例分配。
 */
function cssTrack(column: SkeletonColumn): string {
  if (column.width != null) return `${column.width}px`
  const floor = column.minWidth ?? 120
  return `minmax(${floor}px, ${floor}fr)`
}

/**
 * 网格模板：**逐列**照搬 `columns` 里记录的列宽。
 *
 * ⚠️ 这里曾经写成"第一列固定 80px、其余 `minmax(0, 1fr)` 平均分"，那是错的：
 * `columns` 里明明记着每列的真实宽度（页面同时把它给 `el-table-column` 用），
 * 平均分等于把这份信息丢掉，横向竖线会与真实表格错开一大截。
 * 只有在容器装不下所有列的宽度下限时才会溢出，此时 `.sk-table` 的 `overflow: hidden`
 * 把它裁掉（真实表格这时会出现横向滚动条，属于"数据到达后才有的能力"，骨架不模拟）。
 */
const gridTemplate = computed<string>(() =>
  props.columns?.length ? props.columns.map(cssTrack).join(' ') : 'none',
)

/** 骨架条宽度：调用方给了就用，没给按列宽类型给一个稳定但不同长的值 */
function barWidth(index: number): string {
  const column = props.columns?.[index]
  if (column?.barWidth != null) {
    return typeof column.barWidth === 'number' ? `${column.barWidth}px` : column.barWidth
  }
  return column?.width ? '40%' : '60%'
}

/** 描述列表 / 卡片的占位块下标 */
const blockRows = computed(() => Array.from({ length: Math.max(1, props.rows) }, (_, i) => i))

/** 表格数据行下标（与 blockRows 同构，分开命名只是为了模板里读得懂） */
const tableRows = computed(() => Array.from({ length: Math.max(1, props.rows) }, (_, i) => i))
</script>

<template>
  <!-- aria-busy + aria-hidden：读屏软件只会听到"正在加载"，不会被一堆空条干扰 -->
  <div class="sk" :class="`sk--${variant}`" aria-busy="true" aria-live="polite">
    <span class="sk__sr">正在加载…</span>

    <!-- ============ 表格 ============ -->
    <div v-if="variant === 'table'" class="sk-table" aria-hidden="true">
      <div class="sk-table__grid sk-table__head" :style="{ gridTemplateColumns: gridTemplate }">
        <div v-for="(column, index) in columns" :key="`h-${index}`" class="sk-table__th">
          <el-skeleton animated>
            <template #template>
              <el-skeleton-item variant="text" :style="{ width: barWidth(index) }" />
            </template>
          </el-skeleton>
        </div>
      </div>

      <div
        v-for="row in tableRows"
        :key="`r-${row}`"
        class="sk-table__grid sk-table__row"
        :style="{ gridTemplateColumns: gridTemplate }"
      >
        <div v-for="(column, index) in columns" :key="`c-${row}-${index}`" class="sk-table__td">
          <el-skeleton animated>
            <template #template>
              <el-skeleton-item variant="text" :style="{ width: barWidth(index) }" />
            </template>
          </el-skeleton>
        </div>
      </div>
    </div>

    <!-- ============ 描述列表（详情页） ============ -->
    <div
      v-else-if="variant === 'descriptions'"
      class="sk-desc"
      :style="{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }"
      aria-hidden="true"
    >
      <div v-for="row in blockRows" :key="`d-${row}`" class="sk-desc__item">
        <el-skeleton animated>
          <template #template>
            <el-skeleton-item variant="text" class="sk-desc__label" />
            <el-skeleton-item variant="text" class="sk-desc__value" />
          </template>
        </el-skeleton>
      </div>
    </div>

    <!-- ============ 卡片 / 表单（弹窗、抽屉） ============ -->
    <div v-else-if="variant === 'card'" class="sk-card" aria-hidden="true">
      <div v-for="row in blockRows" :key="`k-${row}`" class="sk-card__row">
        <el-skeleton animated>
          <template #template>
            <el-skeleton-item variant="text" class="sk-card__label" />
            <el-skeleton-item variant="text" class="sk-card__control" />
          </template>
        </el-skeleton>
      </div>
    </div>

    <!-- ============ 图表区 ============ -->
    <div v-else class="sk-chart" :style="{ height }" aria-hidden="true">
      <!--
        用 flex + 不同高度的柱子模拟坐标轴与柱状图，比"一个大灰块"更像图表，
        但**没有任何动画**（高度是静态的）。
      -->
      <el-skeleton animated class="sk-chart__inner">
        <template #template>
          <div class="sk-chart__axis">
            <el-skeleton-item
              v-for="bar in 12"
              :key="`b-${bar}`"
              variant="rect"
              class="sk-chart__bar"
            />
          </div>
          <el-skeleton-item variant="text" class="sk-chart__legend" />
        </template>
      </el-skeleton>
    </div>
  </div>
</template>

<style lang="scss" scoped>
/*
  实测尺寸（见文件头注释，Playwright 量的真实 el-table）：
    表头行高 40px / 数据行高 40px / 单元格左右内边距 12px / 单元格底边框 1px #ebeef5
  ⚠️ 这些值改任何一个都要同步改真实表格的样式，否则加载完会跳动。
*/
$row-height: 40px;
$cell-padding-x: 12px;
$border-color: var(--el-table-border-color, #ebeef5);

/* 读屏用的说明文字：视觉上不可见，但读屏能读到 */
.sk__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}

/* ============ 表格 ============ */
.sk-table {
  /* 与 el-table 一样贴着卡片边缘裁切，避免骨架条溢出圆角 */
  overflow: hidden;
  border-top: 1px solid $border-color;
}

.sk-table__grid {
  display: grid;
  border-bottom: 1px solid $border-color;
  background-color: var(--el-table-bg-color, var(--color-white));
}

.sk-table__head,
.sk-table__row {
  background-color: transparent;
}

/*
  ⚠️ 竖线必须用单元格自己的 `border-right` 画，**不能**用 `column-gap: 1px` + 底色透出来：
  后者会让每一列都比真实列宽多 1px，12 列累计下来最后一列能偏出十几像素 ——
  实测（1440×900，订单列表 12 列）用 column-gap 时逐列左边界偏移 1~2px 递增，
  换成 border-right 后与 el-table 的列边界逐列重合。
  `box-sizing: border-box` 让这条边框吃掉单元格自己的 1px，列宽总和因此等于声明值。
*/
.sk-table__th,
.sk-table__td {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  height: $row-height;
  padding: 0 $cell-padding-x;
  border-right: 1px solid $border-color;
  /* 用 --el-table-* 变量而不是写死 #fff：Element Plus 换主题色时骨架跟着走 */
  background-color: var(--el-table-bg-color, var(--color-white));
}

.sk-table__head .sk-table__th {
  background-color: var(--el-table-header-bg-color, var(--color-white));
}

/* ============ 描述列表 ============ */
.sk-desc {
  display: grid;
  gap: 16px 24px;
}

.sk-desc__item {
  display: flex;
  align-items: center;
  gap: 12px;
  /* 与 el-descriptions 的单元格高度接近，减少切换时的纵向位移 */
  min-height: 28px;
}

/* 标签列与值列：宽度比例照 el-descriptions 的观感（标签短、值长），不是等宽 */
.sk-desc__label {
  flex: 0 0 96px;
}

.sk-desc__value {
  flex: 1;
  max-width: 160px;
}

/* ============ 卡片 / 表单 ============ */
.sk-card__row {
  display: flex;
  align-items: center;
  gap: 12px;
  /* 与 element/index.scss 里 `.el-form-item { margin-bottom: 20px }` 对齐 */
  margin-bottom: 20px;

  &:last-child {
    margin-bottom: 0;
  }
}

/* 表单标签与控件：标签宽度与多数弹窗的 `label-width="105px"` 接近 */
.sk-card__label {
  flex: 0 0 90px;
}

.sk-card__control {
  flex: 0 1 260px;
  /* 控件高度按 el-input 的 40px 感观给，比默认的 13px 文本条更像输入框 */
  height: 40px;
  border-radius: 6px;
}

/* ============ 图表 ============ */
.sk-chart {
  width: 100%;
}

.sk-chart__inner {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 100%;
}

.sk-chart__axis {
  display: flex;
  flex: 1;
  align-items: flex-end;
  gap: 12px;
  /* 给底部留出 x 轴文字的位置，视觉上更像一张图表 */
  padding-bottom: 24px;
  border-bottom: 1px solid var(--el-border-color-lighter, #ebeef5);
}

/*
  柱子高度刻意写成固定值（不是随机也不是动画）：随机高度每次渲染都不同会闪，
  动画则属于"炫技"。这里只用一组有起伏的静态高度表达"这是图表占位"。
*/
.sk-chart__bar {
  flex: 1;
  --sk-bar-h: 60%;
  height: var(--sk-bar-h);

  &:nth-child(3n + 1) {
    --sk-bar-h: 42%;
  }
  &:nth-child(3n + 2) {
    --sk-bar-h: 78%;
  }
  &:nth-child(4n) {
    --sk-bar-h: 30%;
  }
}

.sk-chart__legend {
  width: 40%;
  margin-top: 16px;
}
</style>
