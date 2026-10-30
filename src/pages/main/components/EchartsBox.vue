<script setup lang="ts">
/**
 * 通用 ECharts 容器（工作台三张图表共用）。
 *
 * 为什么抽成组件：
 *   - 实例必须在 `onBeforeUnmount` 里 `dispose()`，否则切页签 / 切路由后 canvas、事件和实例缓存都会留在内存里；
 *   - 容器尺寸会变（侧边栏折叠、窗口缩放），必须跟着 `resize()`，否则图会被拉伸变形；
 *   - 数据为空时要渲染 `el-empty`，而不是"只有坐标轴、没有内容的空画布"
 *     —— 后端 `GET /data/v2/data/board` 在 Redis 没数据时返回的就是这种结构。
 *
 * 容器只负责「挂载 / 更新 / 尺寸 / 销毁」，画什么由 `option` 决定（构造见 `chart-options.ts`）。
 */
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import * as echarts from 'echarts/core'
import type { EChartsType } from 'echarts/core'

import SkeletonBlock from '@/components/SkeletonBlock.vue'
import type { ChartOption } from './chart-options'

const props = withDefaults(
  defineProps<{
    /** 图表配置；`null` 表示没有可用数据，容器渲染空状态 */
    option: ChartOption | null
    /** 容器高度（老项目各图表高度不同，交给调用方决定） */
    height?: string
    /** 空状态文案 */
    emptyText?: string
    /**
     * 是否正在取数。
     *
     * 为什么必须有这个 prop：`option` 为 `null` 有两种含义 —— "还在加载"和"确实没数据"，
     * 容器自己分不出来。不传的话加载期间会先显示「暂无数据」再换成图表（"闪空态"）。
     */
    loading?: boolean
  }>(),
  { height: '380px', emptyText: '暂无数据', loading: false },
)

const chartRef = ref<HTMLDivElement | null>(null)

/** ECharts 实例内部状态很多，用 shallowRef 避免被深度响应式代理拖慢渲染 */
const chart = shallowRef<EChartsType | null>(null)

/** 尺寸监听与 rAF 句柄（dispose 时要一起清掉，否则回调会打到已销毁的实例上） */
let resizeObserver: ResizeObserver | null = null
let frame = 0

/** 尺寸变化后重绘：用 rAF 合并连续的 resize 通知，避免 ResizeObserver 回调里 resize 造成抖动 */
function scheduleResize(): void {
  if (frame !== 0) return
  frame = requestAnimationFrame(() => {
    frame = 0
    chart.value?.resize()
  })
}

/** 按当前 option 绘制（首次调用会 init 实例） */
function render(): void {
  if (!props.option || !chartRef.value) return
  if (!chart.value) {
    chart.value = echarts.init(chartRef.value)
    // 观察容器本身：侧边栏折叠、栅格换行都会改变宽度，window.resize 是收不到的
    resizeObserver = new ResizeObserver(scheduleResize)
    resizeObserver.observe(chartRef.value)
  }
  // notMerge = true：换数据口径后系列数量会变，合并配置会残留上一次的柱子/折线
  chart.value.setOption(props.option, true)
}

/** 释放实例与监听（数据清空、组件卸载都走这里） */
function disposeChart(): void {
  resizeObserver?.disconnect()
  resizeObserver = null
  if (frame !== 0) {
    cancelAnimationFrame(frame)
    frame = 0
  }
  chart.value?.dispose()
  chart.value = null
}

onMounted(render)

onBeforeUnmount(disposeChart)

/**
 * `flush: 'post'` 而不是默认的 pre：
 * 图表容器是 `v-if` 出来的，`option` 由 null 变为有值时，必须等 DOM patch 完（ref 拿到元素）再 init。
 */
watch(
  () => props.option,
  (option) => {
    if (!option) {
      // 数据被清空（请求失败 / 后端没有统计任务）：销毁实例，别把画布留在已被移除的 DOM 上
      disposeChart()
      return
    }
    render()
  },
  { flush: 'post' },
)
</script>

<template>
  <!--
    三种状态按顺序判定，顺序不能换：
      1. 有 option → 画图；
      2. 没有 option 但 loading → 图表骨架（高度与真实图表一致，加载完不会跳）；
      3. 其余 → 空状态。
    如果先判空状态，加载期间就会闪一下「暂无数据」—— 这是后台页面最常见的"假空态"。
  -->
  <div v-if="option" ref="chartRef" class="echarts-box" :style="{ height }" />
  <SkeletonBlock v-else-if="loading" variant="chart" :height="height" />
  <el-empty v-else :description="emptyText" :image-size="90" />
</template>
<style lang="scss" scoped>
/* 写样式块的原因：容器要占满父级宽度，放在栅格里被压成 0 宽时 ECharts 会画不出来 */
.echarts-box {
  width: 100%;
}
</style>
