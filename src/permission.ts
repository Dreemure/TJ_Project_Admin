/**
 * 全局路由守卫（迁移自 `tj-admin/src/permission.js`，按本项目规范重写）。
 *
 * 老项目的守卫有三件事：进度条、`whiteListRouters = ['/login']` 的白名单校验、
 * 以及一段**从未被调用**的 `initRoutes(roles)` 动态路由。第三件在这里不做：
 *   - 后端 `tj-auth` 的菜单/角色/权限接口全部需要 `menu:*` / `role:*` 权限，
 *     而系统只授予 `ROLE_*`，调用一律 403（详见 `docs/api-controllers.md`；
 *   - 老项目里 `initRoutes` 本来就没被调用过，属于死代码。
 * 所以菜单可见性统一由**路由 meta**（`meta.hidden` / `meta.title`）驱动，见 `src/layouts/index.vue`。
 *
 * 与用户端的差异：后台**必须**登录（白名单之外一律跳登录页），用户端允许匿名浏览。
 */
import router from '@/router'
import { logout as logoutServer } from '@/api/auth'
import { WHITE_LIST_ROUTES } from '@/config/global'
import { findMenuPermission } from '@/config/menu'
import { usePermissionStore } from '@/stores/permission'
import { useUserStore } from '@/stores/user'
import { progress } from '@/utils/progress'

/** 页面标题后缀（浏览器标签页） */
const TITLE_SUFFIX = '天机学堂管理端'

router.beforeEach(async (to) => {
  progress.start()

  const userStore = useUserStore()

  // 已登录还去登录页：先退出，方便换账号（与老项目 / 用户端行为一致）
  if (to.path === '/login' && userStore.isLogin()) {
    await logoutServer().catch(() => undefined)
    userStore.logout()
    return true
  }

  if (WHITE_LIST_ROUTES.includes(to.path)) {
    return true
  }

  if (!userStore.isLogin()) {
    // 新标签页或浏览器重启后 sessionStorage 为空，但 HttpOnly refresh Cookie
    // 可能仍然有效；先恢复一次服务端会话，再决定是否跳登录页。
    const restored = await userStore.ensureLogin()
    if (!restored) {
      return { path: '/login', query: { redirect: to.fullPath } }
    }
  }

  // 菜单/路由权限：`menu.ts` 里配置了 code 的路径，没有对应权限码就送到 403。
  // 未配置 code 的路径（工作台、助手知识库、媒资管理）仍然登录即可访问。
  const permissionStore = usePermissionStore()
  const requiredCode = findMenuPermission(to.path)
  if (requiredCode && !permissionStore.has(requiredCode)) {
    return { path: '/result/403', query: { redirect: to.fullPath } }
  }

  return true
})

router.afterEach((to) => {
  progress.done()

  // 标题：路由 meta.title 优先（文件式路由里用 `definePage({ meta: { title: 'xx' } })` 声明）
  const title = typeof to.meta.title === 'string' ? to.meta.title : ''
  document.title = title ? `${title} - ${TITLE_SUFFIX}` : TITLE_SUFFIX
})

// 导航出错也要收尾，否则进度条会停在 90%
router.onError(() => {
  progress.done()
})
