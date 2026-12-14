/**
 * 课程接口（tj-course，网关前缀 `/course`）。
 *
 * 对应后端：
 *   - `CourseController` `/course/v2/courses/**`（课程列表、上/下架、5 步向导的保存）
 *   - `CatalogueController` `/course/v2/catalogues/**`（目录批量查询，本模块暂未用到）
 *
 * 字段名严格照抄后端 VO/DTO（`docs/api-controllers.md` §2.0 / §2.3），不做"更好听"的重命名。
 * 注意老项目 `tj-admin/src/api/curriculum.js` 的前缀是废弃的 `/cs/**`，照抄必定 404。
 *
 * 媒资（`/media/**`）与题目（`/exam/**`）的接口不放在这里 —— 它们分别属于媒资管理与题库模块，
 * 本模块只在向导的"课程视频 / 课程题目"两步里以只读方式调用，见对应页面内的内联请求与注释。
 */
import { COURSE_API_PREFIX } from '@/api/prefix'
import { unwrapData, type ApiResponse, type Id, type PageDTO, type PageQuery } from '@/api/types'
import request from '@/utils/request'

// ========== 类型（与后端 DTO / VO 一一对应） ==========

/**
 * `CoursePageQuery`：课程列表查询条件。
 *
 * 分类 id 与时间区间可以同时传（后端全部支持），不要照抄老项目那个 if/else
 * —— 老代码里分类与时间是互斥分支，同时填两个筛选条件时只有分类生效。
 */
export interface CoursePageQuery extends PageQuery {
  keyword?: string
  firstCateId?: Id
  secondCateId?: Id
  thirdCateId?: Id
  /** 是否免费：`true` 免费（对应售卖模式 0），`false` 付费 */
  free?: boolean
  /** 课程状态：1 待上架 / 2 已上架 / 3 已下架 / 4 已完结 */
  status?: number
  courseType?: number
  beginTime?: string
  endTime?: string
}

/** `CoursePageVO`：课程列表行 */
export interface CoursePageVO {
  id: Id
  version: number
  name?: string
  /** 价格，单位**分** */
  price?: number
  coverUrl?: string
  /** 所属分类的中文路径，后端直接给字符串 */
  categories?: string
  /** 课时（小节数） */
  sections?: number
  /** 报名人数 */
  sold?: number
  /** 评分：后端给的是 0-50，展示时要 /10 */
  score?: number
  status?: number
  updaterName?: string
  updateTime?: string
  /** 已完成到第几步（1-5），用于控制向导里可点击的步骤 */
  step?: number
  publishTime?: string
  purchaseEndTime?: string
}

/** `CourseBaseInfoSaveDTO`：课程基本信息保存请求体 */
export interface CourseBaseInfoSaveDTO {
  id?: Id
  /** 编辑已有草稿时带上读取的版本。 */
  version?: number
  name?: string
  /** 三级分类 id（只传最末一级） */
  thirdCateId?: Id
  coverUrl?: string
  /** `true` 免费；对应售卖模式 0 */
  free?: boolean
  /** 价格，单位**分** */
  price?: number
  purchaseStartTime?: string
  purchaseEndTime?: string
  introduce?: string
  usePeople?: string
  detail?: string
  /** 学习有效期（月）；`9999` 表示永久 */
  validDuration?: number
}

/** `CourseSaveVO`：基本信息保存结果 */
export interface CourseSaveVO {
  id: Id
  version: number
}

/** `CourseBaseInfoVO`：课程基本信息（编辑回填 / 详情页） */
export interface CourseBaseInfoVO {
  id: Id
  version?: number
  firstCateId?: Id
  secondCateId?: Id
  thirdCateId?: Id
  creater?: Id
  createrName?: string
  createTime?: string
  coverUrl?: string
  updateTime?: string
  updater?: Id
  updaterName?: string
  /** 课时总数 */
  cataTotalNum?: number
  /** 课程评分（后端字段名就是 `coureScore`，拼写错误但不要改） */
  coureScore?: number
  score?: number
  enrollNum?: number
  studyNum?: number
  refundNum?: number
  /** 课程实付金额，单位**分** */
  realPayAmount?: number
  name?: string
  /** 分类中文路径，`canUpdate === false` 时用它代替级联选择器 */
  cateNames?: string
  price?: number
  purchaseStartTime?: string
  purchaseEndTime?: string
  validDuration?: number
  introduce?: string
  usePeople?: string
  detail?: string
  /** 是否允许修改：已上架/已完结的课程不可改基本信息 */
  canUpdate?: boolean
  free?: boolean
  /** 已完成到第几步（1-5） */
  step?: number
  status?: number
}

