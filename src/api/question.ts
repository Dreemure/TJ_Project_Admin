/**
 * 题目管理接口（tj-exam，网关前缀 `/exam`）+ 题目分类树（tj-course，前缀 `/course`）。
 *
 * 对应后端：
 *   - `QuestionController` `/exam/v2/questions/**`（增删改查 + 名称唯一性校验）
 *   - `CategoryController` `/course/v2/categorys/all`（题目分类 = 课程分类三级树，题目表单/筛选都要用）
 *
 * 与老项目 `tj-admin/src/api/title.js` 的差异（**照抄必 404**）：
 *   - 老前缀 `/es` 已废弃，真实前缀是 `/exam`，路径带 `/v2`；
 *   - 老项目 `checkName` 传 `{name, id}`（排除自身），后端 `checkNameValid` **只接受 `name`**，
 *     返回 `Boolean`（不是老的 `NameExistVO{existed}`）——所以编辑时"名称没改"要跳过校验；
 *   - 老项目 `getTypeAll` 走 `/cs/categorys/all`，真实路径是 `/course/v2/categorys/all`。
 *
 * 数组型查询参数（`cateIds` / `types`）用**逗号分隔的字符串**：老项目同样拼串，
 * Spring 的「字符串 → 集合」转换按逗号切分；直接丢数组会被 axios 序列化成 `types[]=1`，
 * Spring 绑不上（筛选条件静默失效）。
 */
import { COURSE_API_PREFIX, EXAM_API_PREFIX } from '@/api/prefix'
import type { ApiResponse, Id, PageDTO, PageQuery } from '@/api/types'
import { numLetter } from '@/utils/format'
import request from '@/utils/request'

// ========== 枚举 ==========

/**
 * 题目类型，等同后端题型字典：
 * `1` 单选题 / `2` 多选题 / `3` 不定向选择 / `4` 判断题 / `5` 主观题。
 */
export type QuestionType = 1 | 2 | 3 | 4 | 5

/** 难易程度：`1` 简单 / `2` 中等 / `3` 困难 */
export type QuestionDifficulty = 1 | 2 | 3

/** 字典项：`value` 直接提交给后端，`label` 只用于展示 */
export interface DictOption<T = number> {
  value: T
  label: string
}

// ========== 字典（值逐条来自老项目，不要"顺手"改文案） ==========

/**
 * 题目类型。
 * 来源：老项目 `tj-admin/src/utils/commonData.js#titleTypeData`（1 单选题 / 2 多选题 / 3 不定向选择 / 4 判断题）。
 *
 * 老项目三处文案不一致（表单"不定向选择"、列表"不定向选择题"、详情"不定项选择题"），
 * 这里统一用字典原值，避免同一道题在三个页面三种叫法。
 */
export const QUESTION_TYPE_OPTIONS: DictOption<QuestionType>[] = [
  { value: 1, label: '单选题' },
  { value: 2, label: '多选题' },
  { value: 3, label: '不定向选择' },
  { value: 4, label: '判断题' },
  { value: 5, label: '主观题' },
]

/** 难易程度：来源老项目 `commonData.js#difficultyData`（1 简单 / 2 中等 / 3 困难） */
export const DIFFICULTY_OPTIONS: DictOption<QuestionDifficulty>[] = [
  { value: 1, label: '简单' },
  { value: 2, label: '中等' },
  { value: 3, label: '困难' },
]

/**
 * 判断题答案：来源老项目 `commonData.js#titleAnswerData`（1 正确 / 0 错误）。
 *
 * ⚠️ 表单提交的就是这两个值（`index + 1` → 1 / 0）；老项目详情页却把 `2` 当"错误"，
 * 与提交口径冲突，本项目统一按字典 1/0 渲染（见 `formatCorrectAnswer`）。
 */
export const JUDGE_ANSWER_OPTIONS: DictOption<0 | 1>[] = [
  { value: 1, label: '正确' },
  { value: 0, label: '错误' },
]

/** 题目类型文案：未知类型返回 `''`，页面用 `|| '--'` 兜底 */
export function getQuestionTypeLabel(type?: number | null): string {
  return QUESTION_TYPE_OPTIONS.find((item) => item.value === type)?.label ?? ''
}

