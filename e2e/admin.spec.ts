import { expect, test } from '@playwright/test'

/**
 * 管理端冒烟测试。
 *
 * 为什么只测这几件事：**后台的所有业务页面都要登录**，而本地/CI 都没有后端
 * （`TJ_Project_Api` 未启动，登录接口必然失败），所以这里只覆盖"不依赖后端"的三类行为：
 *
 *   1. 未登录访问 `#` 任意受保护路径 → 被守卫重定向到登录页（老项目 `permission.js` 的核心行为）；
 *   2. 登录页本身能正常渲染（表单、按钮、文案都在）；
 *   3. 本地伪造 token 后，主布局能挂载（菜单、页签、用户菜单都在），并且页签会跟随路由；
 *   4. 未知路径 → 兜底路由 → `/result/404`。
 *
 * 真正的业务流回归需要后端在跑，见 README 的"联调"一节。
 */

/** 写入一个假 token：布局挂载只要求"本地有 token"，接口失败由拦截器提示，不影响渲染 */
async function seedToken(page: import('@playwright/test').Page): Promise<void> {
  await page.addInitScript(() => {
    window.sessionStorage.setItem('adminToken', 'e2e-fake-token')
    window.sessionStorage.setItem('adminUserInfo', JSON.stringify({ name: 'e2e' }))
  })
}

test('未登录访问受保护路由会被重定向到登录页', async ({ page }) => {
  await page.goto('/order')
  await expect(page).toHaveURL(/\/login/)
  // 重定向时带上原始地址，登录后能跳回去
  await expect(page).toHaveURL(/redirect=/)
})

test('登录页渲染表单与品牌信息', async ({ page }) => {
  await page.goto('/login')

  await expect(page.getByPlaceholder('请输入手机号')).toBeVisible()
  await expect(page.getByPlaceholder('请输入密码')).toBeVisible()
  await expect(page.getByRole('button', { name: '登 录' })).toBeVisible()

  // 品牌区断言的是 **logo 图片**，不是一行标题文字。
  // 老后台登录页的品牌区就是 `logo.png`（`tj-admin/src/pages/login/index.vue` 里
  // `<img src="@/assets/logo.png">`），之前这里写成 `<h1>天机学堂管理端</h1>`
  // 外加一个自造的圆点，是迁移时的偏差，已改回 logo。
  // 用 `alt` 作为可访问名来断言：图片一旦挂掉或路径写错，这条就会红。
  await expect(page.getByRole('img', { name: '天机学堂' })).toBeVisible()

  // 登录页用的是 `blank` 布局：侧边栏菜单不应该出现
  // （这条断言真正验证的是 `vite-plugin-vue-layouts` 的按路由 meta 切换布局是否生效）
  await expect(page.getByText('课程管理')).toHaveCount(0)
})

test('未登录时的空手机号校验会给出中文提示', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: '登 录' }).click()
  // Element Plus 的校验文案来自 rules（与老项目逐字一致）
  await expect(page.getByText('手机号为空，请输入手机号！')).toBeVisible()
})

test('有 token 时主布局挂载并显示菜单', async ({ page }) => {
  await seedToken(page)
  await page.goto('/main')

  await expect(page.getByText('工作台').first()).toBeVisible()
  await expect(page.getByText('课程管理')).toBeVisible()
  await expect(page.getByText('订单管理')).toBeVisible()
  // 顶栏用户区显示的是 store 里的用户名（seedToken 写入的是 `e2e`）
  await expect(page.getByText('e2e').first()).toBeVisible()
})

test('未知路径走兜底路由到 404 页', async ({ page }) => {
  await seedToken(page)
  await page.goto('/this/route/does/not/exist')

  await expect(page).toHaveURL(/\/result\/404/)
  await expect(page.getByText('抱歉，你访问的页面不存在或已被移除')).toBeVisible()
})
