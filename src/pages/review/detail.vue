<script setup lang="ts">
/**
 * 教师端单份试卷主观题批阅详情（`/review/detail?id=<recordId>`）。
 *
 * 流程：
 *   1. 拉取试卷详情（客观题已自动判分，主观题待人工打分）；
 *   2. 教师可点击「AI 辅助打分」调用 AIGC 为主观题预填建议得分与参考评语（仅预填表单，不落库）；
 *   3. 教师复核调整每道主观题的得分（0 ~ maxScore）与评语后点击「提交批阅」，
 *      后端重算总分与通过状态，并通过站内信通知学员。
 */
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import {
  EXAM_REVIEW_STATUS,
  queryExamReviewDetail,
  submitExamReview,
  suggestExamReview,
  type ExamReviewDetailItemVO,
  type ExamReviewDetailVO,
  type ExamReviewItemDTO,
} from '@/api/examReview'
import { formatCorrectAnswer, getQuestionTypeLabel } from '@/api/question'
import { unwrapData } from '@/api/types'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import { sanitizeHtml } from '@/utils/sanitizeHtml'

definePage({ meta: { title: '试卷批阅详情', hidden: true } })

const route = useRoute()
const router = useRouter()

const recordId = computed<string>(() => (typeof route.query.id === 'string' ? route.query.id : ''))

interface SubjectiveGradeDraft {
  score: number | undefined
  comment: string
  aiSuggested: boolean
}

/** 按 detailId 维护每道主观题的批阅草稿 */
const drafts = reactive<Record<string, SubjectiveGradeDraft>>({})

function initDrafts(detail: ExamReviewDetailVO | undefined): void {
  for (const key of Object.keys(drafts)) {
    delete drafts[key]
  }
  const items = detail?.details ?? []
  for (const item of items) {
    if (item.questionType !== 5) continue
    const key = String(item.id)
    drafts[key] = {
      score: detail?.status === EXAM_REVIEW_STATUS.REVIEWED ? (item.score ?? 0) : undefined,
      comment: item.reviewComment ?? '',
      aiSuggested: false,
    }
  }
}

const { data, loading, refresh } = useRequest(() => queryExamReviewDetail(recordId.value), {
  ready: computed(() => recordId.value !== ''),
  formatResult: unwrapData<ExamReviewDetailVO>,
  onSuccess: initDrafts,
})

const details = computed<ExamReviewDetailItemVO[]>(() => data.value?.details ?? [])
const subjectiveItems = computed<ExamReviewDetailItemVO[]>(() =>
  details.value.filter((item) => item.questionType === 5),
)
const objectiveItems = computed<ExamReviewDetailItemVO[]>(() =>
  details.value.filter((item) => item.questionType !== 5),
)

const isPending = computed<boolean>(() => data.value?.status === EXAM_REVIEW_STATUS.PENDING)
const isReviewed = computed<boolean>(() => data.value?.status === EXAM_REVIEW_STATUS.REVIEWED)

const objectiveScoreSum = computed<number>(() =>
  objectiveItems.value.reduce((sum, item) => sum + (item.score ?? 0), 0),
)

const draftSubjectiveSum = computed<number>(() =>
  subjectiveItems.value.reduce((sum, item) => {
    const score = drafts[String(item.id)]?.score
    return sum + (typeof score === 'number' && !Number.isNaN(score) ? score : 0)
  }, 0),
)

const totalScore = computed<number>(() => data.value?.totalScore ?? 0)

/** 预计最终总分（待批阅时实时预览；已批阅直接展示落库总分） */
const previewFinalScore = computed<number>(() =>
  isPending.value ? objectiveScoreSum.value + draftSubjectiveSum.value : (data.value?.score ?? 0),
)

const previewPassed = computed<boolean>(
  () => totalScore.value > 0 && previewFinalScore.value * 100 >= totalScore.value * 60,
)

const allSubjectiveScored = computed<boolean>(() =>
  subjectiveItems.value.every((item) => {
    const score = drafts[String(item.id)]?.score
    const maxScore = item.maxScore ?? 0
    return typeof score === 'number' && Number.isInteger(score) && score >= 0 && score <= maxScore
  }),
)

