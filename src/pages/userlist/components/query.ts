/**
 * 列表查询参数收敛（学员 / 教师 / 后台用户三个页面共用）。
 *
 * 为什么要这一步：`el-select` 点清空后给的是**空串**而不是 `undefined`，
 * 直接透传会出现两种静默错误：
 *   1. `?status=` 这种空参数（后端按空串处理，语义不明）；
 *   2. 如果顺手写 `Number(status)` 把空串转成 `0`，就会变成"清空状态却只筛出禁用用户"。
 * 名称 / 手机号留空同理：去掉空值，别让 axios 拼出一串 `&name=&phone=`。
 */
import type { UserPageQuery } from '@/api/user'

/** 组装后端 `UserPageQuery`：分页必带，其余条件只在有值时才带 */
export function buildUserPageParams(query: UserPageQuery): UserPageQuery {
  const params: UserPageQuery = {
    pageNo: query.pageNo,
    pageSize: query.pageSize,
  }

  // `query.status` 声明是 number，但清空时运行时是空串，所以先当 unknown 收窄
  const status = query.status as unknown
  if (typeof status === 'number' && !Number.isNaN(status)) params.status = status

  const name = query.name?.trim()
  if (name) params.name = name

  const phone = query.phone?.trim()
  if (phone) params.phone = phone

  return params
}
