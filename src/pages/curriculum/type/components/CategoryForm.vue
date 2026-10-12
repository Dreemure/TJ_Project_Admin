<script setup lang="ts">
/**
 * 课程分类新增 / 编辑弹窗。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/type/components/add.vue`：
 * 标题「新增课程分类 / 编辑课程分类」，字段为 分类名称（15 字上限）+ 排序（1-15），
 * 新增时可以只读展示所属一级 / 二级分类，编辑时调 `GET /categorys/{id}` 回填。
 *
 * 注意：编辑走的是 `CategoryUpdateDTO{id,name,index}`，**不能改父级**，
 * 所以编辑态不展示"所属分类"（老项目靠详情接口的 `firstCategoryName` 展示，这里保留展示）。
 */
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { addCategory, getCategoryDetail, updateCategory, type CategoryVO } from '@/api/category'
import { unwrapData, type Id } from '@/api/types'
import { validateTextLength } from '@/utils/format'

const visible = defineModel<boolean>('visible', { required: true })

const props = defineProps<{
  /** add 新增 / edit 编辑 */
  mode: 'add' | 'edit'
  /** 新增时的父分类：null 表示新增一级分类 */
  parent: CategoryVO | null
  /** 编辑时的目标分类 */
  row: CategoryVO | null
}>()

const emit = defineEmits<{ (e: 'success'): void }>()

const ruleFormRef = ref<FormInstance>()
const submitting = ref(false)

interface CategoryForm {
  id?: Id
  name: string
  index: number
}

const form = reactive<CategoryForm>({ id: undefined, name: '', index: 1 })

/** 所属一级 / 二级分类名（只读展示用） */
const parentNames = reactive<{ first: string; second: string }>({ first: '', second: '' })

/** 弹窗标题 */
const title = computed(() => (props.mode === 'add' ? '新增课程分类' : '编辑课程分类'))

/** 分类名称已用字数（按字节宽度算，和老项目一致） */
const nameNumVal = computed(() => validateTextLength(form.name, 15).numVal)

const rules: FormRules<CategoryForm> = {
  name: [
    { required: true, message: '分类名称不能为空！', trigger: 'blur' },
    { min: 2, message: '请输入2-15个字符！', trigger: 'blur' },
  ],
  index: [{ required: true, message: '排序不能为空！', trigger: 'change' }],
}

/** 新增时父分类决定 `parentId`：一级分类传 '0' */
const parentId = computed<Id>(() => (props.mode === 'add' && props.parent ? props.parent.id : '0'))

/** 打开弹窗时初始化表单 */
watch(visible, async (opened) => {
  if (!opened) return

  parentNames.first = ''
  parentNames.second = ''
  form.id = undefined
  form.name = ''
  form.index = 1

  if (props.mode === 'add') {
    // 新增：父分类名直接从树上取，不用再查详情
    if (props.parent?.level === 1) parentNames.first = props.parent.name ?? ''
    if (props.parent?.level === 2) parentNames.second = props.parent.name ?? ''
  } else if (props.row) {
    form.id = props.row.id
    form.name = props.row.name ?? ''
    form.index = props.row.index ?? 1

    // 列表行里没有所属一级 / 二级分类名，编辑回填必须再查一次详情
    try {
      const detail = unwrapData(await getCategoryDetail(props.row.id))
      if (detail) {
        form.name = detail.name ?? form.name
        form.index = detail.index ?? form.index
        parentNames.first = detail.firstCategoryName ?? ''
        parentNames.second = detail.secondCategoryName ?? ''
      }
    } catch {
      // 详情拿不到时保留列表行数据，仍可编辑（拦截器已提示）
    }
  }

  await nextTick()
  ruleFormRef.value?.clearValidate()
})

async function handleSubmit(): Promise<void> {
  const valid = await ruleFormRef.value?.validate().catch(() => false)
  if (!valid) return

  submitting.value = true
  try {
    if (props.mode === 'add') {
      await addCategory({ parentId: parentId.value, name: form.name, index: form.index })
      ElMessage.success('新增成功!')
    } else if (form.id !== undefined) {
      await updateCategory({ id: form.id, name: form.name, index: form.index })
      ElMessage.success('编辑成功!')
    }
    visible.value = false
    emit('success')
  } catch {
    // 保存失败提示由拦截器统一负责，弹窗保持打开让用户改
  } finally {
    submitting.value = false
  }
}

function handleClose(): void {
  visible.value = false
}
</script>

<template>
  <el-dialog v-model="visible" :title="title" width="520px" :before-close="handleClose">
    <el-form ref="ruleFormRef" :model="form" :rules="rules" label-width="120px">
      <el-form-item v-if="parentNames.first" label="所属一级分类：">
        {{ parentNames.first }}
      </el-form-item>
      <el-form-item v-if="parentNames.second" label="所属二级分类：">
        {{ parentNames.second }}
      </el-form-item>

      <el-form-item label="分类名称：" prop="name">
        <div class="w-full">
          <!-- 规则声明是 2-15 个字符，老项目只做了计数器没有截断，这里补上 maxlength -->
          <el-input v-model="form.name" maxlength="15" placeholder="请输入" clearable />
          <span class="ft-12 ft-cl-2">{{ nameNumVal }}/15</span>
        </div>
      </el-form-item>

      <el-form-item label="排序：" prop="index">
        <div>
          <el-input-number v-model="form.index" :min="1" :max="15" />
          <div class="ft-12 ft-cl-2">请输入数字，数字越小排名越靠前</div>
        </div>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">保存</el-button>
    </template>
  </el-dialog>
</template>