const aiLoading = ref(false)
const submitting = ref(false)
const showObjective = ref(false)

function getDraft(item: ExamReviewDetailItemVO): SubjectiveGradeDraft {
  const key = String(item.id)
  if (!drafts[key]) {
    drafts[key] = { score: undefined, comment: '', aiSuggested: false }
  }
  return drafts[key]
}

function quickSetScore(item: ExamReviewDetailItemVO, score: number): void {
  const draft = getDraft(item)
  draft.score = score
  draft.aiSuggested = false
}

/** 调用 AIGC 生成建议得分与参考评语（只预填表单，教师确认后提交） */
async function handleAiSuggest(): Promise<void> {
  if (!recordId.value || aiLoading.value || !isPending.value) return
  aiLoading.value = true
  try {
    const res = await suggestExamReview(recordId.value)
    const suggestions = res.data ?? []
    if (suggestions.length === 0) {
      ElMessage.warning('AI 未返回建议分，请手动打分')
      return
    }
    for (const suggestion of suggestions) {
      const key = String(suggestion.detailId)
      const target = subjectiveItems.value.find((item) => String(item.id) === key)
      if (!target) continue
      const maxScore = target.maxScore ?? 0
      const clamped = Math.max(0, Math.min(maxScore, Math.round(suggestion.suggestedScore ?? 0)))
      const draft = getDraft(target)
      draft.score = clamped
      draft.comment = suggestion.suggestedComment ?? ''
      draft.aiSuggested = true
    }
    ElMessage.success('已填充 AI 建议分与参考评语，请复核调整后提交')
  } catch {
    // 错误提示由响应拦截器统一弹出（如 AI 未启用 / 额度用完）
  } finally {
    aiLoading.value = false
  }
}

/** 一次性提交整份试卷所有主观题的打分与评语 */
async function handleSubmitReview(): Promise<void> {
  if (!recordId.value || submitting.value || !isPending.value) return
  if (subjectiveItems.value.length === 0) {
    ElMessage.warning('本试卷没有需要批阅的主观题')
    return
  }

  const items: ExamReviewItemDTO[] = []
  for (let i = 0; i < subjectiveItems.value.length; i += 1) {
    const detail = subjectiveItems.value[i]!
    const draft = getDraft(detail)
    const maxScore = detail.maxScore ?? 0
    if (
      draft.score === undefined ||
      !Number.isInteger(draft.score) ||
      draft.score < 0 ||
      draft.score > maxScore
    ) {
      ElMessage.warning(`第 ${i + 1} 道主观题得分必须为 0 ～ ${maxScore} 之间的整数`)
      return
    }
    items.push({
      detailId: detail.id,
      score: draft.score,
      comment: draft.comment.trim() || undefined,
    })
  }

  try {
    await ElMessageBox.confirm(
      `确认提交批阅结果？提交后预计总分 ${previewFinalScore.value} / ${totalScore.value}（${previewPassed.value ? '通过' : '未通过'}），结果不可撤回并将通知学员。`,
      '确认提交批阅',
      {
        confirmButtonText: '确认提交',
        cancelButtonText: '再检查一下',
        type: 'warning',
      },
    )
  } catch {
    return
  }

  submitting.value = true
  try {
    const res = await submitExamReview(recordId.value, { items })
    const result = res.data
    ElMessage.success(
      result
        ? `批阅完成！最终得分 ${result.score} / ${result.totalScore}（${result.passed ? '已通过' : '未通过'}）`
        : '批阅提交成功',
    )
    void refresh()
  } catch {
    // 错误提示由响应拦截器统一弹出（含并发抢占提示）
  } finally {
    submitting.value = false
  }
}

function handleBack(): void {
  void router.push('/review')
}
</script>

