<script setup lang="ts">
/**
 * 个人中心（迁移自 `tj-admin/src/pages/my/index.vue` + `components/{teacher,user}.vue`）。
 *
 * 与老项目的差异（都是「合并 / 减少」，没有新增能力）：
 *   - 老项目按 sessionStorage 里的 `type` 分叉渲染两个几乎一样的子组件（教师 / 后台用户）；
 *     而 `GET /user/v2/users/me` 返回的 `UserDetailVO` **没有** `type` 字段，事实上也分不出来 → 合成一个表单；
 *   - 头像与教师形象照上传不做：老项目 `UploadImage` 的用法本来就被注释掉了，新后端也没有上传接口；
 *   - `job` / `photo` 只在 `UserDTO`（写入）里有、`UserDetailVO`（读取）里没有 → 不做
 *     （读了也不知道原值，提交等于把用户已有的岗位/形象照覆盖成空）；
 *   - 老项目进入编辑前会调 `GET /us/users/checkPasswd/{id}` 预校验旧密码，新后端**没有这个接口**，
 *     改成提交时由后端校验（密码不对会返回业务错误码，由 axios 拦截器提示，页面不再自己弹错）。
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { useBoolean } from 'vue-hooks-plus'

import {
  getAdminSessions,
  revokeAdminSession,
  revokeAllAdminSessions,
  revokeOtherAdminSessions,
  type AdminSession,
} from '@/api/auth'
import { getCurrentUser, updateCurrentUser, type UserDTO, type UserInfo } from '@/api/user'
import { useUserStore } from '@/stores/user'
import { formatTimeOrdinary } from '@/utils/datetime'

definePage({ meta: { title: '个人中心' } })

const router = useRouter()
const userStore = useUserStore()

/** 头像兜底：`icon` 可能是空串或外链失效，用名字首字母顶上（与布局顶栏一致） */
const avatarText = computed<string>(() => (userStore.userInfo.name ?? '管').slice(0, 1))

/** 注册时间：与老项目一样只做展示，格式 `YYYY.MM.DD HH:mm:ss`（解析不出来给 `-`，不显示 Invalid Date） */
const createTimeText = computed<string>(
  () => formatTimeOrdinary(userStore.userInfo.createTime) ?? '-',
)

// ==================== 资料表单 ====================

/**
 * 可编辑字段：只有 `UserDetailVO` 里读得到、且后端允许自助修改的那些。
 * 用户名称 / 手机号 / 角色按老项目提示「联系管理员修改」，这里保持只读（手机号另有 `PUT /user/v2/users/phone`）。
 */
interface ProfileForm {
  email: string
  qq: string
  intro: string
  province: string
  city: string
  district: string
  /** 性别：0 男 / 1 女（后端 `@EnumValid({0, 1})`） */
  gender: number | undefined
}

/** 密码区（老项目用「修改密码」链接切换显隐；确认新密码只在前端校验，不会提交给后端） */
interface PasswordForm {
  oldPassword: string
  password: string
  checkPassword: string
}

const formRef = ref<FormInstance>()
/** 密码表单的 ref：密码区是 `v-if` 出来的，收起时这个 ref 是 undefined，校验要跳过 */
const passwordFormRef = ref<FormInstance>()
const submitting = ref(false)
const refreshing = ref(false)

/**
 * 「修改密码」区的显隐。
 *
 * 用 `useBoolean` 而不是 `ref(false)`：它是纯开关（读 5 处、写 2 处），`toggle` / `setFalse`
 * 把"点链接切换"和"保存成功后收起"两种意图分开写；只读 ref 也挡住了直接赋值。
 * ⚠️ `submitting` / `refreshing` 这两个就保持 `ref(false)`：它们要按请求结果分别置位，
 * 用 `useBoolean` 只会多一层包装，不减少任何重复。
 */
const [showPassword, { toggle: togglePassword, setFalse: hidePassword }] = useBoolean(false)

