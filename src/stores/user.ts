/**
 * 登录用户状态（pinia setup 语法，对齐用户端 `TJ_Project_Protal/src/stores/user.ts`）。
 *
 * 老项目 `tj-admin/src/store/modules/user.js` 用 Options API + 多份 `strategies` 持久化，
 * 这里统一成 setup 语法 + 一次 persist：
 *   - `token` / `userInfo` → sessionStorage（关掉标签页即失效，后台管理更安全）；
 *   - 步骤条 / tab 等页面态不进 store，放各自页面或 localStorage（老项目混在 user store 里，
 *     结果"退出登录"要手动清一堆无关的 localStorage key）。
 */
import type { UserInfo } from '@/api/user'
import { TOKEN_NAME, USER_KEY } from '@/config/global'
import { tryRefreshToken } from '@/utils/refreshToken'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

/** 老项目把用户信息整个塞进 sessionStorage，这里保持同一份结构 */
type AdminUserInfo = Partial<UserInfo>

const createInitUserInfo = (): AdminUserInfo => ({})

export const useUserStore = defineStore(
  'user',
  () => {
    const token = ref<string>(sessionStorage.getItem(TOKEN_NAME) || '')
    const userInfo = ref<AdminUserInfo>(
      JSON.parse(sessionStorage.getItem(USER_KEY) || 'null') || createInitUserInfo(),
    )

    /** 角色名：后端 `UserDetailVO` 只给 `roleName`，没有 roleId */
    const roleName = computed<string>(() => userInfo.value.roleName ?? '')

    /** 是否已登录（只代表本地有 token，token 是否仍有效由拦截器判断） */
    const isLogin = (): boolean => token.value !== ''

    const setToken = (newToken: string): void => {
      token.value = newToken
    }

    const setUserInfo = (info: AdminUserInfo): void => {
      userInfo.value = info
    }

    const logout = (): void => {
      token.value = ''
      userInfo.value = createInitUserInfo()
    }

    const removeToken = (): void => {
      token.value = ''
    }

    /** 未登录时先尝试用 HttpOnly Cookie 刷新一次（刷新页面后仍能续上） */
    const ensureLogin = async (): Promise<boolean> => {
      if (isLogin()) return true
      return tryRefreshToken()
    }

    return {
      token,
      userInfo,
      roleName,
      isLogin,
      setToken,
      setUserInfo,
      logout,
      removeToken,
      ensureLogin,
    }
  },
  {
    persist: {
      storage: sessionStorage,
      // 只持久化这两个字段；其它状态刷新后回默认值
      pick: ['token', 'userInfo'],
    },
  },
)

/** 组件外获取 store 实例 */
export function getUserStore() {
  return useUserStore()
}
