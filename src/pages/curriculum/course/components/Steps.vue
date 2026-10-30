<script setup lang="ts">
/**
 * 向导步骤条。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/components/Steps.vue`：
 * `el-steps simple finish-status="success"`，只有**已走完**的步骤可以点击回跳。
 *
 * 与老项目的差异：
 *   1. 老项目的可点步骤来自 pinia 里的 `stepNum`（子组件反向写 store），
 *      这里改成父组件传下来的 `unlocked` prop，数据单向流动；
 *   2. 老项目自定义了数字图标（`<template #icon>`），`simple` 模式本身就带序号，去掉这层定制。
 */
import { WIZARD_STEPS } from '../types'

const props = defineProps<{
  /** 当前步骤下标（0 基） */
  active: number
  /** 已解锁的最大下标：`index <= unlocked` 才允许点击回跳 */
  unlocked: number
}>()

const emit = defineEmits<{ (e: 'jump', index: number): void }>()

function handleClick(index: number): void {
  if (index <= props.unlocked && index !== props.active) emit('jump', index)
}
</script>

<template>
  <el-steps :active="active" simple finish-status="success" class="marg-bt-15">
    <el-step
      v-for="(title, index) in WIZARD_STEPS"
      :key="title"
      :title="title"
      :class="index <= unlocked ? 'cur-pt' : ''"
      @click="handleClick(index)"
    />
  </el-steps>
</template>