const profile = reactive<ProfileForm>({
  email: '',
  qq: '',
  intro: '',
  province: '',
  city: '',
  district: '',
  gender: undefined,
})

const pwd = reactive<PasswordForm>({ oldPassword: '', password: '', checkPassword: '' })

/** 用本地资料回填表单：`userInfo` 是持久化的，首屏就能看到内容，接口回来后再覆盖一次 */
function fillProfile(info: Partial<UserInfo>): void {
  profile.email = info.email ?? ''
  profile.qq = info.qq ?? ''
  profile.intro = info.intro ?? ''
  profile.province = info.province ?? ''
  profile.city = info.city ?? ''
  profile.district = info.district ?? ''
  profile.gender = info.gender
}

watch(() => userStore.userInfo, fillProfile, { immediate: true, deep: true })

const profileRules: FormRules<ProfileForm> = {
  email: [{ type: 'email', message: '邮箱格式错误，请重新输入', trigger: 'blur' }],
  qq: [{ max: 20, message: 'QQ号最多 20 个字符', trigger: 'blur' }],
  intro: [
    {
      // 老项目教师端是必填（10~200 字）；合并成一个表单后放宽为选填，但填了就按同一口径校验长度
      validator: (_rule, value, callback) => {
        const text = typeof value === 'string' ? value.trim() : ''
        if (text.length === 0) return callback()
        if (text.length < 10 || text.length > 200) {
          return callback(new Error('个人介绍请填写 10~200 个字'))
        }
        return callback()
      },
      trigger: 'blur',
    },
  ],
}

const passwordRules: FormRules<PasswordForm> = {
  oldPassword: [{ required: true, message: '密码为空，请输入密码', trigger: 'blur' }],
  password: [
    { required: true, message: '密码为空，请输入密码', trigger: 'blur' },
    { min: 6, max: 16, message: '密码格式错误，请重新输入', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value === pwd.oldPassword) {
          return callback(new Error('新密码不能与原密码一致，请重新输入'))
        }
        return callback()
      },
      trigger: 'blur',
    },
  ],
  checkPassword: [
    { required: true, message: '密码为空，请输入密码', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== pwd.password) {
          return callback(new Error('新密码与确认新密码不一致'))
        }
        return callback()
      },
      trigger: 'blur',
    },
  ],
}

// ==================== 读取 ====================

/**
 * 拉一次当前登录用户资料并写回 store（`GET /user/v2/users/me`）。
 *
 * @param tip 是否弹「资料已刷新」；保存后自动同步时传 `false`，避免和「修改成功」连着弹两条
 */
async function loadProfile(tip = true): Promise<void> {
  refreshing.value = true
  try {
    const res = await getCurrentUser()
    if (res?.data) {
      // store 是 sessionStorage 持久化的，写回后刷新页面也是最新资料（顶栏昵称同步更新）
      userStore.setUserInfo(res.data)
      if (tip) ElMessage.success('资料已刷新')
    }
  } catch {
    // 错误提示由 axios 拦截器统一负责；这里保留本地旧资料，表单不清空
  } finally {
    refreshing.value = false
  }
}

// ==================== 管理端在线会话 ====================

const sessions = ref<AdminSession[]>([])
const sessionsLoading = ref(false)
const sessionAction = ref('')

/** 从 User-Agent 提取一个足够识别的客户端名称，完整值仍保留在 title 中。 */
function clientLabel(userAgent: string): string {
  const ua = (userAgent || '').toLowerCase()
  if (ua.includes('edg/')) return 'Microsoft Edge'
  if (ua.includes('chrome/')) return 'Google Chrome'
  if (ua.includes('firefox/')) return 'Firefox'
  if (ua.includes('safari/')) return 'Safari'
  if (ua.includes('micromessenger')) return '微信'
  return userAgent || '未知客户端'
}

function sessionTime(value: string): string {
  return formatTimeOrdinary(value) ?? '-'
}

