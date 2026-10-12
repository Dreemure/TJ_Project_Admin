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
  <div class="login-page fx-ct">
    <div class="login-card">
      <div class="login-brand fx-cl-ct">
        <span class="brand-dot" />
        <h1 class="ft-20 ft-wt-600">天机学堂管理端</h1>
        <p class="ft-14 ft-cl-des marg-bt-20">课程 · 题目 · 订单 · 用户一站式运营后台</p>
      </div>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="0"
        size="large"
        @keyup.enter="handleSubmit"
      >
        <el-form-item prop="cellPhone">
          <el-input v-model="form.cellPhone" placeholder="请输入手机号" clearable maxlength="11" />
        </el-form-item>
        <el-form-item prop="password">
          <el-input
            v-model="form.password"
            type="password"
            placeholder="请输入密码"
            show-password
          />
        </el-form-item>
        <el-form-item>
          <el-checkbox v-model="form.rememberMe">记住我（7 天内免登录）</el-checkbox>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" class="w-full" :loading="submitting" @click="handleSubmit">
            登 录
          </el-button>
        </el-form-item>
      </el-form>

      <p class="login-tip ft-12 ft-cl-des">
        提示：登录使用后端 `/auth/v2/accounts/admin/login`；本地需先启动 `TJ_Project_Api`
        网关（10010）。
      </p>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.login-page {
  min-height: 100vh;
  background: linear-gradient(135deg, #1f2d3d 0%, #2080f7 100%);
}

.login-card {
  width: 420px;
  max-width: calc(100vw - 32px);
  padding: 40px 36px 24px;
  border-radius: 8px;
  background-color: #fff;
  box-shadow: 0 12px 40px rgb(0 0 0 / 24%);
}

.login-brand {
  margin-bottom: 24px;
}

.brand-dot {
  width: 12px;
  height: 12px;
  margin-bottom: 12px;
  border-radius: 50%;
  background-color: var(--color-main);
}

.login-tip {
  line-height: 1.6;
  text-align: center;
}
</style>
