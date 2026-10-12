/**
 * 互动问答接口（tj-learning 的问答模块 + tj-remark 的点赞）。
 *
 * 对应后端（**网关前缀 + 子服务 `/v2` 路径**，见 `docs/api-controllers.md` §2.6 / §2.7）：
 *   - `InteractionQuestionAdminController` —— `GET /learning/v2/admin/questions/page`、`GET /{id}`、`PUT /{id}/hidden/{hidden}`
 *   - `InteractionReplyAdminController`    —— `GET /learning/v2/admin/replies/page`、`GET /{id}`、`PUT /{id}/hidden/{hidden}`
 *   - `InteractionReplyController`         —— `POST /learning/v2/replies`（回复/评论的**写**接口，问答两侧共用，没有 admin 版本）
 *   - `LikedRecordController`（tj-remark） —— `POST /remark/v2/likes`
 *
 * 两个必须写清楚的坑：
 *   1. 老项目 `tj-admin/src/api/question.js` 用的是旧网关前缀 `/ls/**`，照抄必定 404，这里全部换成 `/learning`。
 *   2. 老项目的"我来回复"提交调用 `getQuestionsReply(...)`，但该函数**既没定义也没 import**
 *      （见 `docs/tj-admin-inventory.md` §2.4.3），点保存必抛 `ReferenceError` —— 老后台这个功能
 *      从来没成功过。真实接口是 `POST /learning/v2/replies`（body `ReplyDTO`），这里直接接上，不臆造 URL。
 *
 * 字段名严格照抄后端 VO/DTO：老项目把 `answerTimes` 写成 `answerAmount`（页面永远是空列），
 * 把点赞请求体写成 `{id, liked}`（真实是 `{bizId, bizType, liked}`），这里按后端口径来。
 */
import { LEARNING_API_PREFIX, REMARK_API_PREFIX } from '@/api/prefix'
import type { ApiResponse, Id, PageDTO, PageQuery } from '@/api/types'
import request from '@/utils/request'

/** `QuestionAdminPageQuery`：管理端问题分页条件 */
export interface QuestionAdminPageQuery extends PageQuery {
  /** 课程名称关键字（后端按课程名模糊匹配） */
  courseName?: string
  /** 管理端问题状态：0 = 未查看，1 = 已查看 */
  status?: number
  /** 提问时间区间起（`yyyy-MM-dd HH:mm:ss`，后端 `@DateTimeFormat` 只认这个格式） */
  beginTime?: string
  /** 提问时间区间止 */
  endTime?: string
}

/** `QuestionAdminVO`：管理端问题列表行，同时是问题详情（`GET /{id}` 返回同一个 VO） */
export interface QuestionAdminVO {
  id: Id
  title?: string
  description?: string
  /** 回答数量（⚠️ 后端真实字段是 `answerTimes`，老项目的 `answerAmount` 在 VO 里不存在） */
  answerTimes?: number
  createTime?: string
  /** 管理端问题状态：0 = 未查看，1 = 已查看 */
  status?: number
  /** 用户端是否隐藏（管理端显示/隐藏动作的唯一依据） */
  hidden?: boolean
  userName?: string
  userIcon?: string
  courseName?: string
  teacherName?: string
  chapterName?: string
  sectionName?: string
  /** 三级分类名，以 `/` 拼接 */
  categoryName?: string
}

/** `ReplyPageQuery`：回答/评论分页条件（二选一，`questionId` 查回答、`answerId` 查评论） */
export interface ReplyPageQuery extends PageQuery {
  /** 问题 id：查该问题下的回答列表 */
  questionId?: Id
  /** 回答 id：查该回答下的评论列表 */
  answerId?: Id
}

/** `ReplyVO`：回答 / 评论列表行 */
export interface ReplyVO {
  id: Id
  content?: string
  anonymity?: boolean
  hidden?: boolean
  /** 该回答下的评论数量 */
  replyTimes?: number
  createTime?: string
  userId?: Id
  userName?: string
  userIcon?: string
  /** 回复者类型：2 = 学员，其它 = 老师 */
  userType?: number
  liked?: boolean
  /** 点赞数（后端由 remark 实时统计，查不到时为 0，不是 null） */
  likedTimes?: number
  /** 被回复人昵称（评论列表里渲染 "xx 回复 yy"） */
  targetUserName?: string
}

/** `ReplyDTO`：新增回答 / 评论的请求体（`content` 与 `questionId` 后端 `@NotNull`） */
export interface ReplyDTO {
  content: string
  /** 是否匿名，管理端固定 false */
  anonymity?: boolean
  /** 所属问题 id（必填，后端缺它直接 400） */
  questionId: Id
  /** 回复的上级回答 id：回复回答时传，评论的评论时传所属回答 id */
  answerId?: Id
  /** 被回复的那条回复 id（评论的评论才有） */
  targetReplyId?: Id
  /** 被回复人 id（评论的评论才有） */
  targetUserId?: Id
  /** 是否学生提交：管理端固定 false，代表老师回复 */
  isStudent?: boolean
}