async function loadSessions(tip = false): Promise<void> {
  sessionsLoading.value = true
  try {
    const res = await getAdminSessions()
    sessions.value = res.data ?? []
    if (tip) ElMessage.success('在线会话已刷新')
  } catch {
    // 拦截器已处理 401/网络错误；旧版 token 不支持会话接口时也会落到这里。
  } finally {
    sessionsLoading.value = false
  }
}

async function removeSession(row: unknown): Promise<void> {
  if (typeof row !== 'object' || row === null || !('id' in row) || typeof row.id !== 'string') {
    return
  }
  const session = row as AdminSession
  const action = session.current ? '退出当前设备' : '撤销该设备'
  const confirmed = await ElMessageBox.confirm(`确定要${action}吗？`, '会话管理', {
    confirmButtonText: action,
    cancelButtonText: '取消',
    type: 'warning',
  })
    .then(() => true)
    .catch(() => false)
  if (!confirmed) return

  sessionAction.value = session.id
  try {
    await revokeAdminSession(session.id)
    if (session.current) {
      userStore.logout()
      await router.replace('/login')
      return
    }
    ElMessage.success('设备已退出')
    await loadSessions()
  } catch {
    // 统一错误提示由请求拦截器负责
  } finally {
    sessionAction.value = ''
  }
}

async function removeOtherSessions(): Promise<void> {
  const confirmed = await ElMessageBox.confirm('确定要退出除当前设备外的全部会话吗？', '会话管理', {
    confirmButtonText: '退出其他设备',
    cancelButtonText: '取消',
    type: 'warning',
  })
    .then(() => true)
    .catch(() => false)
  if (!confirmed) return

  sessionAction.value = 'others'
  try {
    const res = await revokeOtherAdminSessions()
    ElMessage.success(`已退出 ${res.data ?? 0} 个其他设备`)
    await loadSessions()
  } catch {
    // 统一错误提示由请求拦截器负责
  } finally {
    sessionAction.value = ''
  }
}

async function removeAllSessions(): Promise<void> {
  const confirmed = await ElMessageBox.confirm(
    '确定要退出全部设备吗？当前页面也会退出登录。',
    '会话管理',
    {
      confirmButtonText: '退出全部设备',
      cancelButtonText: '取消',
      type: 'warning',
    },
  )
    .then(() => true)
    .catch(() => false)
  if (!confirmed) return

  sessionAction.value = 'all'
  try {
    await revokeAllAdminSessions()
    userStore.logout()
    await router.replace('/login')
  } catch {
    // 统一错误提示由请求拦截器负责
  } finally {
    sessionAction.value = ''
  }
}

// 首屏：本次会话还没成功取过资料（store 里没有 id）就自动补一次
onMounted(() => {
  if (userStore.userInfo.id == null) void loadProfile(false)
  void loadSessions()
})

// ==================== 保存 ====================

/**
 * 组装 `PUT /user/v2/users` 的请求体。
 *
 * 三个后端约束必须同时满足，少一个就是 400（见 `tj-user` 的 `UserController#updateCurrentUser` 与 `UserFormDTO`）：
 *   1. `oldPassword` / `password` 上带 `@NotNull` → **必须传**；不改密码时传空串，
 *      Service 里按 `isNotBlank` 判断，只有两个都非空才真的改密码；
 *   2. `UserFormDTO` 继承了 `UserDTO` 的 `@NotNull type` → 必须带一个合法枚举值。它只用于过校验，
 *      Service 里 `detail.setType(null)` 会忽略它（用户类型不允许自助修改），所以固定传 1（`UserType.STAFF` 其他员工）。
 *      ⚠️ `@/api/user` 里「3 = 后台用户」的注释与后端枚举（1 员工 / 2 学员 / 3 老师）不符，别照那个来；
 *   3. `user_detail` 与 `user` 共用主键，Service 走的是 `updateById`，body 不带 `id` 会更新失败
 *      → 取 store 里登录用户的 `id`（雪花号，原样传字符串）。
 *
 * @returns 请求体；store 里没有 `id`（资料从未加载成功）时返回 `null`，由调用方提示刷新
 */
