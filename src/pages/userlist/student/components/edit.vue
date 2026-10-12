<script setup lang="ts">
/**
 * 编辑学员信息（迁移自 `student/components/edit.vue`）。
 *
 * 与老项目的差异：
 *   - 老项目父级先 `queryUserById`，再 `add.value.photoImg = res.data.photo` 反向写子组件属性；
 *     这里弹窗自己按 `userId` 拉详情，少一层跨组件赋值（也少一个 `undefined` 崩点）；
 *   - 性别：老项目 el-radio 绑的是**数组下标**（`:label="index"` → 提交 0 男 / 1 女），
 *     而它引用的 `sexData` 字典写的是 1 男 / 2 女 —— 两者冲突。以后端为准：
 *     `UserDTO.gender` 是 `@EnumValid({0,1})`、`user_detail.gender` 列注释 `0-男性，1-女性`，
 *     所以按下标 0/1 提交恰好是对的（错误的是那份字典，已在 `components/constants.ts` 里注明）；
 *   - `type` 用 `USER_TYPE.STUDENT`（后端 `UserType.STUDENT = 2`），老项目写死 `type: 2` 也是对的。
 */
import { computed, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import type { Id } from '@/api/types'
import { getUserById, updateUser, USER_TYPE, type UserDTO } from '@/api/user'

import { GENDER_OPTIONS } from '../../components/constants'
import { createPhoneValidator, createTextValidator } from '../../components/validate'

const visible = defineModel<boolean>({ required: true })

const props = defineProps<{
  /** 要编辑的学员 id；详情在弹窗打开时按该 id 拉取 */
  userId: Id | null
}>()

const emit = defineEmits<{ (e: 'success'): void }>()

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)

/** 更新接口不会改用户类型，`type` 只是请求体的必填位，这里固定在学员 */
const form = ref<UserDTO>({ type: USER_TYPE.STUDENT, gender: 0 })

/** 昵称字数：老项目 `validateLength` 是"所有字符都算 1 个"，所以直接用 `length`（不是 `validateTextLength` 的字节口径） */
const nameLength = computed<number>(() => form.value.name?.length ?? 0)

const rules: FormRules<UserDTO> = {
  name: [
    {
      required: true,
      validator: createTextValidator({ empty: '学员名称为空，请输入学员名称' }),
      trigger: 'blur',
    },
    { min: 2, message: '请至少输入2个字符', trigger: 'blur' },
  ],
  cellPhone: [
    {
      required: true,
      validator: createPhoneValidator({
        empty: '学员手机号为空，请输入学员手机号',
        invalid: '学员手机号格式错误，请重新输入',
      }),
      trigger: 'blur',
    },
  ],
  gender: [{ required: true, message: '请选择性别', trigger: 'change' }],
}

/** 拉详情回填；失败时留空表单（拦截器已提示，不让页面白屏） */
async function loadDetail(): Promise<void> {
  const id = props.userId
  if (id == null) return
  loading.value = true
  try {
    const res = await getUserById(id)
    const detail = res?.data
    form.value = {
      id,
      type: USER_TYPE.STUDENT,
      name: detail?.name ?? '',
      cellPhone: detail?.cellPhone ?? '',
      gender: detail?.gender ?? 0,
    }
  } catch {
    form.value = { id, type: USER_TYPE.STUDENT, gender: 0 }
  } finally {
    loading.value = false
  }
}

watch(
  () => [visible.value, props.userId] as const,
  ([open]) => {
    if (open) void loadDetail()
  },
  { immediate: true },
)

async function handleSubmit(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  const id = props.userId
  if (!valid || submitting.value || id == null) return

  submitting.value = true
  try {
    // id 走路径（后端以路径为准），body 里的 id 与路径一致即可
    await updateUser(id, { ...form.value, type: USER_TYPE.STUDENT })
    ElMessage.success('编辑成功!')
    visible.value = false
    emit('success')
  } catch {
    // 失败提示由拦截器统一负责，弹窗保持打开让用户改完再提交
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog v-model="visible" title="编辑学员信息" width="520px">
    <el-form ref="formRef" v-loading="loading" :model="form" :rules="rules" label-width="105px">
      <el-form-item label="学员昵称：" prop="name">
        <div class="w-full">
          <el-input v-model="form.name" placeholder="请输入" maxlength="20" clearable />
          <span class="ft-12 ft-cl-des">{{ nameLength }}/20</span>
        </div>
      </el-form-item>

      <el-form-item label="学员手机号：" prop="cellPhone">
        <el-input v-model="form.cellPhone" placeholder="请输入" maxlength="11" clearable />
      </el-form-item>

      <el-form-item label="性别：" prop="gender">
        <el-radio-group v-model="form.gender">
          <el-radio v-for="item in GENDER_OPTIONS" :key="item.value" :value="item.value">
            {{ item.label }}
          </el-radio>
        </el-radio-group>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">保存</el-button>
    </template>
  </el-dialog>
</template>