/** 难易程度文案：未知值返回 `''`（老项目用 `difficultArr[i-1]`，越界就是 undefined） */
export function getDifficultyLabel(difficulty?: number | null): string {
  return DIFFICULTY_OPTIONS.find((item) => item.value === difficulty)?.label ?? ''
}

/** 判断题答案文案（1 正确 / 0 错误，其它值返回 `''`） */
export function getJudgeAnswerLabel(answer?: number | null): string {
  return JUDGE_ANSWER_OPTIONS.find((item) => item.value === answer)?.label ?? ''
}

/** 题目类型 id 数组 → 逗号串（后端 `types:List<Integer>`，空数组返回 `undefined`，等于不筛选） */
export function joinQuestionTypes(types: number[]): string | undefined {
  return types.length > 0 ? types.join(',') : undefined
}

/** id 数组 → 逗号串（后端 `cateIds:List<Long>`，空数组返回 `undefined`，等于不筛选） */
export function joinIds(ids: Id[]): string | undefined {
  return ids.length > 0 ? ids.map((id) => String(id)).join(',') : undefined
}

/**
 * 解析后端 `answer` 字段（逗号分隔的选项序号，如 `"1,3"`）成数字数组。
 *
 * 老项目到处写 `answer.split(',').map(parseInt)`，遇到空串会产出 `NaN`，这里统一过滤掉。
 */
export function splitAnswer(answer?: string | null): number[] {
  if (!answer) return []
  return answer
    .split(',')
    .map((item) => Number(item))
    .filter((item) => !Number.isNaN(item))
}

/**
 * 正确答案展示文案：判断题 → 正确/错误；选择题 → 选项字母（如 `AC`）。
 *
 * 顺序跟着 `answer` 里的序号走（老项目抽屉页也是这个口径）。
 */
export function formatCorrectAnswer(type?: number | null, answer?: string | null): string {
  if (!answer) return ''
  if (type === 5) return answer
  const answers = splitAnswer(answer)
  if (answers.length === 0) return ''
  if (type === 4) return getJudgeAnswerLabel(answers[0])
  return answers.map((item) => numLetter(item)).join('')
}

// ========== VO / DTO ==========

/** 题目列表行，对应后端 `QuestionPageVO` */
export interface QuestionPageVO {
  id: Id
  name?: string
  type?: QuestionType
  /** 分类全路径文案（一、二、三级各一条），老项目按行渲染 */
  categories?: string[]
  difficulty?: QuestionDifficulty
  score?: number
  useTimes?: number
  answerTimes?: number
  updater?: string
  updateTime?: string
}

/** 题目详情，对应后端 `QuestionDetailVO`（比列表多出答案、解析与三级分类 id） */
export interface QuestionDetailVO {
  id: Id
  name?: string
  type?: QuestionType
  cateId1?: Id
  cateId2?: Id
  cateId3?: Id
  categories?: string[]
  difficulty?: QuestionDifficulty
  score?: number
  useTimes?: number
  correctTimes?: number
  answerTimes?: number
  updater?: string
  updateTime?: string
  options?: string[]
  /** 正确答案：逗号分隔的选项序号；判断题是 `1`（正确）/ `0`（错误） */
  answer?: string
  analysis?: string
}

/**
 * 新增/修改题目请求体，字段名逐条对应后端 `QuestionFormDTO`。
 *
 * 注意：后端**没有**课程绑定字段（老项目提交的 `courseIds` 会被忽略），
 * 所以本项目表单不再渲染"所属课程"这个选不生效的下拉。
 */
export interface QuestionFormDTO {
  id?: Id
  name?: string
  type?: QuestionType
  /** 分类路径（一级/二级/三级 id），与老项目提交口径一致 */
  cateIds?: Id[]
  difficulty?: QuestionDifficulty
  score?: number
  /** 选项内容；判断题传 `null` */
  options?: string[] | null
  /** 正确答案：逗号分隔的选项序号；判断题是 `1` / `0` */
  answer?: string
  analysis?: string | null
}

