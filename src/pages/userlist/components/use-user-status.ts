/**
 * 启用 / 禁用（学员、教师、后台用户三个列表共用）。
 *
 * 与老项目 `components/Status/index.vue` 的交互一致：
 *   - 点"禁用"弹二次确认（文案 `此操作将禁用 {name}，是否继续？`，按钮 `再想想` / `确认禁用`）；
 *   - 点"启用"直接生效，不弹窗 —— 老项目就是这么做的，启用是低风险操作。
 * 差异：老项目自己写弹层组件，这里用项目统一的 `ElMessageBox.confirm`（规范 §5）。
 */
import { ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import { updateUserStatus } from '@/api/user'
import type { UserRowLike } from './types'

/**
 * @param refresh 成功后的刷新回调（一般是列表页的重新取数）
 * @returns `toggling` 提交态（用于按钮 loading）、`toggle` 动作
 */
export function useUserStatus(refresh: () => void | Promise<void>) {
  const toggling = ref(false)

  /** 老项目用 `status == 0 ? 1 : 0` 取反，这里保持同一套口径（0 = 禁用，1 = 正常） */
  function nextStatus(status: number | undefined): number {
    return status === 0 ? 1 : 0
  }

  async function toggle(row: UserRowLike): Promise<void> {
    const target = nextStatus(row.status)

    if (target === 0) {
      try {
        await ElMessageBox.confirm(`此操作将禁用 ${row.name ?? ''}，是否继续？`, '提示', {
          confirmButtonText: '确认禁用',
          cancelButtonText: '再想想',
          type: 'warning',
        })
      } catch {
        // 用户点了"再想想"：什么都不做，不当成错误
        return
      }
    }

    if (toggling.value) return
    toggling.value = true
    try {
      await updateUserStatus(row.id, target)
      ElMessage.success(target === 0 ? '禁用成功!' : '启用成功!')
      await refresh()
    } catch {
      // 失败提示由 `utils/request` 的拦截器统一负责，页面不重复弹
    } finally {
      toggling.value = false
    }
  }

  return { toggling, toggle }
}
