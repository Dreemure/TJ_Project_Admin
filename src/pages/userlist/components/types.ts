/**
 * 三个列表页共有的行字段。
 *
 * 为什么单独立类型：启用/禁用、重置密码这两类动作只依赖 `id` / `name` / `status`，
 * 学员、教师、后台用户三种 VO 结构不同但都满足这个约束，动作逻辑因此可以共用一份。
 */
import type { Id } from '@/api/types'

export interface UserRowLike {
  id: Id
  name?: string
  status?: number
}