/** `CataVO`：章 / 小节（`type` 1 章、2 小节、3 阶段考试） */
export interface CataVO {
  id?: Id | null
  /** 前端新增、后端还没返回 id 时的自定义标识（保存后失效） */
  subId?: string | number
  index?: number | null
  name?: string
  mediaDuration?: number
  trailer?: boolean
  mediaName?: string
  mediaId?: Id | null
  type?: number
  /** 小节绑定题目数量 */
  subjectNum?: number
  totalScore?: number
  canUpdate?: boolean
  sections?: CataVO[]
  /** 已上架的序号上限：小于等于它的章/小节不允许再移动 */
  maxIndexOnShelf?: number
  maxSectionIndexOnShelf?: number
  /** 小节已绑定的题目 id（取题目接口后合并进来，保存题目时用） */
  subjectIds?: Id[]
  /** 该章是否已有阶段考试（老项目的 `isCheck`） */
  isCheck?: boolean
  /** 名称是否处于行内编辑态（纯 UI 状态） */
  isEdit?: boolean
}

/** `CataSaveDTO`：目录保存（只传后端认识的字段） */
export interface CataSaveDTO {
  id?: Id | null
  type?: number
  name?: string
  index?: number | null
  sections?: CataSaveDTO[]
}

/** `CourseMediaDTO`：课程视频绑定 */
export interface CourseMediaDTO {
  cataId: Id | null
  mediaId: Id | null
  trailer?: boolean
  videoName?: string
  mediaDuration?: number
}

/** `CataSubjectDTO`：小节 / 阶段考试的题目绑定 */
export interface CataSubjectDTO {
  cataId: Id
  subjectIds: Id[]
}

/** `CourseTeacherSaveDTO`：课程老师保存 */
export interface CourseTeacherSaveDTO {
  id: Id
  version: number
  teachers: { id: Id; isShow: boolean }[]
}

/** `CourseTeacherVO`：课程老师（编辑态 `see=0`，详情态 `see=1`） */
export interface CourseTeacherVO {
  id: Id
  icon?: string
  photo?: string
  name?: string
  introduce?: string
  isShow?: boolean
  job?: string
}

/** `CataSimpleSubjectVO`：小节 / 阶段考试已绑定的题目 */
export interface CataSimpleSubjectVO {
  cataId: Id
  id?: Id
  name?: string
  subjects?: { id: Id; name?: string }[]
  /** 前端把 `subjects` 拆出来的 id 列表 */
  subjectIds?: Id[]
}

/** `NameExistVO`：课程名是否已存在 */
export interface NameExistVO {
  existed: boolean
}

/** `CourseCataIdVO`：新阶段考试的雪花 id */
export interface CourseCataIdVO {
  id: Id
}

/** `CourseSimpleInfoDTO`：课程简要信息查询条件 */
export interface CourseSimpleInfoListDTO {
  thirdCataIds?: Id[]
  ids?: Id[]
}

/** `CourseSimpleInfoVO`：课程简要信息（下单/营销选课用） */
export interface CourseSimpleInfoVO {
  id: Id
  name?: string
  coverUrl?: string
  price?: number
  firstCateId?: Id
  secondCateId?: Id
  thirdCateId?: Id
  sectionNum?: number
  validDuration?: number
  purchaseEndTime?: string
}

// ========== 列表 / 查询 ==========

/**
 * 课程分页。
 *
 * 后端 `GET /course/v2/courses/page`（`CourseController#queryForPage`）。
 * `status` 传 1/3 时查的是草稿表，2/4 查已发布表 —— 这也是"待上架/已下架"能编辑、
 * "已上架/已完结"只能查看的原因。
 */
