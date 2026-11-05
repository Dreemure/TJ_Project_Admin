/**
 * 管理端当前用户的消息接口。
 *
 * 后端没有单独的“运营动态”接口，工作台消息区使用当前管理员自己的收件箱，
 * 只展示后端真实返回的消息，不再拼演示数组。
 */
import { MESSAGE_API_PREFIX } from '@/api/prefix'
import type { ApiResponse, Id, PageDTO, PageQuery } from '@/api/types'
import request from '@/utils/request'

/** 对应后端 `UserInboxDTO`。 */
export interface InboxMessageVO {
  id: Id
  type?: number
  title?: string
  content?: string
  read?: boolean
  createTime?: string
  senderName?: string
  senderIcon?: string
  bizId?: Id
  bizType?: string
  bizExt?: string
}

/** 对应后端 `UserInboxQuery`，只取当前管理员自己的消息。 */
export interface InboxQuery extends PageQuery {
  type?: number
  read?: boolean
}

/** 查询当前管理员收件箱。 */
export function getInboxPage(
  params: InboxQuery,
): Promise<ApiResponse<PageDTO<InboxMessageVO>>> {
  return request.get(`${MESSAGE_API_PREFIX}/v2/inboxes`, { params })
}
