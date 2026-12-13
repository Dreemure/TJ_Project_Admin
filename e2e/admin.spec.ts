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
/** 可解码的假 JWT：roleId=1（超管），保证菜单/路由守卫放行 */
const FAKE_JWT = `e2e.${Buffer.from(JSON.stringify({ roleId: 1, perm: [] })).toString('base64url')}.sig`

async function seedToken(page: import('@playwright/test').Page): Promise<void> {
  await page.addInitScript((token) => {
    // 必须是可解码的 JWT：菜单/路由守卫按 token 里的 roleId/perm 过滤，
    // 纯字符串会被当成「无任何权限」，订单管理等有 code 的菜单会被隐藏。
    window.sessionStorage.setItem('adminToken', token)
    window.sessionStorage.setItem('adminUserInfo', JSON.stringify({ name: 'e2e' }))
  }, FAKE_JWT)
}

test('未登录访问受保护路由会被重定向到登录页', async ({ page }) => {
  await page.goto('/order')
  await expect(page).toHaveURL(/\/login/)
  // 重定向时带上原始地址，登录后能跳回去
  await expect(page).toHaveURL(/redirect=/)
})

test('登录页渲染表单与品牌信息', async ({ page }) => {
  await page.goto('/login')

  await expect(page.getByPlaceholder('请输入用户名或手机号')).toBeVisible()
  await expect(page.getByPlaceholder('请输入密码')).toBeVisible()
  await expect(page.getByPlaceholder('请输入验证码')).toBeVisible()
  await expect(page.getByRole('button', { name: '刷新图片验证码' })).toBeVisible()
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

test('窄屏登录校验提示在输入框下方，登录按钮可访问', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 480 })
  await page.goto('/login')
  const submit = page.getByRole('button', { name: '登 录' })
  await submit.click()
  const account = page.getByPlaceholder('请输入用户名或手机号')
  const error = page.locator('.el-form-item__error').getByText('请输入用户名或手机号')
  await expect(error).toBeVisible()
  const field = (await account.boundingBox())!
  const message = (await error.boundingBox())!
  expect(message.y).toBeGreaterThanOrEqual(field.y + field.height)
  await expect(submit).toBeVisible()
})

test('图片验证码阻止错误提交，刷新后可用键盘登录', async ({ page }) => {
  let attempts = 0
  await page.route('**/auth/v2/accounts/admin/login', async (route) => {
    attempts++
    expect(route.request().postDataJSON()).toEqual({
      type: 1,
      username: 'admin',
      password: 'admin',
      rememberMe: false,
    })
    await route.fulfill({ json: { code: 200, data: 'e2e-fake-token' } })
  })
  await page.route('**/user/v2/users/me', (route) =>
    route.fulfill({ json: { code: 200, data: { name: '管理员' } } }),
  )

  await page.goto('/login')
  await page.getByPlaceholder('请输入用户名或手机号').fill('admin')
  await page.getByPlaceholder('请输入密码').fill('admin')
  const captcha = page.getByRole('textbox', { name: '图片验证码' })
  await captcha.fill('0000')
  await page.getByRole('button', { name: '登 录' }).click()
  await expect(page.getByText('验证码不正确')).toBeVisible()
  expect(attempts).toBe(0)

  const refresh = page.getByRole('button', { name: '刷新图片验证码' })
  await refresh.click()
  await expect(captcha).toHaveValue('')
  await expect(page.getByText('验证码不正确')).toHaveCount(0)
  const code = (await refresh.locator('text').allTextContents()).map((c) => c.trim()).join('')
  expect(code).toMatch(/^[A-Z2-9]{4}$/)
  await captcha.fill(code.toLowerCase())
  await captcha.press('Enter')
  await expect(page).toHaveURL(/\/main$/)
  expect(attempts).toBe(1)
})

test('新标签页恢复后台会话并按完整时间查询当天订单', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('adminSessionHint', '1'))
  await page.route('**/auth/v2/accounts/admin/refresh', (route) =>
    route.fulfill({ json: { code: 200, data: FAKE_JWT } }),
  )
  const isOrderPage = (url: URL) => url.pathname.endsWith('/trade/v2/order-details/page')
  await page.route(isOrderPage, (route) =>
    route.fulfill({ json: { code: 200, data: { list: [], total: 0, pages: 0 } } }),
  )
  const orderRequest = page.waitForRequest((request) => isOrderPage(new URL(request.url())))

  await page.goto('/order')
  await expect(page).toHaveURL(/\/order$/)
  const request = await orderRequest
  const dates = new URL(request.url()).searchParams
  expect(request.headers().authorization).toBe(FAKE_JWT)
  expect(dates.get('orderStartTime')).toMatch(/^\d{4}-\d{2}-\d{2} 00:00:00$/)
  expect(dates.get('orderEndTime')).toMatch(/^\d{4}-\d{2}-\d{2} 23:59:59$/)
})

test('有 token 时显示主菜单并可通过昵称进入个人中心', async ({ page }) => {
  await seedToken(page)
  await page.goto('/main')

  await expect(page.getByText('工作台').first()).toBeVisible()
  await expect(page.getByText('课程管理')).toBeVisible()
  await expect(page.getByText('订单管理')).toBeVisible()
  const profile = page.getByRole('link', { name: 'e2e' })
  await expect(profile).toBeVisible()
  await profile.click()
  await expect(page).toHaveURL(/\/my$/)
})

test('今日数据展示零值，刷新失败时保留上一次读取结果', async ({ page }) => {
  const url = '**/data/v2/data/today'
  await seedToken(page)
  await page.route('**/v2/**', (route) => route.fulfill({ json: { code: 200, data: {} } }))
  await page.route(url, (route) =>
    route.fulfill({
      json: { code: 200, data: { visits: 0, orderAmount: 0, orderNum: 0, stuNewNum: 0 } },
    }),
  )
  await page.goto('/main')

  const section = page.getByRole('region', { name: '今日数据' })
  await expect(section.getByText('0', { exact: true })).toHaveCount(4)
  const readTime = section.getByText(/^刷新于/)
  await expect(readTime).toBeVisible()
  const firstReadTime = await readTime.innerText()

  await page.unroute(url)
  await page.route(url, (route) => route.fulfill({ status: 503 }))
  await section.getByRole('button', { name: '刷新' }).click()
  await expect(section.getByText('刷新失败，当前显示上次读取结果。')).toBeVisible()
  await expect(readTime).toHaveText(firstReadTime)
  await expect(section.getByText('0', { exact: true })).toHaveCount(4)

  await page.reload()
  await expect(section.getByText('今日数据加载失败，请刷新重试。')).toBeVisible()
  await expect(section.getByText('—', { exact: true })).toHaveCount(4)
  await expect(readTime).toHaveCount(0)
})

test('未知路径走兜底路由到 404 页', async ({ page }) => {
  await seedToken(page)
  await page.goto('/this/route/does/not/exist')

  await expect(page).toHaveURL(/\/result\/404/)
  await expect(page.getByText('抱歉，你访问的页面不存在或已被移除')).toBeVisible()
})
