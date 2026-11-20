<script setup lang="ts">
/**
 * 「数据看板（近 15 天）」图表。
 *
 * 老项目这里有四个几乎一样的组件（`coreChart` / `flowStatistics` / `userStatistics` / `tranSaction`），
 * 每个都自己发一次 `GET /ds/data/board`、自己拼 option、还都 `import { get } from 'lodash'`（项目里根本没装 lodash）。
 * 这里合并成一个组件：拉数一句、画图一句，差异全部收敛到 `chart-options.ts` 的 tab 配置里。
 */
import { computed } from 'vue'
import { useRequest } from 'vue-hooks-plus'

import { getBoardData, type EchartsVO } from '@/api/data'
import { unwrapData } from '@/api/types'
import EchartsBox from './EchartsBox.vue'
import { buildBoardOption, type BoardTabConfig } from './chart-options'

const props = defineProps<{
  /** 当前 tab 的配置（`types` 决定拉哪几项指标、怎么绑轴） */
  tab: BoardTabConfig
  /** 图表高度 */
  height?: string
}>()

const { data, loading, error, refresh } = useRequest(
  () => getBoardData({ types: props.tab.types }),
  {
    // 显式实例化泛型：打断 options → onError → mutate → 返回类型的循环推断（见 docs/migration-conventions.md §4）
    formatResult: unwrapData<EchartsVO>,
    // tab 变了要重新取数（父级即使不重新挂载组件也不会拿到上一个 tab 的数据）
    refreshDeps: [() => props.tab.types],
  },
)
// ⚠️ 不传 `initialData`：vue-hooks-plus 2.x 按**服务端原始返回**（`ApiResponse<EchartsVO>`）声明它，
// 不是按 formatResult 之后的数据声明，传了必定 `TS2769 No overload matches this call`。
// 请求失败时 data 是 undefined → 下面的 `option` 为 null → 渲染 el-empty，不画空坐标系。

/** 系列全为空时构造器返回 null → 渲染 el-empty，避免"只有坐标轴"的空画布 */
const option = computed(() => (data.value ? buildBoardOption(data.value, props.tab) : null))
</script>

<template>
  <div>
    <div class="mb-12px flex flex-wrap items-center justify-between gap-8px">
      <p class="ft-12 ft-cl-des">{{ tab.description }}</p>
      <el-button link type="primary" :loading="loading" @click="refresh">刷新看板</el-button>
    </div>
    <el-alert
      v-if="error && !loading"
      :title="option ? '刷新失败，当前显示上次读取结果。' : '数据看板加载失败，请刷新重试。'"
      type="warning"
      :closable="false"
      show-icon
    />
    <EchartsBox
      v-if="option || !error || loading"
      :option="option"
      :loading="loading"
      :height="height ?? '380px'"
      empty-text="暂无看板数据"
    />
  </div>
</template>
