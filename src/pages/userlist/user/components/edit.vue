<script setup lang="ts">
/**
 * 新增 / 编辑后台用户（迁移自 `user/components/add.vue`）。
 *
 * 与老项目的差异：
 *   - 老项目保存 `type: 1`（`UserType.STAFF = 1`），这个是对的，这里用 `USER_TYPE.STAFF` 表达；
 *     注意**不是** 3（3 是老师），后端 `saveUser` 对非老师类型强制要求 `roleId`，类型填错会直接 400；
 *   - 老项目模板上挂了未定义的 `@change="roleChange"`（运行时报错），这里不需要这个处理，不照抄；
 *   - 角色下拉：`GET /auth/v2/roles` 需要 `role:view` 权限，而后端目前只发 `ROLE_*`
 *     （见 `docs/api-controllers.md` §6.1），**大概率 403**。接口不可用时退化成手工填角色 id，
 *     否则"新增后台用户"这条路在后端缺权限时彻底走不通（接口层已经在 `getStaffRoles` 上写明）；
 *   - 手机号查重：新后端 `checkCellphone` 返回 `true = 可用`，且编辑时手机号没改就不查重。
 */
import { computed, nextTick, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import type { Id } from '@/api/types'
import {
  getStaffRoles,
  getUserById,
  saveUser,
  updateUser,
  USER_TYPE,
  type RoleOptionVO,
  type UserDTO,
} from '@/api/user'

import {
  createPhoneTakenValidator,
  createPhoneValidator,
  createTextValidator,
} from '../../components/validate'

const visible = defineModel<boolean>({ required: true })

const props = defineProps<{
  /** 后台用户 id；为 null 表示新增 */
  userId: Id | null
}>()

const emit = defineEmits<{ (e: 'success'): void }>()

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)

/** 详情里的原手机号：与它相同就不查重 */
const originalPhone = ref('')

/** 角色下拉：接口 403 时退化成手工填 roleId */
const roleOptions = ref<RoleOptionVO[]>([])
const roleLoading = ref(false)
const roleFallback = ref(false)
const rolesLoaded = ref(false)

const title = computed<string>(() =>
  props.userId == null ? '新增后台用户账号信息' : '编辑后台用户账号信息',
)
const isAdd = computed<boolean>(() => props.userId == null)

/** 更新接口不改类型，`type` 只是必填位，这里固定在员工（后台用户） */
const form = ref<UserDTO>({ type: USER_TYPE.STAFF })

const nameLength = computed<number>(() => form.value.name?.length ?? 0)

const rules: FormRules<UserDTO> = {
  name: [
    {
      required: true,
      validator: createTextValidator({ empty: '后台用户名称为空，请输入后台用户名称' }),
      trigger: 'blur',
    },
    { min: 2, message: '请至少输入2个字符', trigger: 'blur' },
  ],
  cellPhone: [
    {
      required: true,
      validator: createPhoneValidator({
        empty: '后台用户手机号为空，请输入后台用户手机号',
        invalid: '后台用户手机号格式错误，请重新输入',
      }),
      trigger: 'blur',
    },
    {
      validator: createPhoneTakenValidator(
        '后台用户手机号已存在，请重新输入',
        (phone) => phone === originalPhone.value,
      ),
      trigger: 'blur',
    },
  ],
  roleId: [{ required: true, message: '选择角色为空，请选择角色', trigger: 'change' }],
}

/** 角色列表只拉一次（三个弹窗打开都复用） */
async function loadRoles(): Promise<void> {
  if (rolesLoaded.value || roleLoading.value) return
  roleLoading.value = true
  try {
    const res = await getStaffRoles()
    roleOptions.value = res?.data ?? []
  } catch {
    roleOptions.value = []
  } finally {
    // 后端没起 / 没权限时列表是空的，此时允许手工填 id，别把新增入口堵死
    roleFallback.value = roleOptions.value.length === 0
    rolesLoaded.value = true
    roleLoading.value = false
  }
}

/** 打开弹窗时初始化：新增给空表单，编辑按 id 拉详情回填 */
async function initForm(): Promise<void> {
  originalPhone.value = ''
  void loadRoles()

  const id = props.userId
  if (id == null) {
    form.value = { type: USER_TYPE.STAFF }
  } else {
    loading.value = true
    try {
      const res = await getUserById(id)
      const detail = res?.data
      originalPhone.value = detail?.cellPhone ?? ''
      form.value = {
        id,
        type: USER_TYPE.STAFF,
        name: detail?.name ?? '',
        cellPhone: detail?.cellPhone ?? '',
        roleId: detail?.roleId,
      }
    } catch {
      form.value = { id, type: USER_TYPE.STAFF }
    } finally {
      loading.value = false
    }
  }

  await nextTick()
  formRef.value?.clearValidate()
}

watch(
  () => [visible.value, props.userId] as const,
  ([open]) => {
    if (open) void initForm()
  },
  { immediate: true },
)

async function handleSubmit(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid || submitting.value) return

  submitting.value = true
  try {
    if (isAdd.value) {
      await saveUser({ ...form.value, id: undefined, type: USER_TYPE.STAFF })
      ElMessage.success('新增成功!')
    } else {
      const id = props.userId
      if (id == null) return
      await updateUser(id, { ...form.value, type: USER_TYPE.STAFF })
      ElMessage.success('编辑成功!')
    }
    visible.value = false
    emit('success')
  } catch {
    // 失败提示由拦截器统一负责，弹窗保持打开
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog v-model="visible" :title="title" width="560px">
    <el-form ref="formRef" v-loading="loading" :model="form" :rules="rules" label-width="150px">
      <el-form-item label="后台用户名称：" prop="name">
        <div class="w-full">
          <el-input v-model="form.name" placeholder="请输入" maxlength="20" clearable />
          <span class="ft-12 ft-cl-des">{{ nameLength }}/20</span>
        </div>
      </el-form-item>

      <el-form-item label="后台用户手机号：" prop="cellPhone">
        <el-input v-model="form.cellPhone" placeholder="请输入" maxlength="11" clearable />
      </el-form-item>

      <el-form-item label="选择角色：" prop="roleId">
        <div class="w-full">
          <el-select
            v-if="!roleFallback"
            v-model="form.roleId"
            class="w-full"
            clearable
            :loading="roleLoading"
            placeholder="请选择"
          >
            <el-option
              v-for="item in roleOptions"
              :key="String(item.id)"
              :label="item.name ?? String(item.id)"
              :value="item.id"
            />
          </el-select>
          <!-- 角色列表接口不可用（403 / 后端未启动）时的兜底：后端只要求 roleId 非空 -->
          <el-input
            v-else
            v-model="form.roleId"
            placeholder="角色列表接口不可用，请手工填写角色 id"
            clearable
          />
          <div v-if="roleFallback" class="ft-12 ft-cl-des marg-tp-5">
            角色列表接口（`/auth/v2/roles`）当前不可用（需要 role:view 权限）。
          </div>
        </div>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">保存</el-button>
    </template>
  </el-dialog>
</template>
