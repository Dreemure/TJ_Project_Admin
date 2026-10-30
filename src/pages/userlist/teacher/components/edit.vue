<script setup lang="ts">
/**
 * 新增 / 编辑教师（迁移自 `teacher/components/add.vue`）。
 *
 * 与老项目的差异：
 *   - 老项目保存分支调的是 `addTeacher` / `editTeacher`，这两个函数全项目都不存在（每次必 `ReferenceError`）；
 *     这里按接口清单接回 `saveUser`（新增）/ `updateUser`（编辑），`type` 固定 `USER_TYPE.TEACHER`（= 3）；
 *   - 老项目提交体里写死 `roleId: 3`，其实后端 `UserServiceImpl.saveUser` 对老师已经写死
 *     `TEACHER_ROLE_ID`，前端不用传（传了也只是被覆盖）；
 *   - 形象照：老项目接的是一个 VOD 上传组件；本项目上传接口 `/media/v2/files` 归媒资模块，
 *     本模块只负责用户资料，所以这里退化成"填图片地址 + 预览"，不臆造上传接口；
 *   - 手机号查重：老项目 `res.data.exists === true` 表示已存在，新后端 `checkCellphone` 的
 *     `true` 表示**可用**；另外编辑时手机号没改就不查重（否则必然命中"自己"）。
 */
import { computed, nextTick, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import type { Id } from '@/api/types'
import { getUserById, saveUser, updateUser, USER_TYPE, type UserDTO } from '@/api/user'

import UserAvatar from '../../components/UserAvatar.vue'
import {
  createPhoneTakenValidator,
  createPhoneValidator,
  createTextValidator,
  JOB_INVALID_PATTERN,
  NAME_INVALID_PATTERN,
} from '../../components/validate'

const visible = defineModel<boolean>({ required: true })

const props = defineProps<{
  /** 教师 id；为 null 表示新增（老项目也用 id 是否存在来区分新增/编辑） */
  userId: Id | null
}>()

const emit = defineEmits<{ (e: 'success'): void }>()

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)

/** 详情里的原手机号：与它相同就不查重 */
const originalPhone = ref('')

/** 弹窗标题：与老项目一致（新增教师账号 / 编辑教师信息） */
const title = computed<string>(() => (props.userId == null ? '新增教师账号' : '编辑教师信息'))
const isAdd = computed<boolean>(() => props.userId == null)

/** 更新接口不改类型，`type` 只是必填位，这里固定在老师 */
const form = ref<UserDTO>({ type: USER_TYPE.TEACHER })

/** 字数计数：老项目按"每个字符算 1 个"（`validateLength`），所以直接用 `length` */
const nameLength = computed<number>(() => form.value.name?.length ?? 0)
const jobLength = computed<number>(() => form.value.job?.length ?? 0)
const introLength = computed<number>(() => form.value.intro?.length ?? 0)

const rules: FormRules<UserDTO> = {
  name: [
    {
      required: true,
      validator: createTextValidator({
        empty: '教师名称为空，请输入教师名称',
        invalid: '教师名称格式错误，请输入中、英文',
        invalidPattern: NAME_INVALID_PATTERN,
      }),
      trigger: 'blur',
    },
    { min: 2, message: '请至少输入2个字符', trigger: 'blur' },
  ],
  photo: [{ required: true, message: '形象照为空，请上传形象照', trigger: 'blur' }],
  cellPhone: [
    {
      required: true,
      validator: createPhoneValidator({
        empty: '教师手机号为空，请输入教师手机号',
        invalid: '教师手机号格式错误，请重新输入',
      }),
      trigger: 'blur',
    },
    {
      validator: createPhoneTakenValidator(
        '教师手机号已存在，请重新输入',
        (phone) => phone === originalPhone.value,
      ),
      trigger: 'blur',
    },
  ],
  job: [
    {
      required: true,
      validator: createTextValidator({
        empty: '岗位为空，请输入岗位名称',
        invalid: '岗位名称格式错误，请输入中英文、数字',
        invalidPattern: JOB_INVALID_PATTERN,
      }),
      trigger: 'blur',
    },
    { min: 2, message: '请至少输入2个字符', trigger: 'blur' },
  ],
  intro: [
    { required: true, message: '教师介绍为空，请输入教师介绍', trigger: 'blur' },
    { min: 10, message: '请至少输入10个字', trigger: 'blur' },
  ],
}

