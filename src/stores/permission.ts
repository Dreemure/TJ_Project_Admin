/**
 * 权限 store：把当前登录用户的 token 声明转成「能不能做某事」。
 *
 * 用法（组合式，二选一里的 `usePermission()`）：
 * ```vue
 * <script setup lang="ts">
 * import { PERMISSION } from '@/config/permission-codes'
 * import { usePermission } from '@/stores/permission'
 *
 * const { has } = usePermission()
 * </script>
 *
 * <template>
 *   <el-button v-if="has(PERMISSION.COURSE_MANAGE)">新增课程</el-button>
 * </template>
 * ```
 *
 * 组合式函数直接返回 store：模板里调用 `has()` 会读取 computed，权限变化
 * （换账号 / 刷新 token）后视图自动更新。
 */
import { computed } from 'vue'
import { defineStore } from 'pinia'

import { useUserStore } from '@/stores/user'
import { createPermissionChecker, decodeTokenClaims } from '@/utils/permission'

export const usePermissionStore = defineStore('permission', () => {
  const userStore = useUserStore()

  /** token 是 sessionStorage 里的 ref，退出/刷新后会触发重算 */
  const claims = computed(() => decodeTokenClaims(userStore.token))
  const checker = computed(() => createPermissionChecker(claims.value))

  return {
    claims,
    isSuperAdmin: computed(() => checker.value.isSuperAdmin),
    privileges: computed(() => checker.value.privileges),
    has: (code?: string | null) => checker.value.has(code),
    hasAny: (codes: readonly string[]) => checker.value.hasAny(codes),
  }
})

/** 语义化入口；后续若要加 v-permission 指令，复用同一个 store 即可 */
export function usePermission() {
  return usePermissionStore()
}
