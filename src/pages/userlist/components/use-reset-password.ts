/**
 * 重置密码（学员、教师、后台用户三个列表共用）。
 *
 * 与老项目的差异：老项目每个模块各写了一个 `resetpassword.vue`（三份几乎一样的模板），
 * 这里合成一个弹窗组件 + 一个组合式函数，文案仍然按模块区分（学员 / 教师 / 用户）。
 */
import { ref } from 'vue'
import { ElMessage } from 'element-plus'

import { resetUserPassword } from '@/api/user'
import type { UserRowLike } from './types'

/**
 * @param refresh 成功后的刷新回调（列表重新取数）
 * @returns 弹窗显隐、提交态、当前行，以及 `open` / `confirm` 两个动作
 */
export function useResetPassword(refresh: () => void | Promise<void>) {
  const visible = ref(false)
  const submitting = ref(false)
  const target = ref<UserRowLike | undefined>(undefined)

  /** 打开确认弹窗；老项目对禁用状态的行不响应（按钮置灰），这里同样直接忽略 */
  function open(row: UserRowLike): void {
    if (row.status === 0) return
    target.value = row
    visible.value = true
  }

  async function confirm(): Promise<void> {
    const row = target.value
    if (!row || submitting.value) return
    submitting.value = true
    try {
      await resetUserPassword(row.id)
      ElMessage.success('密码重置成功!')
      visible.value = false
      await refresh()
    } catch {
      // 失败提示由 `utils/request` 的拦截器统一负责
    } finally {
      submitting.value = false
    }
  }

  return { visible, submitting, target, open, confirm }
}
