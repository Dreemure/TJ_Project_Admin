<script setup lang="ts">
/**
 * 登录页（迁移自 `tj-admin/src/pages/login/index.vue` + `components/LoginPass.vue`）。
 *
 * 与老项目的差异：
 *   - 老项目把账号密码**写死在源码里**（`13500010002` / `admin`）并预填到输入框，
 *     这里只保留 placeholder，不预填任何凭据；
 *   - 老项目登录成功后调的是 `/us/users/me`（旧前缀），本项目走 `/user/v2/users/me`；
 *   - 老项目"退出登录"只是清 sessionStorage，这里登录前先 `logout()` 走服务端失效。
 *
 * 布局：用 `blank` 布局（`src/layouts/blank.vue`），不套后台主框架 —— 这正是
 * `vite-plugin-vue-layouts` 的按路由 meta 指定布局的能力。
 */
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { adminLogin, type LoginFormDTO } from '@/api/auth'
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

const form = ref<LoginFormDTO>({
  type: 1,
  cellPhone: '',
  password: '',
  rememberMe: false,
})

/** 与老项目 `verifyPone` 完全一致的正则（迁移时不改动校验口径） */
const PHONE_REGEX = /^(13[0-9]|14[01456879]|15[0-35-9]|16[2567]|17[0-8]|18[0-9]|19[0-35-9])\d{8}$/

const rules: FormRules<LoginFormDTO> = {
  cellPhone: [
    { required: true, message: '手机号为空，请输入手机号！', trigger: 'blur' },
    { pattern: PHONE_REGEX, message: '手机号格式错误，请重新输入', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '密码为空，请输入密码！', trigger: 'blur' },
    { min: 4, max: 16, message: '密码格式错误，请重新输入！', trigger: 'blur' },
  ],
}

/** 登录成功后的跳转目标：`?redirect=` 优先，其次工作台 */
function resolveRedirect(): string {
  const redirect = route.query.redirect
  return typeof redirect === 'string' && redirect.startsWith('/') ? redirect : '/main'
}

async function handleSubmit(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  if (submitting.value) return

  submitting.value = true
  try {
    // 1. 登录拿 token（后端只返回令牌字符串，不含用户信息）
    const loginRes = await adminLogin(form.value)
    const token = loginRes?.data
    if (!token) {
      ElMessage.error('登录失败：服务端未返回令牌')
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
    // 拦截器已统一提示错误，这里只负责复位提交态
    userStore.removeToken()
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
        @keyup.enter="handleSubmit"
      >
        <el-form-item prop="cellPhone">
          <el-input v-model="form.cellPhone" placeholder="请输入手机号" maxlength="11">
            <!-- 前置图标：老项目用 `#prepend` 插槽放 icon_user.png / icon_pass.png，
                 并用 scoped 样式把它绝对定位成一个左侧的灰色方块（见下方 <style>） -->
            <template #prepend>
              <img src="@/assets/icon_user.png" alt="" />
            </template>
          </el-input>
        </el-form-item>

        <el-form-item prop="password" class="pass">
          <el-input v-model="form.password" type="password" placeholder="请输入密码" show-password>
            <template #prepend>
              <img src="@/assets/icon_pass.png" alt="" />
            </template>
          </el-input>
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
            type="button"
            class="bt button primary"
            :class="submitting ? 'cur-na opacity-60' : ''"
            :disabled="submitting"
            @click="handleSubmit"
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
  height: 100vh;
  overflow: hidden;
}

.login-video {
  display: inline-block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.login-card {
  position: absolute;
  top: 30%;
  left: 50%;
  z-index: 9;
  width: 400px;
  max-width: calc(100vw - 32px);
  margin: 0 auto;
  padding: 58px 59px 46px;
  background: #fff;
  border-radius: 34px;
  box-shadow: 0 2px 5px 3px rgb(0 0 0 / 10%);
  transform: translateX(-50%);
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
  margin-top: 40px;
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

/* 密码项在老项目里额外留 40px 下边距（.pass），保持相同节奏 */
.pass {
  margin-bottom: 40px;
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

:deep(.el-input__wrapper) {
  padding-left: 60px;
  border-radius: 6px;
}

:deep(.el-input__wrapper:hover),
:deep(.el-input__wrapper.is-focus) {
  border: solid 1px #e9e9eb;
  box-shadow: none;
}
</style>