function buildPayload(): UserDTO | null {
  const id = userStore.userInfo.id
  if (id == null) return null

  return {
    id,
    type: 1,
    email: profile.email.trim(),
    qq: profile.qq.trim(),
    intro: profile.intro.trim(),
    province: profile.province.trim(),
    city: profile.city.trim(),
    district: profile.district.trim(),
    gender: profile.gender,
    // 空串 = 本次不改密码（后端按 isNotBlank 判断），同时满足 @NotNull
    oldPassword: showPassword.value ? pwd.oldPassword : '',
    password: showPassword.value ? pwd.password : '',
  }
}

/** 保存：校验 → 提交 → 成功提示 → 重新取一次资料（角色名等字段只有后端算得准） */
async function handleSubmit(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  if (showPassword.value) {
    const pwdValid = await passwordFormRef.value?.validate().catch(() => false)
    if (!pwdValid) return
  }

  const payload = buildPayload()
  if (!payload) {
    ElMessage.warning('用户资料还没加载出来（缺少 id），请先点「刷新资料」再保存')
    return
  }

  submitting.value = true
  try {
    await updateCurrentUser(payload)
    ElMessage.success(showPassword.value ? '密码修改成功' : '修改成功')
    // 改完密码立刻清空：不要把明文一直留在表单里
    pwd.oldPassword = ''
    pwd.password = ''
    pwd.checkPassword = ''
    hidePassword()
    await loadProfile(false)
  } catch {
    // 拦截器已提示（老项目这里还会再弹一次后端 msg，属于重复提示）
  } finally {
    submitting.value = false
  }
}

/** 取消：回工作台（老项目 `handleGetback` 的语义），未保存的改动直接丢弃 */
function handleCancel(): void {
  void router.push('/main')
}
</script>

