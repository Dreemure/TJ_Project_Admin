/**
 * 后台权限码（与 `tj-auth` 的 `privilege.code` 一一对应）。
 *
 * 后端登录时会把用户拥有的权限码写进 access token 的 `perm` 声明
 * （见 `tj-common` 的 `AuthConstants.CLAIM_PERMISSIONS`），前端不再单独请求
 * 权限接口，直接从 token 里解析即可。
 *
 * 约定：
 *   - 菜单、按钮只允许引用这里的常量，禁止散落字符串字面量；
 *   - 标注「待后端落地」的码目前只在库里存在（或尚未插入），接口还没加
 *     `@RequirePrivilege`，先按最小可见原则收口，等后端补齐后无需改前端。
 */
export const PERMISSION = {
  /** 员工管理（tj-auth StaffController） */
  STAFF_VIEW: 'staff:view',
  STAFF_MANAGE: 'staff:manage',
  /** 教师管理（tj-auth TeacherController） */
  TEACHER_VIEW: 'teacher:view',
  TEACHER_MANAGE: 'teacher:manage',
  /** 学员管理（tj-auth / tj-user） */
  STUDENT_VIEW: 'student:view',
  /** 后台用户管理（tj-user UserController） */
  USER_VIEW: 'user:view',
  USER_MANAGE: 'user:manage',
  USER_RESET_PASSWORD: 'user:reset-password',
  /** 课程管理（tj-course 目前只校验 STAFF 角色，未加权限码） */
  COURSE_VIEW: 'course:view',
  /** 待后端落地：课程增删改接口尚未加 @RequirePrivilege */
  COURSE_MANAGE: 'course:manage',
  /** 题目管理（tj-exam QuestionController） */
  EXAM_MANAGE: 'exam:manage',
  /** 互动问答 / 笔记（tj-learning InteractionQuestionAdmin / NoteAdmin） */
  LEARNING_MANAGE: 'learning:manage',
  /** 数据看板（tj-data Board / Top10 / TodayData） */
  DATA_MANAGE: 'data:manage',
  /** 消息中心（tj-message SMS / 模板 / 任务） */
  MESSAGE_MANAGE: 'message:manage',
  /** 营销中心（tj-promotion CouponController） */
  PROMOTION_MANAGE: 'promotion:manage',
  /** 待后端落地：订单查询目前只校验 ADMIN 角色 */
  ORDER_VIEW: 'order:view',
  /** 待后端落地：退款审批目前只校验 ADMIN 角色 */
  REFUND_MANAGE: 'refund:manage',
  /** 角色 / 权限 / 菜单（tj-auth 管理接口） */
  ROLE_VIEW: 'role:view',
  ROLE_MANAGE: 'role:manage',
  PRIVILEGE_VIEW: 'privilege:view',
  PRIVILEGE_MANAGE: 'privilege:manage',
  MENU_VIEW: 'menu:view',
  MENU_MANAGE: 'menu:manage',
  /** 系统错误看板 */
  SYSTEM_ERROR_VIEW: 'system:error:view',
} as const

export type PermissionCode = (typeof PERMISSION)[keyof typeof PERMISSION]

/** 集中校验/遍历用（顺序与定义顺序一致） */
export const PERMISSION_CODES: readonly PermissionCode[] = Object.values(PERMISSION)
