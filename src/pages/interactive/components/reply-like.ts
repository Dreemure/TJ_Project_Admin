/**
 * 回答 / 评论点赞的乐观更新（问答两个详情页共用）。
 *
 * 为什么单独放一个函数：
 *   - 点赞是"先翻图标再请求"的乐观更新（老项目如此），失败必须回滚，否则页面会留下一个假的点赞态；
 *   - 被点赞的数据（`ReplyVO`）由**页面**持有，子组件只 emit，不直接改 props 里的对象，
 *     所以把这段逻辑放在页面能拿到行数据的地方，而不是塞进表格组件。
 *
 * 请求体按后端真实 DTO `LikeRecordFormDTO{bizId, bizType, liked}` 组装
 * （老项目传的是 `{id, liked}`，`bizId`/`bizType` 都没有，后端 `@NotNull` 直接拒）。
 */
import { addLikeRecord, type RemarkBizType, type ReplyVO } from '@/api/qa'

/**
 * 切换一条回答/评论的点赞态。
 *
 * @param row 目标行；传 `undefined`（数据还没到 / 已被刷新掉）时什么都不做
 * @param bizType 点赞业务类型，问答固定 `QA`
 */
export async function toggleReplyLike(
  row: ReplyVO | undefined,
  bizType: RemarkBizType = 'QA',
): Promise<void> {
  if (!row) return

  const nextLiked = !row.liked
  const beforeTimes = row.likedTimes ?? 0
  row.liked = nextLiked
  row.likedTimes = Math.max(0, beforeTimes + (nextLiked ? 1 : -1))

  try {
    await addLikeRecord({ bizId: row.id, bizType, liked: nextLiked })
  } catch {
    // 失败回滚；错误提示由 axios 拦截器统一处理
    row.liked = !nextLiked
    row.likedTimes = beforeTimes
  }
}