<template>
  <div>
    <div class="page-card">
      <div class="fx-sb fx-al-ct marg-bt-20">
        <span class="ft-16 ft-wt-600">个人信息</span>
        <span class="ft-12 ft-cl-des">用户名称、手机号、角色请联系管理员进行修改</span>
      </div>

      <el-row :gutter="24">
        <!-- 只读资料 -->
        <el-col :xs="24" :md="10" :lg="8">
          <div class="fx-al-ct marg-bt-20">
            <el-avatar :size="64" :src="userStore.userInfo.icon">{{ avatarText }}</el-avatar>
            <div class="marg-lf-10">
              <div class="ft-18 ft-wt-600">{{ userStore.userInfo.name ?? '-' }}</div>
              <div class="ft-12 ft-cl-des">{{ userStore.userInfo.roleName || '未分配角色' }}</div>
            </div>
          </div>

          <el-descriptions :column="1" border>
            <el-descriptions-item label="用户手机号">
              {{ userStore.userInfo.cellPhone ?? '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="登录用户名">
              {{ userStore.userInfo.username ?? '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="注册时间">{{ createTimeText }}</el-descriptions-item>
          </el-descriptions>
        </el-col>

        <!-- 可编辑资料 -->
        <el-col :xs="24" :md="14" :lg="16">
          <el-form ref="formRef" :model="profile" :rules="profileRules" label-width="110px">
            <el-form-item label="邮箱：" prop="email">
              <el-input v-model="profile.email" placeholder="请输入邮箱" clearable maxlength="50" />
            </el-form-item>
            <el-form-item label="QQ：" prop="qq">
              <el-input v-model="profile.qq" placeholder="请输入QQ号" clearable maxlength="20" />
            </el-form-item>
            <el-form-item label="性别：" prop="gender">
              <el-radio-group v-model="profile.gender">
                <el-radio :value="0">男</el-radio>
                <el-radio :value="1">女</el-radio>
              </el-radio-group>
            </el-form-item>
            <el-form-item label="地区：">
              <div class="fx-al-ct w-full">
                <el-input v-model="profile.province" placeholder="省" maxlength="20" />
                <el-input
                  v-model="profile.city"
                  class="marg-lf-10"
                  placeholder="市"
                  maxlength="20"
                />
                <el-input
                  v-model="profile.district"
                  class="marg-lf-10"
                  placeholder="区"
                  maxlength="20"
                />
              </div>
            </el-form-item>
            <el-form-item label="个人介绍：" prop="intro">
              <el-input
                v-model="profile.intro"
                type="textarea"
                :rows="4"
                maxlength="200"
                show-word-limit
                placeholder="请输入，最多可添加200个字"
              />
            </el-form-item>
            <el-form-item label="密码：">
              <el-button link type="primary" @click="togglePassword">
                {{ showPassword ? '取消修改密码' : '修改密码' }}
              </el-button>
            </el-form-item>
          </el-form>

          <!-- 密码单独一个表单：模型/校验规则与资料表单不同，混在一起容易互相污染 -->
          <el-form
            v-if="showPassword"
            ref="passwordFormRef"
            :model="pwd"
            :rules="passwordRules"
            label-width="110px"
            class="mt-10px"
          >
            <el-form-item label="旧密码：" prop="oldPassword">
              <el-input
                v-model="pwd.oldPassword"
                type="password"
                placeholder="请输入原密码"
                show-password
              />
            </el-form-item>
            <el-form-item label="新密码：" prop="password">
              <el-input
                v-model="pwd.password"
                type="password"
                placeholder="请输入新密码"
                show-password
              />
            </el-form-item>
            <el-form-item label="确认新密码：" prop="checkPassword">
              <el-input
                v-model="pwd.checkPassword"
                type="password"
                placeholder="请再次输入新密码"
                show-password
              />
            </el-form-item>
          </el-form>
        </el-col>
      </el-row>

      <div class="fx-ct mt-20px">
        <el-button @click="handleCancel">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">保存</el-button>
        <el-button :loading="refreshing" @click="loadProfile()">刷新资料</el-button>
      </div>
    </div>

    <div class="page-card mt-20px">
      <div class="fx-sb fx-al-ct marg-bt-20">
        <div>
          <span class="ft-16 ft-wt-600">登录设备</span>
        </div>
        <div class="fx-al-ct">
          <el-button
            :loading="sessionsLoading"
            :disabled="sessionAction !== ''"
            @click="loadSessions(true)"
          >
            刷新
          </el-button>
          <el-button
            class="marg-lf-10"
            :loading="sessionAction === 'others'"
            :disabled="sessions.length <= 1"
            @click="removeOtherSessions"
          >
            退出其他设备
          </el-button>
          <el-button
            type="danger"
            plain
            class="marg-lf-10"
            :loading="sessionAction === 'all'"
            :disabled="sessions.length === 0"
            @click="removeAllSessions"
          >
            退出全部设备
          </el-button>
        </div>
      </div>

      <el-table v-loading="sessionsLoading" :data="sessions" empty-text="暂无在线会话">
        <el-table-column label="设备" min-width="180">
          <template #default="{ row }">
            <div class="fx-al-ct">
              <span :title="row.userAgent">{{ clientLabel(row.userAgent) }}</span>
              <el-tag v-if="row.current" type="success" size="small" class="marg-lf-10">
                当前设备
              </el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="ip" label="IP 地址" min-width="130">
          <template #default="{ row }">{{ row.ip || '-' }}</template>
        </el-table-column>
        <el-table-column label="登录时间" min-width="170">
          <template #default="{ row }">{{ sessionTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="最近活跃" min-width="170">
          <template #default="{ row }">
            {{ sessionTime(row.lastActiveAt) }}
          </template>
        </el-table-column>
        <el-table-column label="会话到期" min-width="170">
          <template #default="{ row }">{{ sessionTime(row.expiresAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button
              link
              type="danger"
              :loading="sessionAction === row.id"
              @click="removeSession(row)"
            >
              {{ row.current ? '退出' : '撤销' }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>