export function getCoursePage(
  params: CoursePageQuery,
): Promise<ApiResponse<PageDTO<CoursePageVO>>> {
  return request.get(`${COURSE_API_PREFIX}/v2/courses/page`, { params })
}

/**
 * 课程基本信息。
 *
 * 后端 `GET /course/v2/courses/baseInfo/{id}`（`CourseController#baseInfo`）。
 * `see` 是查询参数且默认 1：**1 详情、0 编辑**（老项目用 `?see=0` 回填向导表单）。
 */
export function getCourseBaseInfo(id: Id, see = false): Promise<ApiResponse<CourseBaseInfoVO>> {
  return request.get(`${COURSE_API_PREFIX}/v2/courses/baseInfo/${id}`, { params: { see } })
}

/**
 * 课程目录（章 / 小节 / 阶段考试）。
 *
 * 后端 `GET /course/v2/courses/catas/{id}`（`CourseController#catas`）。
 * `withPractice`：1 带阶段考试（课程题目那步用），0 不带（课程目录 / 课程视频两步用）。
 */
export function getCourseCatalogue(params: {
  id: Id
  see?: boolean
  withPractice?: boolean
}): Promise<ApiResponse<CataVO[]>> {
  return request.get(`${COURSE_API_PREFIX}/v2/courses/catas/${params.id}`, {
    params: { see: params.see, withPractice: params.withPractice },
  })
}

/**
 * 课程下的小节 / 阶段考试已绑定的题目。
 *
 * 后端 `GET /course/v2/courses/subjects/get/{id}`（`CourseController#getSuject`），
 * 入参是**课程 id**，返回每个 cata 一条记录。
 */
export function getCourseSubjectList(id: Id): Promise<ApiResponse<CataSimpleSubjectVO[]>> {
  return request.get(`${COURSE_API_PREFIX}/v2/courses/subjects/get/${id}`)
}

/**
 * 课程老师。
 *
 * 后端 `GET /course/v2/courses/teachers/{id}`（`CourseController#teacher`），
 * `see=0` 编辑（向导用）、`see=1` 详情。
 */
export function getCourseTeachers(id: Id, see = false): Promise<ApiResponse<CourseTeacherVO[]>> {
  return request.get(`${COURSE_API_PREFIX}/v2/courses/teachers/${id}`, { params: { see } })
}

/**
 * 课程名是否重复。
 *
 * 后端 `GET /course/v2/courses/checkName`（`CourseController#checkNameExist`），
 * `id` 可选：编辑时传自身 id，避免"和自己重名"。
 */
export function checkCourseName(params: {
  name: string
  id?: Id
}): Promise<ApiResponse<NameExistVO>> {
  return request.get(`${COURSE_API_PREFIX}/v2/courses/checkName`, { params })
}

/**
 * 新的阶段考试 id（雪花号）。
 *
 * 后端 `GET /course/v2/courses/generator`（`CourseController#generator`）。
 * 阶段考试在保存目录之前必须先有这个 id，否则题目无法挂到小节上。
 */
export function generatePracticeCataId(): Promise<ApiResponse<CourseCataIdVO>> {
  return request.get(`${COURSE_API_PREFIX}/v2/courses/generator`)
}

/** 课程简要信息批量查询（下单 / 营销选课用，`GET /course/v2/courses/simpleInfo/list`） */
export function getCourseSimpleInfoList(
  params: CourseSimpleInfoListDTO,
): Promise<ApiResponse<CourseSimpleInfoVO[]>> {
  return request.get(`${COURSE_API_PREFIX}/v2/courses/simpleInfo/list`, { params })
}

// ========== 上架 / 下架 ==========

/**
 * 课程上架。
 *
 * 后端 `POST /course/v2/courses/upShelf`（`CourseController#upShelf`），body `{ id, version }`，版本取自课程列表。
 */
export function upShelf(id: Id, version: number): Promise<ApiResponse<void>> {
  return request.post(`${COURSE_API_PREFIX}/v2/courses/upShelf`, { id, version })
}

/**
 * 上架前置校验。
 *
 * 后端 `GET /course/v2/courses/checkBeforeUpShelf/{id}`（`CourseController#checkBeforeUpShelf`）。
 * 校验不通过时后端直接抛异常，网关会把失败原因放在 `msg` / `data` 里，由拦截器统一提示；
 * 所以这里只关心"通过 / 不通过"，不通过就不弹确认框。
 */
