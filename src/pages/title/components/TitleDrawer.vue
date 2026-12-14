<script setup lang="ts">
/**
 * 题目信息抽屉（点列表里的题目名称打开）。
 *
 * 对应老项目 `tj-admin/src/pages/title/components/titledRawer.vue`：
 *   - 题干、选项（A/B/C… 用 `numLetter` 生成）、正确答案、答案解析；
 *   - 抽屉底部是老项目的分类面包屑（`cates[].firstCateName/...`），新后端 `QuestionDetailVO`
 *     只给 `categories: string[]`（一、二、三级各一条），所以直接平铺展示；
 *   - 正确答案统一走 `formatCorrectAnswer`（判断题 1 正确 / 0 错误，与表单提交口径一致；
 *     老项目这里写的是 `answers[0] === 1 ? 正确 : 错误`，而详情页写的是 `=== 2`，两边不一致）。
 */
import { computed, watch } from 'vue'
import { useRequest } from 'vue-hooks-plus'

import { formatCorrectAnswer, queryQuestionById, type QuestionDetailVO } from '@/api/question'
import { unwrapData } from '@/api/types'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import { numLetter } from '@/utils/format'
import { sanitizeHtml } from '@/utils/sanitizeHtml'

const props = defineProps<{
  visible: boolean
  /** 题目 id：雪花号按字符串透传 */
  questionId: string
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
}>()

const visible = computed<boolean>({
  get: () => props.visible,
  set: (value) => emit('update:visible', value),
})

const { data, loading, refresh } = useRequest(() => queryQuestionById(props.questionId), {
  ready: computed(() => props.visible && props.questionId !== ''),
  formatResult: unwrapData<QuestionDetailVO>,
})

const detail = computed<QuestionDetailVO | undefined>(() => data.value)
const options = computed<string[]>(() => detail.value?.options ?? [])

/** 答案解析空串按老项目显示"暂无" */
const analysisText = computed<string>(() => detail.value?.analysis || '暂无')

// ready 只在 false → true 时自动执行，同一条题第二次打开抽屉要手动重取
watch(
  () => [props.visible, props.questionId],
  () => {
    if (!props.visible || props.questionId === '') return
    void refresh()
  },
)
</script>

<template>
  <el-drawer v-model="visible" title="题目信息" size="45%">
    <div class="drawer-body">
      <template v-if="detail">
        <div class="ft-16 ft-wt-600 marg-bt-15" v-html="sanitizeHtml(detail.name ?? '')" />
        <ul v-if="options.length > 0" class="option-list">
          <li v-for="(item, index) in options" :key="index">
            {{ numLetter(index + 1) }}、{{ item }}
          </li>
        </ul>
        <div class="info-row">
          <span class="info-label">{{ detail.type === 5 ? '参考答案：' : '正确答案：' }}</span>
          <div v-if="detail.type === 5 && detail.answer" v-html="sanitizeHtml(detail.answer)" />
          <span v-else>{{ formatCorrectAnswer(detail.type, detail.answer) || '--' }}</span>
        </div>
        <div class="info-row">
          <span class="info-label">答案解析：</span>
          <div v-if="detail.analysis" v-html="sanitizeHtml(detail.analysis)" />
          <span v-else>{{ analysisText }}</span>
        </div>
      </template>

      <!--
        首屏骨架：抽屉是"点开就看"的场景，`v-loading` 的转圈遮罩在空白抽屉上很突兀，
        用骨架先把「题干 + 若干选项 + 两行信息」的位置占住，视觉上更接近"内容马上就出来"。
        注意这里**不能**沿用原来的 `v-else` 空状态 —— 它在 loading 期间就会渲染，
        会先闪一下"暂无题目详情"再被遮罩盖住。
      -->
      <SkeletonBlock v-else-if="loading" variant="card" :rows="5" />

      <el-empty v-else description="暂无题目详情" />
    </div>

    <template #footer>
      <div v-if="detail?.categories?.length" class="ft-14 ft-cl-2">
        <div v-for="(item, index) in detail.categories" :key="index">{{ item }}</div>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped lang="scss">
.drawer-body {
  min-height: 200px;
  font-size: 14px;
  color: var(--color-font1);
}

.option-list li {
  margin-bottom: 8px;
  line-height: 24px;
}

.info-row {
  display: flex;
  margin-bottom: 12px;
  line-height: 24px;
}

.info-label {
  flex: 0 0 76px;
  color: var(--color-font2);
}
</style>
