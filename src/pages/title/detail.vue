<script setup lang="ts">
/**
 * 题目详情（只读）。
 *
 * 对应老项目 `tj-admin/src/pages/title/detail.vue`：
 *   - `题目信息`：题干 + 选项（判断题没有选项）；
 *   - `题目统计`：题目类型 / 难易程度 / 正确答案 / 分值 / 引用次数 / 作答次数 / 正确率 / 更新人 /
 *     所属分类 / 更新时间 / 题目解析。
 *
 * 修正两处老项目的问题：
 *   - 正确答案：老项目判断题写 `answers[0] === 2 → 错误`，但表单提交的是 `1`（正确）/ `0`（错误），
 *     本项目统一走 `formatCorrectAnswer`（1 正确 / 0 错误）；
 *   - 正确率：老项目直接 `correctTimes * 100 / answerTimes`，`answerTimes` 为 0 时会算出 NaN，
 *     这里显式判零。
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRequest } from 'vue-hooks-plus'

import {
  formatCorrectAnswer,
  getDifficultyLabel,
  getQuestionTypeLabel,
  queryQuestionById,
  type QuestionDetailVO,
} from '@/api/question'
import { unwrapData } from '@/api/types'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import { numLetter } from '@/utils/format'
import { formatDateTime } from '@/utils/datetime'
import { sanitizeHtml } from '@/utils/sanitizeHtml'

definePage({ meta: { title: '题目详情' } })

const route = useRoute()
const router = useRouter()

/** 详情 id 从 query 取，一律当字符串（雪花号精度）；缺失时不发请求 */
const questionId = computed<string>(() =>
  typeof route.query.id === 'string' ? route.query.id : '',
)

const { data, loading } = useRequest(() => queryQuestionById(questionId.value), {
  ready: computed(() => questionId.value !== ''),
  formatResult: unwrapData<QuestionDetailVO>,
})

const detail = computed<QuestionDetailVO | undefined>(() => data.value)
const options = computed<string[]>(() => detail.value?.options ?? [])

/** 正确率：老项目是 `correctTimes*100/answerTimes` 保留两位，作答次数为 0 时给 0% */
const correctRate = computed<string>(() => {
  const item = detail.value
  const answerTimes = item?.answerTimes ?? 0
  if (!item || answerTimes <= 0) return '0%'
  const rate = Math.round(((item.correctTimes ?? 0) * 100 * 100) / answerTimes) / 100
  return `${rate}%`
})

function handleBack(): void {
  void router.push('/title')
}
</script>

<template>
  <div>
    <SkeletonBlock v-if="loading && !detail" variant="card" :rows="6" />
    <div v-else class="page-card">
      <template v-if="detail">
        <h3 class="ft-16 ft-wt-600 marg-bt-15">题目信息</h3>
        <div class="question-name" v-html="sanitizeHtml(detail.name ?? '')" />
        <ul v-if="detail.type !== 4 && detail.type !== 5 && options.length > 0" class="option-list">
          <li v-for="(item, index) in options" :key="index">
            {{ numLetter(index + 1) }}、{{ item }}
          </li>
        </ul>

        <h3 class="ft-16 ft-wt-600 marg-bt-15">题目统计</h3>
        <el-descriptions :column="4" border>
          <el-descriptions-item label="题目类型">
            {{ getQuestionTypeLabel(detail.type) || '--' }}
          </el-descriptions-item>
          <el-descriptions-item label="难易程度">
            {{ getDifficultyLabel(detail.difficulty) || '--' }}
          </el-descriptions-item>
          <el-descriptions-item :label="detail.type === 5 ? '参考答案' : '正确答案'">
            <div v-if="detail.type === 5 && detail.answer" v-html="sanitizeHtml(detail.answer)" />
            <span v-else>{{ formatCorrectAnswer(detail.type, detail.answer) || '--' }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="分值">{{ detail.score ?? 0 }}分</el-descriptions-item>

          <el-descriptions-item label="引用次数">{{ detail.useTimes ?? 0 }}</el-descriptions-item>
          <el-descriptions-item label="作答次数">{{
            detail.answerTimes ?? 0
          }}</el-descriptions-item>
          <el-descriptions-item label="正确率">{{ correctRate }}</el-descriptions-item>
          <el-descriptions-item label="更新人">{{ detail.updater || '--' }}</el-descriptions-item>

          <el-descriptions-item label="所属分类" :span="3">
            {{ (detail.categories ?? []).join('/') || '--' }}
          </el-descriptions-item>
          <el-descriptions-item label="更新时间">
            {{ formatDateTime(detail.updateTime) ?? '--' }}
          </el-descriptions-item>

          <el-descriptions-item label="题目解析" :span="4">
            <div v-if="detail.analysis" v-html="sanitizeHtml(detail.analysis)" />
            <span v-else>暂无解析</span>
          </el-descriptions-item>
        </el-descriptions>
      </template>
      <!-- id 缺失或后端不可用：给空状态，不白屏 -->
      <el-empty v-else description="暂无题目详情" />
    </div>

    <div class="page-card fx-ct">
      <el-button type="primary" @click="handleBack">返回</el-button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.question-name {
  margin-bottom: 15px;
  font-size: 15px;
  font-weight: 600;
  color: var(--color-font1);
  line-height: 24px;
}

.option-list li {
  margin-bottom: 8px;
  color: var(--color-font1);
  line-height: 24px;
}
</style>