export function checkBeforeUpShelf(id: Id): Promise<ApiResponse<void>> {
  return request.get(`${COURSE_API_PREFIX}/v2/courses/checkBeforeUpShelf/${id}`)
}

/**
 * 课程下架。
 *
 * 后端 `POST /course/v2/courses/downShelf`（`CourseController#downShelf`），body `{ id, version }`，版本取自课程列表。
 */
export function downShelf(id: Id, version: number): Promise<ApiResponse<void>> {
  return request.post(`${COURSE_API_PREFIX}/v2/courses/downShelf`, { id, version })
}

// ========== 保存 / 删除 ==========

/**
 * 删除课程。
 *
 * 传入列表行的草稿版本。管理端在待上架列表提供该操作。
 */
export function deleteCourse(id: Id, version: number): Promise<ApiResponse<void>> {
  return request.delete(`${COURSE_API_PREFIX}/v2/courses/delete/${id}`, { params: { version } })
}

/**
 * 保存课程基本信息（向导第 1 步）。
 *
 * 新建时返回课程 ID 和初始版本，编辑成功后返回更新后的版本。
 */
export function saveCourseBaseInfo(
  data: CourseBaseInfoSaveDTO,
): Promise<ApiResponse<CourseSaveVO>> {
  return request.post(`${COURSE_API_PREFIX}/v2/courses/baseInfo/save`, data)
}

/** 在读取编辑内容前获取草稿版本。 */
export async function getCourseDraftVersion(id: Id): Promise<number | undefined> {
  const result: ApiResponse<number> = await request.get(
    `${COURSE_API_PREFIX}/v2/courses/draftVersion/${id}`,
  )
  return unwrapData(result)
}

/** 保存课程目录（向导第 2 步）。 */
export function saveCourseCatalogue(
  id: Id,
  version: number,
  chapters: CataSaveDTO[],
): Promise<ApiResponse<void>> {
  return request.post(`${COURSE_API_PREFIX}/v2/courses/catas/save/${id}/2`, chapters, {
    params: { version },
  })
}

/**
 * 保存课程视频绑定（向导第 3 步）。
 *
 * 后端 `POST /course/v2/courses/media/save/{id}`（`CourseController#mediaSave`），
 * body `List<CourseMediaDTO>`；`mediaId` 传 null 表示解绑该小节。
 */
export function saveCourseMedia(
  id: Id,
  version: number,
  datas: CourseMediaDTO[],
): Promise<ApiResponse<void>> {
  return request.post(`${COURSE_API_PREFIX}/v2/courses/media/save/${id}`, datas, {
    params: { version },
  })
}

/** 在同一事务内保存目录和题目绑定（向导第 4 步）。 */
export function saveCourseTopics(
  id: Id,
  version: number,
  chapters: CataSaveDTO[],
  subjects: CataSubjectDTO[],
): Promise<ApiResponse<void>> {
  return request.post(
    `${COURSE_API_PREFIX}/v2/courses/topics/save/${id}`,
    { chapters, subjects },
    { params: { version } },
  )
}

/** `CourseStatsVO`：管理端课程列表顶部四态统计 */
export interface CourseStatsVO {
  total?: number
  pendingCount?: number
  onShelfCount?: number
  offShelfCount?: number
  finishedCount?: number
}

/**
 * 查询管理端课程各状态数量统计（顶部汇总卡片）。
 *
 * 后端：`GET /course/v2/courses/stats`，返回 `CourseStatsVO`。
 */
export function getCourseStats(): Promise<ApiResponse<CourseStatsVO>> {
  return request.get(`${COURSE_API_PREFIX}/v2/courses/stats`)
}

/**
 * 保存课程老师（向导第 5 步）。
 *
 * 后端 `POST /course/v2/courses/teachers/save`（`CourseController#teachersSave`），
 * body 包含 `id`、`version` 和 `teachers`。
 */
export function saveCourseTeachers(data: CourseTeacherSaveDTO): Promise<ApiResponse<void>> {
  return request.post(`${COURSE_API_PREFIX}/v2/courses/teachers/save`, data)
}