<template>
  <SkeletonBlock v-if="loading && !data" variant="card" :rows="8" />

  <div v-else-if="data" v-loading="loading">
    <!-- 顶部试卷概况 + 操作栏 -->
    <div class="page-card">
      <div class="fx-sb fx-al-ct marg-bt-15 flex-wrap gap-10px">
        <div class="fx-al-ct gap-10px">
          <el-button @click="handleBack">返回列表</el-button>
          <span class="ft-18 ft-wt-600">{{ data.examName || data.sectionName || '试卷批阅' }}</span>
          <el-tag v-if="isPending" type="warning" effect="light">待批阅</el-tag>
          <el-tag v-else-if="isReviewed" type="success" effect="light">已批阅</el-tag>
          <el-tag
            v-if="!isPending && data.passed !== null && data.passed !== undefined"
            :type="data.passed ? 'success' : 'danger'"
            effect="plain"
          >
            {{ data.passed ? '已通过' : '未通过' }}
          </el-tag>
        </div>

        <div v-if="isPending" class="fx-al-ct gap-10px">
          <span class="ft-14 text-ink-2">
            预计总分：
            <strong class="ft-16">{{ previewFinalScore }} / {{ totalScore }}</strong>
            （{{ previewPassed ? '预计通过' : '预计未通过' }}）
          </span>
          <el-button
            type="primary"
            plain
            :loading="aiLoading"
            :disabled="submitting || subjectiveItems.length === 0"
            @click="handleAiSuggest"
          >
            {{ aiLoading ? 'AI 评分中…' : 'AI 辅助打分' }}
          </el-button>
          <el-button
            type="primary"
            :loading="submitting"
            :disabled="aiLoading || !allSubjectiveScored"
            @click="handleSubmitReview"
          >
            提交批阅
          </el-button>
        </div>
      </div>

      <el-descriptions :column="3" border>
        <el-descriptions-item label="所属课程">{{ data.courseName || '--' }}</el-descriptions-item>
        <el-descriptions-item label="小节名称">{{ data.sectionName || '--' }}</el-descriptions-item>
        <el-descriptions-item label="学员">
          {{ data.userName || (data.userId ? `ID: ${data.userId}` : '--') }}
        </el-descriptions-item>
        <el-descriptions-item label="交卷时间">{{ data.commitTime || '--' }}</el-descriptions-item>
        <el-descriptions-item label="批阅时间">{{ data.reviewTime || '--' }}</el-descriptions-item>
        <el-descriptions-item label="当前得分">
          {{ data.score ?? 0 }} / {{ totalScore }}（客观题已得 {{ objectiveScoreSum }} 分）
        </el-descriptions-item>
      </el-descriptions>
    </div>

    <!-- 主观题批阅区 -->
    <div class="page-card">
      <div class="fx-sb fx-al-ct marg-bt-15">
        <span class="ft-16 ft-wt-600">主观题（共 {{ subjectiveItems.length }} 题）</span>
        <span v-if="isPending" class="ft-12 text-ink-3">
          AI 建议分仅供参考，提交前请逐题复核并确认最终得分
        </span>
      </div>

      <el-empty v-if="subjectiveItems.length === 0" description="本试卷无主观题" />

      <div v-else class="review-question-list">
        <div v-for="(item, index) in subjectiveItems" :key="item.id" class="review-question-card">
          <div class="fx-sb fx-al-ct marg-bt-10">
            <div class="ft-15 ft-wt-600">
              <span>主观题 {{ index + 1 }}：</span>
              <span v-html="sanitizeHtml(item.questionName ?? '')" />
            </div>
            <el-tag type="info" effect="plain">满分 {{ item.maxScore ?? 0 }} 分</el-tag>
          </div>

          <div class="answer-box answer-box--student">
            <div class="answer-label">学员作答</div>
            <div v-if="item.answer" class="answer-content" v-html="sanitizeHtml(item.answer)" />
            <div v-else class="answer-content">（未作答）</div>
          </div>

          <div v-if="item.correctAnswer || item.analysis" class="answer-box answer-box--ref">
            <div v-if="item.correctAnswer" class="marg-bt-6">
              <div class="answer-label">参考答案</div>
              <div class="answer-content" v-html="sanitizeHtml(item.correctAnswer)" />
            </div>
            <div v-if="item.analysis">
              <div class="answer-label">答案解析</div>
              <div class="answer-content" v-html="sanitizeHtml(item.analysis)" />
            </div>
          </div>

          <!-- 待批阅：可编辑打分与评语 -->
          <div v-if="isPending" class="grade-panel">
            <div class="fx-al-ct marg-bt-10 flex-wrap gap-10px">
              <span class="ft-14 ft-wt-600">本题给分：</span>
              <el-input-number
                v-model="getDraft(item).score"
                :min="0"
                :max="item.maxScore ?? 0"
                :step="1"
                :precision="0"
                placeholder="请输入分数"
              />
              <span class="ft-12 text-ink-3">/ {{ item.maxScore ?? 0 }} 分</span>
              <el-button size="small" @click="quickSetScore(item, item.maxScore ?? 0)">
                满分
              </el-button>
              <el-button size="small" @click="quickSetScore(item, 0)">0 分</el-button>
              <el-tag v-if="getDraft(item).aiSuggested" type="primary" size="small" effect="light">
                AI 建议（待确认）
              </el-tag>
            </div>
            <el-input
              v-model="getDraft(item).comment"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              placeholder="填写批阅评语（可选，将展示给学员）"
            />
          </div>

          <!-- 已批阅：只读展示 -->
          <div v-else class="grade-panel grade-panel--readonly">
            <div class="marg-bt-6 ft-14">
              <strong>批阅得分：</strong>
              <span>{{ item.score ?? 0 }} / {{ item.maxScore ?? 0 }} 分</span>
            </div>
            <div v-if="item.reviewComment" class="ft-14">
              <strong>批阅评语：</strong>
              <span class="whitespace-pre-wrap">{{ item.reviewComment }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 客观题明细（默认折叠，便于教师核对整卷表现） -->
    <div v-if="objectiveItems.length > 0" class="page-card">
      <div class="fx-sb fx-al-ct">
        <span class="ft-16 ft-wt-600">
          客观题自动判分明细（共 {{ objectiveItems.length }} 题，已得 {{ objectiveScoreSum }} 分）
        </span>
        <el-button link type="primary" @click="showObjective = !showObjective">
          {{ showObjective ? '收起' : '展开查看' }}
        </el-button>
      </div>

      <el-table v-if="showObjective" :data="objectiveItems" border stripe class="marg-tp-15">
        <el-table-column type="index" label="#" width="60" align="center" />
        <el-table-column label="题型" width="110" align="center">
          <template #default="{ row }">{{
            getQuestionTypeLabel(row.questionType) || '--'
          }}</template>
        </el-table-column>
        <el-table-column label="题干" min-width="260">
          <template #default="{ row }">
            <span v-html="sanitizeHtml(row.questionName ?? '')" />
          </template>
        </el-table-column>
        <el-table-column label="学员答案" width="130" align="center">
          <template #default="{ row }">
            {{ formatCorrectAnswer(row.questionType, row.answer) || '未作答' }}
          </template>
        </el-table-column>
        <el-table-column label="正确答案" width="130" align="center">
          <template #default="{ row }">
            {{ formatCorrectAnswer(row.questionType, row.correctAnswer) || '--' }}
          </template>
        </el-table-column>
        <el-table-column label="得分" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="row.isCorrect ? 'success' : 'danger'" effect="plain">
              {{ row.score ?? 0 }} / {{ row.maxScore ?? 0 }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>

  <div v-else class="page-card">
    <el-empty description="未找到该考试记录" />
    <div class="fx-ct marg-tp-15">
      <el-button @click="handleBack">返回列表</el-button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.review-question-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.review-question-card {
  padding: 16px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  background: var(--el-bg-color);
}

.answer-box {
  margin-bottom: 12px;
  padding: 12px 14px;
  border-radius: 4px;
  font-size: 14px;
  line-height: 1.6;
}

.answer-box--student {
  background: #f8fafc;
  border-left: 3px solid var(--el-color-primary);
}

.answer-box--ref {
  background: #f0fdf4;
  border-left: 3px solid var(--el-color-success);
}

.answer-label {
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 4px;
}

.answer-content {
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--el-text-color-regular);
}

.grade-panel {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--el-border-color);
}

.grade-panel--readonly {
  background: #fafafa;
  padding: 10px 12px;
  border-radius: 4px;
  border-top: 0;
}
</style>