/** 点赞业务类型（tj-remark 的 `LikeBizType`）：问答 = `QA`，笔记 = `NOTE` */
export type RemarkBizType = 'QA' | 'NOTE'

/** `LikeRecordFormDTO`：点赞/取消点赞请求体（tj-remark） */
export interface LikeRecordFormDTO {
  /** 业务 id：回答/评论传 replyId，笔记传 noteId */
  bizId: Id
  bizType: RemarkBizType
  /** true = 点赞，false = 取消点赞（同一个接口用该字段区分） */
  liked: boolean
}

// ========== 问题（管理端） ==========

/**
 * 分页查询互动问题。
 *
 * `GET /learning/v2/admin/questions/page`，query = `QuestionAdminPageQuery`，
 * 返回 `PageDTO<QuestionAdminVO>`（分页字段是 `pageNo` / `pageSize`）。
 */
export function getQuestionPage(
  params: QuestionAdminPageQuery,
): Promise<ApiResponse<PageDTO<QuestionAdminVO>>> {
  return request.get(`${LEARNING_API_PREFIX}/v2/admin/questions/page`, { params })
}

/**
 * 查询问题详情（列表页"查看"进入详情页用）。
 *
 * `GET /learning/v2/admin/questions/{id}`，返回 `QuestionAdminVO`。
 */
export function getQuestionDetail(id: Id): Promise<ApiResponse<QuestionAdminVO>> {
  return request.get(`${LEARNING_API_PREFIX}/v2/admin/questions/${id}`)
}

/**
 * 隐藏 / 显示问题。
 *
 * `PUT /learning/v2/admin/questions/{id}/hidden/{hidden}`（路径参数，不是 body），
 * `hidden = true` 隐藏（连同该问题下的回答与评价），`false` 显示。
 */
export function hideQuestion(id: Id, hidden: boolean): Promise<ApiResponse<void>> {
  return request.put(`${LEARNING_API_PREFIX}/v2/admin/questions/${id}/hidden/${hidden}`)
}

// ========== 回答 / 评论 ==========

/**
 * 分页查询回答或评论（管理端）。
 *
 * `GET /learning/v2/admin/replies/page`，query = `ReplyPageQuery`：
 * 传 `questionId` 得到该问题的回答列表，传 `answerId` 得到该回答的评论列表。
 * 返回 `PageDTO<ReplyVO>`。
 *
 * 注意：老项目这里额外传了一个 `admin: true` 参数，新后端的 `ReplyPageQuery` 没有该字段
 * （管理端身份由路径 `/v2/admin/**` 本身决定），传了会被 Spring 直接忽略，因此不再传。
 */
export function getReplyPage(params: ReplyPageQuery): Promise<ApiResponse<PageDTO<ReplyVO>>> {
  return request.get(`${LEARNING_API_PREFIX}/v2/admin/replies/page`, { params })
}

/**
 * 查询单条回答 / 评论详情（回答详情页头部用）。
 *
 * `GET /learning/v2/admin/replies/{id}`，返回 `ReplyVO`。
 */
export function getReplyDetail(id: Id): Promise<ApiResponse<ReplyVO>> {
  return request.get(`${LEARNING_API_PREFIX}/v2/admin/replies/${id}`)
}

/**
 * 隐藏 / 显示回答或评论。
 *
 * `PUT /learning/v2/admin/replies/{id}/hidden/{hidden}`（路径参数）。
 * 后端不会校验"上级问题是否隐藏"，页面侧按老项目口径自行拦一道。
 */
export function hideReply(id: Id, hidden: boolean): Promise<ApiResponse<void>> {
  return request.put(`${LEARNING_API_PREFIX}/v2/admin/replies/${id}/hidden/${hidden}`)
}

/**
 * 新增回答 / 评论（管理端"我来回复"）。
 *
 * `POST /learning/v2/replies`，body = `ReplyDTO`。
 * 回复问题：只传 `questionId`；回复某条回答：再传 `answerId`；
 * 回复某条评论：再传 `answerId`（所属回答）+ `targetReplyId` + `targetUserId`。
 */
export function saveReply(data: ReplyDTO): Promise<ApiResponse<void>> {
  return request.post(`${LEARNING_API_PREFIX}/v2/replies`, data)
}

// ========== 点赞（tj-remark） ==========

/**
 * 点赞 / 取消点赞。
 *
 * `POST /remark/v2/likes`，body = `LikeRecordFormDTO{bizId, bizType, liked}`。
 * `bizType` 必传：`QA` 对应回答/评论，`NOTE` 对应笔记 —— 不按类型隔离会把两类业务的同 id 记录混在一起。
 */
export function addLikeRecord(data: LikeRecordFormDTO): Promise<ApiResponse<void>> {
  return request.post(`${REMARK_API_PREFIX}/v2/likes`, data)
}
