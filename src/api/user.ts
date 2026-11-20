/**
 * 用户 / 学员 / 教师 / 后台账号接口（tj-user，网关前缀 `/user`）。
 *
 * 对应后端：
 *   - `UserController`    `/user/v2/users/**`
 *   - `StudentController` `/user/v2/students/**`
 *   - `TeacherController` `/user/v2/teachers/**`
 *   - `StaffController`   `/user/v2/staffs/**`
 *
 * 字段名严格照抄后端 VO/DTO，不做"更好听"的重命名 ——
 * 老项目把 `name` 写成 `nickname`、把 `icon` 写成 `avatar`，结果页面上全是 undefined。
 */
import { AUTH_API_PREFIX, USER_API_PREFIX } from '@/api/prefix'
import type { ApiResponse, Id, PageDTO, PageQuery } from '@/api/types'
import request from '@/utils/request'

/**
 * 用户类型，与后端 `com.tjxt.tjcommon.Enums.UserType` 逐个对齐。
 *
 * 事实来源（三处一致）：
 *   - `UserType.java`：`STAFF(1,"其他员工") / STUDENT(2,"学生") / TEACHER(3,"老师")`
 *   - `TJ_Project_Api/db/schema.sql`：`user.type` 列注释 `1-员工, 2-普通学员，3-老师`
 *   - `UserDTO.java`：`@EnumValid({1,2,3})` + `@Schema("用户类型，1-其他员工,2-普通学员，3-老师")`
 *
 * ⚠️ 不要照抄 "1 学员 / 2 教师 / 3 后台用户" 那种说法：教师建成 2 就变成学员，
 * `/user/v2/teachers/page` 是按 `UserType.TEACHER` 过滤的，新建的"教师"在列表里永远不会出现。
 * 另外 `UserServiceImpl.saveUser` 对非老师类型强制要求 `roleId`，教师传 2 还会直接报"员工角色信息不能为空"。
 */
export const USER_TYPE = {
  /** 其他员工 = 后台用户（需要角色，角色由后台分配） */
  STAFF: 1,
  /** 普通学员 */
  STUDENT: 2,
  /** 老师（后端写死 `roleId = TEACHER_ROLE_ID(3)`，前端不用传） */
  TEACHER: 3,
} as const

/** `UserDetailVO`：当前登录用户资料（`/users/me` 的返回） */
export interface UserInfo {
  id: Id
  name?: string
  icon?: string
  cellPhone?: string
  username?: string
  email?: string
  qq?: string
  intro?: string
  province?: string
  city?: string
  district?: string
  gender?: number
  createTime?: string
  /** 角色名（后端返回的是名字，不是 id） */
  roleName?: string
}

/** `UserDTO`：新增/更新用户时的请求体 */
export interface UserDTO {
  id?: Id
  cellPhone?: string
  name?: string
  /**
   * 用户类型：1 = 其他员工（后台用户）、2 = 普通学员、3 = 老师。
   * 取值用 `USER_TYPE` 常量，别写魔法数字；`type` 必填，且**更新接口不会改类型**（后端强制置空）。
   */
  type: number
  /** 角色 id：后台用户必填，老师/学员不用传（老师由后端写死角色） */
  roleId?: Id
  icon?: string
  job?: string
  intro?: string
  photo?: string
  username?: string
  email?: string
  qq?: string
  province?: string
  city?: string
  district?: string
  gender?: number
  /** 仅"更新自己"时使用 */
  oldPassword?: string
  password?: string
}

/** `UserPageQuery`：用户/学员/教师/后台账号共用的分页查询条件 */
export interface UserPageQuery extends PageQuery {
  /** 状态：0 = 禁用，1 = 正常 */
  status?: number
  name?: string
  phone?: string
}

/** `StudentPageVo`：学员列表行 */
export interface StudentPageVO {
  id: Id
  name?: string
  icon?: string
  cellPhone?: string
  gender?: number
  courseAmount?: number
  createTime?: string
  status?: number
}

/** `TeacherPageVO`：教师列表行 */
export interface TeacherPageVO {
  id: Id
  name?: string
  icon?: string
  cellPhone?: string
  job?: string
  intro?: string
  courseAmount?: number
  examQuestionAmount?: number
  createTime?: string
  status?: number
  photo?: string
}

