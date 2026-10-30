/**
 * 课程分类接口（tj-course 的 `CategoryController`，网关前缀 `/course`）。
 *
 * 后端路径统一是 `/course/v2/categorys/**`：
 *   - `GET    /course/v2/categorys/list`            分类树（带 `courseNum` / `status` / `level` 等管理字段）
 *   - `GET    /course/v2/categorys/all`             精简分类树（下拉 / 级联选择器用）
 *   - `GET    /course/v2/categorys/{id}`            分类详情（编辑回填）
 *   - `POST   /course/v2/categorys/add`             新增
 *   - `PUT    /course/v2/categorys/update`          编辑
 *   - `PUT    /course/v2/categorys/disableOrEnable` 启用 / 禁用
 *   - `DELETE /course/v2/categorys/{id}`            删除
 *
 * ⚠️ 老项目 `tj-admin/src/api/curriculum.js` 把课程与分类混在一个文件里、前缀还是废弃的 `/cs`，
 * 本项目按模块拆分，分类单独一个 api 文件。
 */
import { COURSE_API_PREFIX } from '@/api/prefix'
import type { ApiResponse, Id } from '@/api/types'
import request from '@/utils/request'

// ========== 类型 ==========

/** `CategoryVO`：分类树节点（管理页表格用） */
export interface CategoryVO {
  id: Id
  name?: string
  /** 三级分类数量 */
  thirdCategoryNum?: number
  /** 分类下课程数量：非 0 不允许删除 */
  courseNum?: number
  /** 1 正常 / 0 禁用 */
  status?: number
  statusDesc?: string
  createTime?: string
  updateTime?: string
  index?: number
  parentId?: Id
  /** 层级：1 / 2 / 3 */
  level?: number
  children?: CategoryVO[]
}

/** `CategoryInfoVO`：分类详情（编辑回填） */
export interface CategoryInfoVO {
  id: Id
  name?: string
  status?: number
  statusDesc?: string
  createTime?: string
  updateTime?: string
  categoryLevel?: number
  /** 所属一级分类名（三级分类才有值） */
  firstCategoryName?: string
  /** 所属二级分类名 */
  secondCategoryName?: string
  index?: number
}

/** `SimpleCategoryVO`：精简分类树（课程筛选 / 基本信息级联选择器用） */
export interface SimpleCategoryVO {
  id: Id
  name?: string
  children?: SimpleCategoryVO[]
  level?: number
  parentId?: Id
}

/** `CategoryListDTO`：分类树查询条件（不是分页查询，没有 pageNo/pageSize） */
export interface CategoryListDTO {
  /** 1 正常 / 0 禁用；不传表示全部 */
  status?: number
  name?: string
}

/** `CategoryAddDTO`：新增分类请求体 */
export interface CategoryAddDTO {
  /** 父分类 id；一级分类传 `'0'` */
  parentId: Id
  name: string
  /** 排序，数字越小越靠前 */
  index: number
}

/** `CategoryUpdateDTO`：编辑分类请求体（不能改父级） */
export interface CategoryUpdateDTO {
  id: Id
  name: string
  index: number
}

/** `CategoryDisableOrEnableDTO`：启用 / 禁用请求体 */
export interface CategoryDisableOrEnableDTO {
  id: Id
  /** 1 启用 / 0 禁用 */
  status: number
}

// ========== 查询 ==========

/**
 * 分类树（管理页）。
 *
 * 后端 `GET /course/v2/categorys/list`（`CategoryController#list`）。
 * 返回的是**树**，不是分页结构：老项目传 `pageNo/pageSize` 属于照抄分页模板，后端直接忽略。
 */
export function getCategoryTree(params: CategoryListDTO = {}): Promise<ApiResponse<CategoryVO[]>> {
  return request.get(`${COURSE_API_PREFIX}/v2/categorys/list`, { params })
}

/**
 * 精简分类树（下拉 / 级联选择器）。
 *
 * 后端 `GET /course/v2/categorys/all`（`CategoryController#all`）。
 * `admin` 传 true 时包含已禁用的分类 —— 后台筛选需要能选到禁用分类下的课程。
 */
export function getSimpleCategoryTree(admin = false): Promise<ApiResponse<SimpleCategoryVO[]>> {
  return request.get(`${COURSE_API_PREFIX}/v2/categorys/all`, { params: { admin } })
}

/**
 * 分类详情。
 *
 * 后端 `GET /course/v2/categorys/{id}`（`CategoryController#get`）。
 */
export function getCategoryDetail(id: Id): Promise<ApiResponse<CategoryInfoVO>> {
  return request.get(`${COURSE_API_PREFIX}/v2/categorys/${id}`)
}

// ========== 写操作 ==========

/**
 * 新增分类。
 *
 * 后端 `POST /course/v2/categorys/add`（`CategoryController#add`）。
 */
export function addCategory(data: CategoryAddDTO): Promise<ApiResponse<void>> {
  return request.post(`${COURSE_API_PREFIX}/v2/categorys/add`, data)
}

/**
 * 编辑分类。
 *
 * 后端 `PUT /course/v2/categorys/update`（`CategoryController#updateCategory`）。
 */
export function updateCategory(data: CategoryUpdateDTO): Promise<ApiResponse<void>> {
  return request.put(`${COURSE_API_PREFIX}/v2/categorys/update`, data)
}

/**
 * 启用 / 禁用分类。
 *
 * 后端 `PUT /course/v2/categorys/disableOrEnable`（`CategoryController#disableOrEnable`）。
 * 禁用后分类仍然出现在 `admin=true` 的级联树里（否则历史课程的分类会显示不出来）。
 */
export function disableOrEnableCategory(
  data: CategoryDisableOrEnableDTO,
): Promise<ApiResponse<void>> {
  return request.put(`${COURSE_API_PREFIX}/v2/categorys/disableOrEnable`, data)
}

/**
 * 删除分类。
 *
 * 后端 `DELETE /course/v2/categorys/{id}`（`CategoryController#delete`）。
 * 后端会校验分类下是否有课程，前端在点删除前也会先用 `courseNum` 拦一次。
 */
export function deleteCategory(id: Id): Promise<ApiResponse<void>> {
  return request.delete(`${COURSE_API_PREFIX}/v2/categorys/${id}`)
}
