<script setup lang="ts">
/**
 * 课程向导（新建 / 编辑）—— 5 步：基本信息 → 课程目录 → 课程视频 → 课程题目 → 课程老师。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/add.vue`：
 *   - 顶部步骤条 + 当前步骤标题与合规提示，中间只渲染当前步骤组件，底部 取消 / 上一步 / 保存并返回 / 保存并下一步；
 *   - 第 1 步保存后拿到后端生成的课程 id，后面几步都带着同一个 id 保存（`?id=` 表示编辑）；
 *   - 保存并返回 → 回列表页；保存并下一步 → 推进到下一步。
 *
 * 与老项目的差异：
 *   1. `active` 只存在组件状态里 —— 老项目写 `localStorage.active`，会导致"上次编辑到第 3 步，
 *      这次新建课程直接从第 3 步开始"；
 *   2. 老项目"上一步"是 `router.push('/curriculum/add/{id}')` 触发整页重挂载，这里只切 `active`，
 *      子步骤靠 `:key` 保证切回来时重新取数；
 *   3. 老项目子步骤自己 `router.push` 回列表，这里统一由父组件决定跳转（子组件只 emit 意图）。
 */
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'

import type { Id } from '@/api/types'

import StepBaseInfo from './components/StepBaseInfo.vue'
import StepCatalogue from './components/StepCatalogue.vue'
import StepTeacher from './components/StepTeacher.vue'
import StepTopic from './components/StepTopic.vue'
import StepVideo from './components/StepVideo.vue'
import Steps from './components/Steps.vue'
import WizardTitle from './components/WizardTitle.vue'
import { toWizardStep, type StepSubmitter, type WizardSaveMode, type WizardStep } from './types'

definePage({ meta: { title: '课程管理', hidden: true } })

const route = useRoute()
const router = useRouter()

/** 读取课程 id：`?id=` 是雪花号，原样当字符串用，绝不做 `Number()` */
function readCourseId(): Id | undefined {
  const id = route.query.id
  if (typeof id !== 'string' || id === '' || id === 'null') return undefined
  return id
}

/** 课程 id：有值 = 编辑已有课程；undefined = 新建（老项目用 `/curriculum/add/null` 表示新建） */
const courseId = ref<Id | undefined>(readCourseId())

/** 当前步骤 */
const active = ref<WizardStep>(0)
/** 已解锁的最大步骤下标：只有走完的步骤能点击回跳 */
const unlocked = ref(0)
/** 保存中：防止连点重复提交（老项目用 `v-preventReClick` 指令，这里用 loading 态） */
const saving = ref(false)

/**
 * 各步骤组件的模板 ref。
 *
 * 用 `StepSubmitter` 这个窄接口（子组件 `defineExpose({ submit })`）而不是
 * `ComponentExposed` —— vue 3.5 的 `vue` 包并不导出后者，见 `types.ts` 的说明。
 */
const baseInfoRef = ref<StepSubmitter | null>(null)
const catalogueRef = ref<StepSubmitter | null>(null)
const videoRef = ref<StepSubmitter | null>(null)
const topicRef = ref<StepSubmitter | null>(null)
const teacherRef = ref<StepSubmitter | null>(null)

/** 第 1 步拿到课程 id 后同步到 URL，刷新页面还能落在同一门课上（老项目是 `/curriculum/add/{id}`） */
function handleSaved(id: Id): void {
  courseId.value = id
  void router.replace({ path: '/curriculum/course/add', query: { id: String(id) } })
}

/** 详情里带着的 `step`（已完成步数）→ 解锁到那一步并直接跳过去（老项目 Steps 的 onMounted 行为） */
function handleStepLoaded(step: number): void {
  const last = toWizardStep(step - 1)
  if (last <= 0 || last <= unlocked.value) return
  unlocked.value = last
  active.value = last
}

/** 子步骤保存成功的统一回调 */
function goNext(): void {
  const next = toWizardStep(active.value + 1)
  unlocked.value = Math.max(unlocked.value, next)
  active.value = next
}

function handleJump(index: number): void {
  active.value = toWizardStep(index)
}

function handleBack(): void {
  if (active.value === 0) return
  active.value = toWizardStep(active.value - 1)
}

/** 调当前步骤的保存；具体校验、提示、跳转意图都由子步骤决定 */
async function handleSubmit(mode: WizardSaveMode): Promise<void> {
  if (saving.value) return
  saving.value = true
  try {
    switch (active.value) {
      case 0:
        await baseInfoRef.value?.submit(mode)
        break
      case 1:
        await catalogueRef.value?.submit(mode)
        break
      case 2:
        await videoRef.value?.submit(mode)
        break
      case 3:
        await topicRef.value?.submit(mode)
        break
      default:
        await teacherRef.value?.submit(mode)
    }
  } finally {
    saving.value = false
  }
}

/** 保存并返回列表 */
function backToList(): void {
  void router.push('/curriculum/course')
}

/** 取消：有未保存内容的二次确认（文案与老项目一致） */
function handleCancel(): void {
  ElMessageBox.confirm('此操作将不会保存您所做的更改，是否继续？', '取消编辑', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning',
  })
    .then(() => backToList())
    .catch(() => {
      // 用户点了取消：留在当前页
    })
}
</script>

<template>
  <div>
    <div class="page-card">
      <Steps :active="active" :unlocked="unlocked" @jump="handleJump" />
      <WizardTitle :active="active" />

      <!-- 每次切换步骤都重新挂载：切回来时会重新取一次后端数据，避免用到上一轮的本地状态 -->
      <StepBaseInfo
        v-if="active === 0"
        ref="baseInfoRef"
        :course-id="courseId"
        @saved="handleSaved"
        @next="goNext"
        @back="backToList"
        @step-loaded="handleStepLoaded"
      />

      <StepCatalogue
        v-if="active === 1"
        ref="catalogueRef"
        :course-id="courseId"
        @next="goNext"
        @back="backToList"
      />

      <StepVideo
        v-if="active === 2"
        ref="videoRef"
        :course-id="courseId"
        @next="goNext"
        @back="backToList"
      />

      <StepTopic
        v-if="active === 3"
        ref="topicRef"
        :course-id="courseId"
        @next="goNext"
        @back="backToList"
      />

      <StepTeacher
        v-if="active === 4"
        ref="teacherRef"
        :course-id="courseId"
        @next="backToList"
        @back="backToList"
      />
    </div>

    <div class="page-card fx-ct">
      <el-button @click="handleCancel">取消</el-button>
      <el-button v-if="active !== 0" @click="handleBack">上一步</el-button>
      <el-button :loading="saving" @click="handleSubmit('getback')">保存并返回</el-button>
      <el-button v-if="active !== 4" type="primary" :loading="saving" @click="handleSubmit('next')">
        保存并下一步
      </el-button>
    </div>
  </div>
</template>