/** 打开弹窗时初始化：新增给空表单，编辑按 id 拉详情回填 */
async function initForm(): Promise<void> {
  originalPhone.value = ''
  const id = props.userId

  if (id == null) {
    form.value = { type: USER_TYPE.TEACHER }
  } else {
    loading.value = true
    try {
      const res = await getUserById(id)
      const detail = res?.data
      originalPhone.value = detail?.cellPhone ?? ''
      form.value = {
        id,
        type: USER_TYPE.TEACHER,
        name: detail?.name ?? '',
        cellPhone: detail?.cellPhone ?? '',
        job: detail?.job ?? '',
        intro: detail?.intro ?? '',
        photo: detail?.photo ?? '',
      }
    } catch {
      // 详情拉取失败：留空表单让用户自己填（拦截器已提示）
      form.value = { id, type: USER_TYPE.TEACHER }
    } finally {
      loading.value = false
    }
  }

  // 上一次打开残留的校验红字要清掉，否则新增时会显示上一轮的错误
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
      // 新增不传 id（后端会强制置空），成功后刷新列表
      await saveUser({ ...form.value, id: undefined, type: USER_TYPE.TEACHER })
      ElMessage.success('新增成功!')
    } else {
      const id = props.userId
      if (id == null) return
      await updateUser(id, { ...form.value, type: USER_TYPE.TEACHER })
      ElMessage.success('教师账号信息修改成功!')
    }
    visible.value = false
    emit('success')
  } catch {
    // 失败提示由拦截器统一负责（含手机号重复等后端校验），弹窗保持打开
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog v-model="visible" :title="title" width="560px">
    <el-form ref="formRef" v-loading="loading" :model="form" :rules="rules" label-width="110px">
      <el-form-item label="教师名称：" prop="name">
        <div class="w-full">
          <el-input v-model="form.name" placeholder="请输入" maxlength="20" clearable />
          <span class="ft-12 ft-cl-des">{{ nameLength }}/20</span>
        </div>
      </el-form-item>

      <el-form-item label="教师形象照：" prop="photo">
        <div class="w-full">
          <el-input v-model="form.photo" placeholder="请输入图片地址" clearable />
          <div class="ft-12 ft-cl-des marg-tp-5">
            老项目这里接的是上传组件；上传接口（`/media/v2/files`）属于媒资模块，本模块先支持直接填图片地址。
          </div>
          <div v-if="form.photo" class="marg-tp-10">
            <UserAvatar :src="form.photo" :name="form.name" :size="64" />
          </div>
        </div>
      </el-form-item>

      <el-form-item label="教师手机号：" prop="cellPhone">
        <el-input v-model="form.cellPhone" placeholder="请输入" maxlength="11" clearable />
      </el-form-item>

      <el-form-item label="岗位：" prop="job">
        <div class="w-full">
          <el-input v-model="form.job" placeholder="请输入" maxlength="20" clearable />
          <span class="ft-12 ft-cl-des">{{ jobLength }}/20</span>
        </div>
      </el-form-item>

      <el-form-item label="教师介绍：" prop="intro">
        <div class="w-full">
          <el-input
            v-model="form.intro"
            type="textarea"
            :rows="4"
            resize="none"
            maxlength="200"
            placeholder="请输入"
          />
          <span class="ft-12 ft-cl-des">{{ introLength }}/200</span>
        </div>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">保存</el-button>
    </template>
  </el-dialog>
</template>