/**
 * 题目分页查询，对应后端 `QuestionPageQuery extends PageQuery`。
 *
 * - `cateIds` / `types` 是逗号串（见文件头说明）；
 * - 老项目的「仅看我录入的」布尔 `own` 在后端不存在，只有 `creater:Long`（创建人 id）。
 */
export interface QuestionPageQuery extends PageQuery {
  cateIds?: string
  types?: string
  difficulty?: number
  keyword?: string
  creater?: Id
}

/** 分类树节点，对应后端 `SimpleCategoryVO`（`/course/v2/categorys/all` 的返回） */
export interface CategoryNode {
  id: Id
  name?: string
  parentId?: Id
  level?: number
  children?: CategoryNode[]
}

// ========== 接口函数 ==========

/**
 * 题目分页查询。
 *
 * `GET /exam/v2/questions/page`，query `QuestionPageQuery{cateIds,types,difficulty,keyword,creater,pageNo,pageSize,isAsc,sortBy}`
 * （admin/teacher）；返回 `PageDTO<QuestionPageVO>`。
 */
export function queryQuestionByPage(
  params: QuestionPageQuery,
): Promise<ApiResponse<PageDTO<QuestionPageVO>>> {
  return request.get(`${EXAM_API_PREFIX}/v2/questions/page`, { params })
}

/**
 * 题目详情（编辑回填、详情页、列表抽屉共用）。
 *
 * `GET /exam/v2/questions/{id}`，返回 `QuestionDetailVO`（含 `options` / `answer` / `analysis`）。
 */
export function queryQuestionById(id: Id): Promise<ApiResponse<QuestionDetailVO>> {
  return request.get(`${EXAM_API_PREFIX}/v2/questions/${id}`)
}

/**
 * 新增题目：老项目 `addSubject`。
 *
 * `POST /exam/v2/questions`，body `QuestionFormDTO`，返回 `R<Void>`（不回传新 id）。
 */
export function addQuestion(data: QuestionFormDTO): Promise<ApiResponse<void>> {
  return request.post(`${EXAM_API_PREFIX}/v2/questions`, data)
}

/**
 * 修改题目：老项目 `editSubject`。
 *
 * `PUT /exam/v2/questions/{id}`，body `QuestionFormDTO`；id 以**路径**为准。
 */
export function updateQuestion(id: Id, data: QuestionFormDTO): Promise<ApiResponse<void>> {
  return request.put(`${EXAM_API_PREFIX}/v2/questions/${id}`, data)
}

/**
 * 删除题目（仅未被引用可删，`useTimes > 0` 后端会拒绝）。
 *
 * `DELETE /exam/v2/questions/{id}`，返回 `R<Void>`。
 */
export function deleteQuestion(id: Id): Promise<ApiResponse<void>> {
  return request.delete(`${EXAM_API_PREFIX}/v2/questions/${id}`)
}

/**
 * 题目名称是否可用：老项目 `checkName`。
 *
 * `GET /exam/v2/questions/checkName?name=xxx&id=yyy`，返回 `Boolean`（true = 可用/不存在，false = 已存在）。
 * 编辑态传入 `id` 以在后端排除当前题目自身。
 */
export function checkQuestionName(name: string, id?: Id): Promise<ApiResponse<boolean>> {
  return request.get(`${EXAM_API_PREFIX}/v2/questions/checkName`, {
    params: id !== undefined && id !== '' ? { name, id } : { name },
  })
}

/**
 * 题目分类三级树（老项目 `getTypeAll({admin:true})`，从 localStorage 缓存里取，本项目改成实时接口）。
 *
 * `GET /course/v2/categorys/all?admin=true`，返回 `List<SimpleCategoryVO>`，
 * 结构是 `{id,name,parentId,level,children[]}`；`admin=true` 才包含停用分类（后台要能编辑历史数据）。
 *
 * 优惠券的「指定课程分类」用的是同一棵树，所以营销模块也从这里取，避免两处重复实现同一个接口。
 */
export function queryCategoryTree(admin = true): Promise<ApiResponse<CategoryNode[]>> {
  return request.get(`${COURSE_API_PREFIX}/v2/categorys/all`, { params: { admin } })
}
