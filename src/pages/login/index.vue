<script setup lang="ts">
/**
 * 登录页（迁移自 `tj-admin/src/pages/login/index.vue` + `components/LoginPass.vue`）。
 *
 * 登录表单始终由服务端校验账号和密码，图片验证码只在页面内校验。
 */
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { adminLogin } from '@/api/auth'
import { getCurrentUser } from '@/api/user'
import { useUserStore } from '@/stores/user'

definePage({
  meta: {
    layout: 'blank',
    title: '登录',
  },
})

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = ref({
  account: '',
  password: '',
  captcha: '',
  rememberMe: false,
})

const CAPTCHA_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CAPTCHA_LENGTH = 4
const captchaAngles = [-12, 8, -7, 11]

function generateCaptcha(): string {
  const random = crypto.getRandomValues(new Uint8Array(CAPTCHA_LENGTH))
  return Array.from(random, (value) =>
    CAPTCHA_ALPHABET.charAt(value % CAPTCHA_ALPHABET.length),
  ).join('')
}

const captchaCode = ref(generateCaptcha())

function refreshCaptcha(): void {
  captchaCode.value = generateCaptcha()
  form.value.captcha = ''
  formRef.value?.clearValidate('captcha')
}

const rules: FormRules<typeof form.value> = {
  account: [{ required: true, whitespace: true, message: '请输入用户名或手机号', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
  captcha: [
    { required: true, whitespace: true, message: '请输入图片验证码', trigger: 'blur' },
    {
      validator: (_rule, value: string) =>
        value.trim().toUpperCase() === captchaCode.value || new Error('验证码不正确'),
      trigger: 'blur',
    },
  ],
}

/** 登录成功后的跳转目标：`?redirect=` 优先，其次工作台 */
function resolveRedirect(): string {
  const redirect = route.query.redirect
  return typeof redirect === 'string' && redirect.startsWith('/') ? redirect : '/main'
}

async function handleSubmit(): Promise<void> {
  if (submitting.value) return
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid || submitting.value) return

  submitting.value = true
  try {
    const account = form.value.account.trim()
    const loginRes = await adminLogin({
      type: 1,
      ...(/^1\d{10}$/.test(account) ? { cellPhone: account } : { username: account }),
      password: form.value.password,
      rememberMe: form.value.rememberMe,
    })
    const token = loginRes?.data
    if (!token) {
      ElMessage.error('登录失败：服务端未返回令牌')
      refreshCaptcha()
      return
    }
    // 换账号时不要短暂展示上一个管理员残留的昵称/头像。
    userStore.setUserInfo({})
    userStore.setToken(token)

    // 2. 再取一次用户资料（失败不影响登录本身，页面上会退化成"管理员"）
    try {
      const detailRes = await getCurrentUser()
      if (detailRes?.data) userStore.setUserInfo(detailRes.data)
    } catch {
      // 拦截器已提示，这里只是拿不到昵称/头像
    }

    ElMessage.success('登录成功！')
    await router.push(resolveRedirect())
  } catch {
    userStore.removeToken()
    refreshCaptcha()
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="login-page">
    <!--
      背景：老项目用全屏视频（`@/assets/login.mp4`），不是渐变。
      属性含义与老项目一致：autoplay + loop + muted（muted 是自动播放的硬性前提，
      去掉它浏览器会拦截播放）+ playsinline（兼容移动端）。
      `object-fit: cover` 让视频铺满且不变形。

      ⚠️ `preload` 必须带值：老项目写的是裸属性 `<video ... preload>`，本项目开着
      vue-tsc 的模板类型检查，裸属性会被推成 `boolean` 而 `preload` 声明是 `string`
      → `TS2322`（`pnpm run type-check` 会红，而 `pnpm run check` 查不到）。
      `preload` 是**枚举属性**，空串属于非法值、按规范回落到 `auto`，
      所以显式写 `auto` 与老项目的实际渲染行为完全一致。
    -->
    <video class="login-video" autoplay loop muted playsinline preload="auto">
      <source src="@/assets/login.mp4" type="video/mp4" />
    </video>

    <div class="login-card">
      <!-- 品牌区：用 logo.png（老项目同款），而不是自造的圆点占位 -->
      <div class="login-brand">
        <img src="@/assets/logo.png" alt="天机学堂" width="197" height="60" />
      </div>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="0"
        class="login-form"
        @submit.prevent="handleSubmit"
      >
        <el-form-item prop="account">
          <el-input
            v-model="form.account"
            aria-label="用户名或手机号"
            autocomplete="username"
            placeholder="请输入用户名或手机号"
            maxlength="32"
          >
            <!-- 前置图标：老项目用 `#prepend` 插槽放 icon_user.png / icon_pass.png，
                 并用 scoped 样式把它绝对定位成一个左侧的灰色方块（见下方 <style>） -->
            <template #prepend>
              <img src="@/assets/icon_user.png" alt="" />
            </template>
          </el-input>
        </el-form-item>

        <el-form-item prop="password">
          <el-input
            v-model="form.password"
            aria-label="密码"
            autocomplete="current-password"
            type="password"
            placeholder="请输入密码"
            show-password
          >
            <template #prepend>
              <img src="@/assets/icon_pass.png" alt="" />
            </template>
          </el-input>
        </el-form-item>

        <el-form-item prop="captcha">
          <div class="login-captcha">
            <el-input
              v-model="form.captcha"
              aria-label="图片验证码"
              autocomplete="off"
              placeholder="请输入验证码"
              :maxlength="CAPTCHA_LENGTH"
            />
            <button
              type="button"
              class="login-captcha__image"
              aria-label="刷新图片验证码"
              title="点击刷新图片验证码"
              :disabled="submitting"
              @click="refreshCaptcha"
            >
              <svg width="104" height="40" viewBox="0 0 104 40" aria-hidden="true">
                <path d="M0 26 Q30 7 53 24 T104 16 M5 34 Q42 18 96 32" />
                <text
                  v-for="(character, index) in captchaCode"
                  :key="index"
                  :x="19 + index * 22"
                  y="28"
                  :rotate="captchaAngles[index]"
                >
                  {{ character }}
                </text>
              </svg>
            </button>
          </div>
        </el-form-item>

        <el-form-item>
          <el-checkbox v-model="form.rememberMe">记住我（7 天内免登录）</el-checkbox>
        </el-form-item>

        <el-form-item>
          <!--
            主按钮用老项目的拼合类（`bt button primary` = 块级 + 40px 高/圆角 20px + 暖橙底），
            这样与老后台其它页面的主按钮是同一套视觉。

            ⚠️ 必须用 `<button>` 而不是 `<div>`：
            老项目那里是 `<div class="bt button primary" @click>`，但 div 没有按钮语义 ——
            屏幕阅读器读不出它是按钮，键盘 Tab 也聚焦不到，回车/空格都无法触发。
            之前照抄成 div 的直接后果就是 e2e 的 `getByRole('button')` 找不到它，
            这暴露的是**无障碍缺陷**，不是测试写错了。
            按钮的外观与 `<button>` 的原生样式无关（下面用 CSS 全部接管），
            所以换成 button 不会改变视觉。
          -->
          <button
            type="submit"
            class="bt button primary"
            :class="submitting ? 'cur-na opacity-60' : ''"
            :disabled="submitting"
          >
            {{ submitting ? '登录中…' : '登 录' }}
          </button>
        </el-form-item>
      </el-form>
    </div>
  </div>
</template>

<style lang="scss" scoped>
/**
 * 登录页样式对齐老项目 `tj-admin/src/pages/login/`：
 *   - 全屏视频背景（index.scss 的 .loginWrapper / .loginVideo）
 *   - 白色圆角卡片、shadow、padding 与老项目一致（.login）
 */
.login-page {
  position: relative;
  display: grid;
  min-height: 100vh;
  min-height: 100svh;
  padding: 24px 16px;
  place-items: center;
}

.login-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.login-card {
  position: relative;
  width: min(100%, 400px);
  padding: 38px clamp(24px, 7vw, 52px) 28px;
  background: #fff;
  border-radius: 34px;
  box-shadow: 0 2px 5px 3px rgb(0 0 0 / 10%);
  box-sizing: border-box;
}

.login-brand {
  display: flex;
  justify-content: center;
  height: 60px;
  text-align: center;

  img {
    width: 197px;
    height: 60px;
  }
}

.login-form {
  margin-top: 24px;

  :deep(.el-form-item__error) {
    position: static;
    flex: 0 0 100%;
    padding-top: 4px;
    line-height: 1.4;
  }

  :deep(.el-form-item:last-child) {
    margin-bottom: 0;
  }
}

.login-captcha {
  display: flex;
  width: 100%;
  gap: 10px;
  align-items: stretch;

  :deep(.el-input) {
    min-width: 0;
    flex: 1;
  }
}

.login-captcha__image {
  display: grid;
  flex: 0 0 auto;
  padding: 0;
  overflow: hidden;
  border: 1px solid #ffdbd0;
  border-radius: 6px;
  background: #fff2ed;
  cursor: pointer;

  path {
    fill: none;
    stroke: #e9a18c;
    stroke-width: 1;
  }

  text {
    fill: #803d2a;
    font: 700 23px monospace;
    text-anchor: middle;
    user-select: none;
  }
}

/**
 * 登录按钮的高度修正。
 *
 * `bt button primary` 这几个 shortcut 里给的是 `line-height: 40px`，靠行高把高度撑到 40px ——
 * 老项目用的是 `<div>`，行高就是高度，没问题。
 * 换成 `<button>` 之后不行了：`<button>` 的原生样式带 `padding` 与 `border`，
 * 且高度由"内容 + padding + border"共同决定，实测只有 **35px**（少 5px），
 * 与老项目 40px 对不上。
 *
 * 所以这里显式锁死 height 并清掉原生 padding/border。
 * 用 `<button>` 换来的是键盘可聚焦、回车可提交、屏幕阅读器能识别为按钮 ——
 * 这些是无障碍上的硬要求，值得多这几行 CSS。
 */
.bt.button.primary {
  box-sizing: border-box;
  height: 40px;
  padding: 0 30px;
  border: 0 none;
  font-family: inherit;
}

/**
 * 输入框前置图标。
 *
 * 为什么用绝对定位而不是 Element Plus 默认的 group 布局：
 * 老项目就是这么做的 —— 把 `#prepend` 绝对定位到输入框左侧、盖在 wrapper 上，
 * 形成一个灰色方块（#EAE7E7 + 1px #E9E9EB 边框、左侧圆角），
 * 同时把 wrapper 的 padding-left 加到 60px 给图标让位。
 * 照抄这套是为了让输入框的**内部结构与老后台完全一致**，
 * 否则即使颜色对了，输入区的观感仍然不同。
 */
:deep(.el-input-group__prepend) {
  position: absolute;
  top: 1px;
  left: 1px;
  z-index: 1;
  height: 38px;
  min-height: 38px;
  padding: 0 14px;
  background: #eae7e7;
  border: solid 1px #e9e9eb;
  border-radius: 6px 0 0 6px;
  box-shadow: none;

  img {
    width: 21px;
    height: 21px;
  }
}

:deep(.el-input-group--prepend .el-input__wrapper) {
  padding-left: 60px;
  border-radius: 6px;
}

:deep(.el-input__wrapper:hover),
:deep(.el-input__wrapper.is-focus) {
  border: solid 1px #e9e9eb;
  box-shadow: none;
}
</style>