/** `StaffVO`：后台账号列表行 */
export interface StaffVO {
  id: Id
  icon?: string
  cellPhone?: string
  name?: string
  roleId?: Id
  roleName?: string
  createTime?: string
  status?: number
}

// ========== 当前用户 ==========

/** 获取当前登录用户资料（登录后必须调一次，token 本身不带用户信息） */
export function getCurrentUser(): Promise<ApiResponse<UserInfo>> {
  return request.get(`${USER_API_PREFIX}/v2/users/me`)
}

/** 更新**自己**的资料（可带 `oldPassword` / `password` 改密码） */
export function updateCurrentUser(data: UserDTO): Promise<ApiResponse<void>> {
  return request.put(`${USER_API_PREFIX}/v2/users`, data)
}

// ========== 用户管理（后台账号 / 教师 / 学员共用） ==========

/** 后台账号分页 */
export function getStaffPage(params: UserPageQuery): Promise<ApiResponse<PageDTO<StaffVO>>> {
  return request.get(`${USER_API_PREFIX}/v2/staffs/page`, { params })
}

/** 学员分页 */
export function getStudentPage(
  params: UserPageQuery,
): Promise<ApiResponse<PageDTO<StudentPageVO>>> {
  return request.get(`${USER_API_PREFIX}/v2/students/page`, { params })
}

/** 教师分页 */
export function getTeacherPage(
  params: UserPageQuery,
): Promise<ApiResponse<PageDTO<TeacherPageVO>>> {
  return request.get(`${USER_API_PREFIX}/v2/teachers/page`, { params })
}

/** `RoleDTO`：角色下拉项（tj-auth 返回的字段只有 `id` / `code` / `name`） */
export interface RoleOptionVO {
  id: Id
  code?: string
  name?: string
}

/**
 * 后台用户表单的角色下拉：`GET /auth/v2/roles`（tj-auth，只返回自定义角色）。
 *
 * 为什么放在本文件：只有"后台用户管理"这一个页面需要它，老项目也是从 `api/staffs.js` 里调的同一个接口。
 *
 * ⚠️ 该接口要 `hasAuthority('role:view')`，而后端目前只发 `ROLE_*` 权限（见
 * `docs/api-controllers.md` §6.1），**线上大概率 403**。调用方必须能降级（角色列表空时允许手填 roleId）。
 */
export function getStaffRoles(): Promise<ApiResponse<RoleOptionVO[]>> {
  return request.get(`${AUTH_API_PREFIX}/v2/roles`)
}

/** 查询单个用户（编辑弹窗回填用） */
export function getUserById(id: Id): Promise<ApiResponse<UserDTO>> {
  return request.get(`${USER_API_PREFIX}/v2/users/${id}`)
}

/** 新增用户：`type` 必填（见 `USER_TYPE`：1 其他员工 / 2 普通学员 / 3 老师），非老师类型还必须带 `roleId` */
export function saveUser(data: UserDTO): Promise<ApiResponse<Id>> {
  return request.post(`${USER_API_PREFIX}/v2/users`, data)
}

/** 更新用户：`id` 以**路径**为准，body 里的 id 会被忽略 */
export function updateUser(id: Id, data: UserDTO): Promise<ApiResponse<void>> {
  return request.put(`${USER_API_PREFIX}/v2/users/${id}`, data)
}

/** 重置密码为默认值（后端决定默认密码，前端不传） */
export function resetUserPassword(id: Id): Promise<ApiResponse<void>> {
  return request.put(`${USER_API_PREFIX}/v2/users/${id}/password/default`)
}

/** 启用/禁用用户：`status` 0 = 禁用，1 = 正常 */
export function updateUserStatus(id: Id, status: number): Promise<ApiResponse<void>> {
  return request.put(`${USER_API_PREFIX}/v2/users/${id}/status/${status}`)
}

// ========== 校验类 ==========

/** 手机号是否可用（true = 未被占用） */
export function checkCellPhone(cellphone: string): Promise<ApiResponse<boolean>> {
  return request.get(`${USER_API_PREFIX}/v2/users/checkCellphone`, { params: { cellphone } })
}

/** 发送短信验证码（后端 5 分钟内复用同一条，等于自带频率限制） */
export function sendVerifyCode(phone: string): Promise<ApiResponse<void>> {
  return request.post(`${USER_API_PREFIX}/v2/users/verify-code`, null, { params: { phone } })
}
