/**
 * 笔记管理接口（tj-learning 的笔记审核模块）。
 *
 * 对应后端 `NoteAdminController`（`docs/api-controllers.md` §2.6）：
 *   - `GET /learning/v2/admin/notes/page`           —— 管理端笔记分页
 *   - `GET /learning/v2/admin/notes/{id}`           —— 管理端笔记详情
 *   - `PUT /learning/v2/admin/notes/{id}/hidden/{hidden}` —— 隐藏 / 显示
 *
 * 与老项目 `tj-admin/src/api/question.js` 的差异：
 *   - 前缀 `/ls/**`（旧网关）→ `/learning/v2/**`，否则 404；
 *   - 老项目把"显示/隐藏"拆成 `setNotesShow(id)` / `setNotesFolded(id)` 两个写死 `false`/`true` 的 URL，
 *     这里合并成一个带 `hidden` 参数的函数（后端本来就是同一个 `PUT .../hidden/{hidden}`）。
 */
import { LEARNING_API_PREFIX } from '@/api/prefix'
import type { ApiResponse, Id, PageDTO, PageQuery } from '@/api/types'
import request from '@/utils/request'

/** `NoteAdminPageQuery`：管理端笔记分页条件 */
export interface NoteAdminPageQuery extends PageQuery {
  /** 课程名称关键字（字段名就是 `name`，老项目标签写"课程名称"、字段也用的 `name`） */
  name?: string
  /** 是否隐藏：true = 隐藏，false = 显示（后端是 Boolean，不是 0/1） */
  hidden?: boolean
  /** 发布时间区间起（`yyyy-MM-dd HH:mm:ss`） */
  beginTime?: string
  /** 发布时间区间止 */
  endTime?: string
}

/**
 * `NoteAdminVO`：管理端笔记列表行。
 *
 * ⚠️ **后端缺口**：`NoteAdminVO` 实际只返回 `id / courseName / chapterName / sectionName /
 * content / hidden / authorName / createTime`，**没有** `usedTimes`（引用次数）与 `likedTimes`（点赞次数）。
 * 老后台这两列一个读 `usedTimes`（永远空）、一个读 `answerAmount`（VO 里根本不存在，永远显示 0），
 * 见 `docs/tj-admin-inventory.md` §2.5.1。这里按**真实字段名**声明为可选：
 * 列表页照旧渲染这两列，取不到就是 0，等后端在 `NoteAdminVO` 上补字段即可自动生效，
 * 不需要前端再改（`likedTimes` 在学员端 `NoteVO` 上是存在的，字段名以它为准）。
 */
export interface NoteAdminVO {
  id: Id
  courseName?: string
  chapterName?: string
  sectionName?: string
  content?: string
  hidden?: boolean
  authorName?: string
  createTime?: string
  /** 引用次数（⚠️ 见上：`NoteAdminVO` 暂未返回） */
  usedTimes?: number
  /** 点赞次数（⚠️ 见上：`NoteAdminVO` 暂未返回，真实字段名与 `NoteVO.likedTimes` 一致） */
  likedTimes?: number
}

/** `NoteAdminDetailVO`：管理端笔记详情 */
export interface NoteAdminDetailVO {
  id: Id
  courseName?: string
  chapterName?: string
  sectionName?: string
  /** 课程分类名，以 `/` 拼接 */
  categoryNames?: string
  content?: string
  /** 记录笔记时的视频播放时间，单位**秒**（页面用 `formatSeconds` 展示） */
  noteMoment?: number
  /** 被采集（引用）次数 */
  usedTimes?: number
  hidden?: boolean
  authorName?: string
  authorPhone?: string
  createTime?: string
  /** 采集过该笔记的用户名集合 */
  gathers?: string[]
}

/**
 * 分页查询笔记（管理端）。
 *
 * `GET /learning/v2/admin/notes/page`，query = `NoteAdminPageQuery`，返回 `PageDTO<NoteAdminVO>`。
 */
export function getNotePage(
  params: NoteAdminPageQuery,
): Promise<ApiResponse<PageDTO<NoteAdminVO>>> {
  return request.get(`${LEARNING_API_PREFIX}/v2/admin/notes/page`, { params })
}

/**
 * 查询笔记详情。
 *
 * `GET /learning/v2/admin/notes/{id}`，返回 `NoteAdminDetailVO`。
 *
 * 老项目详情页拿到数据后又调了一个**未定义**的 `getCourseOrderData(orderDetailId)`
 * （`ReferenceError`，页面必崩，见 inventory §2.5.2）；笔记详情接口不返回 `orderDetailId`，
 * 这里不复刻那个跳订单详情的分支，只渲染笔记自身的信息。
 */
export function getNoteDetail(id: Id): Promise<ApiResponse<NoteAdminDetailVO>> {
  return request.get(`${LEARNING_API_PREFIX}/v2/admin/notes/${id}`)
}

/**
 * 隐藏 / 显示笔记。
 *
 * `PUT /learning/v2/admin/notes/{id}/hidden/{hidden}`（路径参数），
 * `hidden = true` 隐藏，`false` 显示。
 */
export function hideNote(id: Id, hidden: boolean): Promise<ApiResponse<void>> {
  return request.put(`${LEARNING_API_PREFIX}/v2/admin/notes/${id}/hidden/${hidden}`)
}
