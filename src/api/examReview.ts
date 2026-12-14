/**
 * 教师端主观题人工批阅接口（tj-exam，网关前缀 `/exam`）。
 *
 * 对应后端 `ExamReviewController`（`/exam/v2/exams/reviews/**`，需 `exam:review` 权限码）：
 *   - `GET  /exam/v2/exams/reviews/page`                 待批阅/已批阅列表分页
 *   - `GET  /exam/v2/exams/reviews/{recordId}`           单份试卷批阅详情
 *   - `PUT  /exam/v2/exams/reviews/{recordId}`           提交整份试卷主观题批阅结果
 *   - `POST /exam/v2/exams/reviews/{recordId}/ai-suggest` 调用 AIGC 生成主观题建议分与评语（不落库）
 */
import { EXAM_API_PREFIX } from '@/api/prefix'
import type { ApiResponse, Id, PageDTO, PageQuery } from '@/api/types'
import request from '@/utils/request'

/** 批阅队列筛选状态：2 待批阅 / 3 已批阅 */
export const EXAM_REVIEW_STATUS = {
  PENDING: 2,
  REVIEWED: 3,
} as const

export type ExamReviewStatus = (typeof EXAM_REVIEW_STATUS)[keyof typeof EXAM_REVIEW_STATUS]

export const EXAM_REVIEW_STATUS_OPTIONS: Array<{ value: ExamReviewStatus; label: string }> = [
  { value: EXAM_REVIEW_STATUS.PENDING, label: '待批阅' },
  { value: EXAM_REVIEW_STATUS.REVIEWED, label: '已批阅' },
]

export interface ExamReviewPageQuery extends PageQuery {
  courseId?: Id
  sectionId?: Id
  /** 2 待批阅，3 已批阅；不传查全部（2 和 3） */
  status?: ExamReviewStatus
}

/** 列表行，对应后端 `ExamReviewRecordVO` */
export interface ExamReviewRecordVO {
  id: Id
  userId?: Id
  userName?: string | null
  courseId?: Id
  courseName?: string | null
  sectionId?: Id
  sectionName?: string | null
  examName?: string | null
  examType?: number
  score?: number
  totalScore?: number
  passed?: boolean | null
  status?: number
  subjectiveCount?: number
  commitTime?: string | null
  reviewerId?: Id | null
  reviewTime?: string | null
}

/** 单题快照明细，对应后端 `ExamRecordDetailItemVO` */
export interface ExamReviewDetailItemVO {
  id: Id
  questionId: Id
  questionName?: string
  questionType?: number
  options?: string[]
  answer?: string | null
  correctAnswer?: string | null
  analysis?: string | null
  score?: number
  maxScore?: number
  isCorrect?: boolean | null
  reviewComment?: string | null
}

/** 单份试卷批阅详情，对应后端 `ExamReviewDetailVO` */
export interface ExamReviewDetailVO {
  id: Id
  userId?: Id
  userName?: string | null
  courseId?: Id
  courseName?: string | null
  sectionId?: Id
  sectionName?: string | null
  examName?: string | null
  examType?: number
  score?: number
  totalScore?: number
  passed?: boolean | null
  status?: number
  duration?: number
  commitTime?: string | null
  reviewerId?: Id | null
  reviewTime?: string | null
  details?: ExamReviewDetailItemVO[]
}

/** 提交单道主观题打分 */
export interface ExamReviewItemDTO {
  detailId: Id
  score: number
  comment?: string
}

/** 一次性提交整份试卷所有主观题的打分与评语 */
export interface ExamReviewSubmitDTO {
  items: ExamReviewItemDTO[]
}

/** AI 建议分，对应后端 `ExamAiSuggestionVO` */
export interface ExamAiSuggestionVO {
  detailId: Id
  questionId?: Id
  maxScore?: number
  suggestedScore: number
  suggestedComment?: string
}

/** 提交批阅后的最终成绩，对应后端 `ExamResultVO` */
export interface ExamReviewResultVO {
  score: number
  totalScore: number
  passed: boolean | null
  status: number
  pendingSubjectiveCount: number
}

/** 分页查询主观题批阅队列 */
export function queryExamReviewPage(
  params: ExamReviewPageQuery,
): Promise<ApiResponse<PageDTO<ExamReviewRecordVO>>> {
  return request.get(`${EXAM_API_PREFIX}/v2/exams/reviews/page`, { params })
}

/** 查询单份试卷批阅详情 */
export function queryExamReviewDetail(recordId: Id): Promise<ApiResponse<ExamReviewDetailVO>> {
  return request.get(`${EXAM_API_PREFIX}/v2/exams/reviews/${recordId}`)
}

/** 提交整份试卷的主观题批阅结果 */
export function submitExamReview(
  recordId: Id,
  data: ExamReviewSubmitDTO,
): Promise<ApiResponse<ExamReviewResultVO>> {
  return request.put(`${EXAM_API_PREFIX}/v2/exams/reviews/${recordId}`, data)
}

/** 调用 AIGC 生成主观题建议得分与参考评语（大模型推理较慢，单独放宽超时至 70 秒） */
export function suggestExamReview(recordId: Id): Promise<ApiResponse<ExamAiSuggestionVO[]>> {
  return request.post(`${EXAM_API_PREFIX}/v2/exams/reviews/${recordId}/ai-suggest`, undefined, {
    timeout: 70_000,
  })
}
