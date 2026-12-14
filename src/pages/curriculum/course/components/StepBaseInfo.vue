<script setup lang="ts">
/**
 * 向导第 1 步：基本信息。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/base/index.vue`：
 * 课程分类（级联）/ 课程名称（查重）/ 课程封面（上传）/ 售卖模式 / 课程价格 / 下架时间 /
 * 学习有效期 / 课程介绍 / 适用人群 / 课程详情，保存走 `POST /course/v2/courses/baseInfo/save`。
 *
 * 与老项目的差异（逐条写清原因）：
 *   1. 教师介绍改为读取课程真实教师数据；新课程尚未生成课程 id 时显示引导，
 *      已有课程则直接展示第 5 步已保存的教师信息，不再显示演示人物；
 *   2. 表单不再把"售卖模式"塞进 `free` 布尔再反复取反 —— 用 `freeMode`（0 免费 / 1 付费）
 *      单一字段承载，只在提交/回填时和 `free` 做一次映射，避免老项目 `free ? 0 : 1` 那种来回翻转；
 *   3. 价格输入框是"元"，用 `toFixed(2)` 补零；`decimalsReplenish` 是"分转元"的工具，
 *      老项目在这里拿它处理元值（会再除 100），属于误用，不复刻；
 *   4. 课程详情字数上限统一成 500（老项目计数器按 200 算、截断按 500 算，自相矛盾）。
 */
import { computed, reactive, ref, watch } from 'vue'
import {
  ElMessage,
  type FormInstance,
  type FormRules,
  type UploadRequestOptions,
} from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import RichTextEditor from '@/components/RichTextEditor.vue'
import { getSimpleCategoryTree } from '@/api/category'
import {
  checkCourseName,
  getCourseBaseInfo,
  getCourseTeachers,
  saveCourseBaseInfo,
  type CourseBaseInfoSaveDTO,
  type CourseTeacherVO,
} from '@/api/course'
import { MEDIA_API_PREFIX } from '@/api/prefix'
import { unwrapData, type ApiResponse, type Id } from '@/api/types'
import request from '@/utils/request'
import { endOfDayDefault, isBeforeDaysAgo } from '@/utils/datetime'
import { removeHTMLTag, validateTextLength } from '@/utils/format'

import type { WizardSaveMode } from '../types'
import { toCascaderOptions, type CategoryCascaderOption } from '../types'

const props = defineProps<{
  /** 课程 id：undefined = 新建 */
  courseId?: Id
}>()

const emit = defineEmits<{
  (e: 'saved', id: Id): void
  (e: 'next'): void
  (e: 'back'): void
  /** 详情里带着的已完成步数，用于解锁步骤条 */
  (e: 'step-loaded', step: number): void
}>()

/** 已保存课程的真实教师信息；新建课程还没有 id，因此不发请求。 */
async function fetchCourseTeachers(): Promise<ApiResponse<CourseTeacherVO[]> | undefined> {
  if (props.courseId === undefined) return undefined
  return getCourseTeachers(props.courseId, false)
}

const { data: courseTeachers, loading: courseTeachersLoading } = useRequest(fetchCourseTeachers, {
  formatResult: unwrapData<CourseTeacherVO[]>,
})

const visibleCourseTeachers = computed<CourseTeacherVO[]>(() =>
  (courseTeachers.value ?? []).filter((teacher) => teacher.isShow !== false),
)

/** `9999` 是后端约定的"永久有效"（老项目同样用这个魔数） */
const PERMANENT_VALID_DURATION = 9999

const formRef = ref<FormInstance>()
/** 分类级联选择器的选项（`value/label/children` 结构，见 types.ts 里的说明） */
const categoryOptions = ref<CategoryCascaderOption[]>([])

interface BaseInfoForm {
  id?: Id
  thirdCateId: Id[]
  name: string
  coverUrl: string
  /** 售卖模式：0 免费 / 1 付费 */
  freeMode: number
  /** 价格，单位**元**（提交时 ×100 转分） */
  price: string
  purchaseEndTime: string
  /** 学习有效期：`1` 限时 / `2` 永久 */
  validType: string
  validDuration?: number
  introduce: string
  usePeople: string
  detail: string
  /** 后端返回的"是否允许修改"：已上架 / 已完结的课程为 false */
  canUpdate: boolean
  /** 不可修改时用它显示分类中文路径 */
  cateNames: string
}

const form = reactive<BaseInfoForm>({
  id: undefined,
  thirdCateId: [],
  name: '',
  coverUrl: '',
  freeMode: 0,
  price: '',
  purchaseEndTime: '',
  validType: '1',
  validDuration: undefined,
  introduce: '',
  usePeople: '',
  detail: '',
  canUpdate: true,
  cateNames: '',
})

const nameCount = computed(() => validateTextLength(form.name, 30).numVal)
const introduceCount = computed(() => validateTextLength(form.introduce, 200).numVal)
const usePeopleCount = computed(() => validateTextLength(form.usePeople, 200).numVal)
const detailCount = computed(() => validateTextLength(removeHTMLTag(form.detail), 500).numVal)

/** 限时才需要填月数 */
const isTimeLimit = computed(() => form.validType === '1')

/** 下架时间默认 23:59:59（老项目同样给这个默认时刻，实现在 `@/utils/datetime` 里） */
const defaultEndTime = endOfDayDefault()

/**
 * 下架时间只能选"一天以内"。
 *
 * 口径与老项目一致（`getTime() < Date.now() - 86400000`），只是换成 dayjs 实现 ——
 * 老写法要自己算 86400000，且 `new Date` 对带空格的字符串在不同内核上解析不一致。
 * ⚠️ 注意这个口径**不是**"早于今天"（详见 `isBeforeDaysAgo` 的注释），保持原样以免改行为。
 */
function disabledEndDate(date: Date): boolean {
  return isBeforeDaysAgo(date, 1)
}

/** 课程名查重：`GET /course/v2/courses/checkName`（编辑时带自身 id，避免和自己重名） */
async function validateCourseName(
  _rule: unknown,
  value: unknown,
  callback: (error?: string | Error) => void,
): Promise<void> {
  const name = typeof value === 'string' ? value.trim() : ''
  if (!name) {
    callback(new Error('课程名称为空，请填写课程名称'))
    return
  }

  try {
    const existed = unwrapData(await checkCourseName({ name, id: form.id }))?.existed
    if (existed) callback(new Error('课程名称重复，请重新输入'))
    else callback()
  } catch {
    // 查重接口失败时放行：后端保存时还会再校验一次，不能因为校验服务不可用就彻底卡死保存
    callback()
  }
}

function validateCover(_rule: unknown, _value: unknown, callback: (error?: Error) => void): void {
  if (form.coverUrl) callback()
  else callback(new Error('课程封面为空，请上传课程封面'))
}

function validatePrice(_rule: unknown, value: unknown, callback: (error?: Error) => void): void {
  const raw = typeof value === 'string' ? value : String(value ?? '')
  if (!raw) {
    callback(new Error('课程价格为空，请输入课程价格'))
    return
  }
  const price = Number(raw)
  if (!Number.isFinite(price)) {
    callback(new Error('课程价格格式错误，请重新输入'))
    return
  }
  if (price <= 0 || price > 100000) {
    callback(new Error('课程价格需在0.01～100000.00元，请重新输入'))
    return
  }
  if (!/^\d+\.?\d{0,2}$/.test(raw)) {
    callback(new Error('课程价格格式错误，请重新输入'))
    return
  }
  callback()
}

function validateValidDuration(
  _rule: unknown,
  value: unknown,
  callback: (error?: Error) => void,
): void {
  // 永久有效时这个输入框根本不渲染，也不需要校验
  if (!isTimeLimit.value) {
    callback()
    return
  }
  const raw = String(value ?? '')
  if (!raw) {
    callback(new Error('学习有效期为空，请设置学习有效期'))
    return
  }
  const months = Number(raw)
  if (!/^[1-9]\d*$/.test(raw) || months <= 0 || months > 99) {
    callback(new Error('请输入1～99的正整数'))
    return
  }
  callback()
}

const rules: FormRules<BaseInfoForm> = {
  thirdCateId: [{ required: true, message: '课程分类为空，请选择课程分类', trigger: 'change' }],
  name: [
    {
      required: true,
      // 查重是异步的，而 validator 必须同步返回，所以用 void 包一层（直接写 async 函数类型不通过）
      validator: (
        rule: unknown,
        value: unknown,
        callback: (error?: string | Error) => void,
      ): void => {
        void validateCourseName(rule, value, callback)
      },
      trigger: 'blur',
    },
  ],
  coverUrl: [{ required: true, validator: validateCover, trigger: 'change' }],
  freeMode: [{ required: true, message: '售卖模式为空，请选择售卖模式', trigger: 'change' }],
  price: [{ required: true, validator: validatePrice, trigger: 'blur' }],
  purchaseEndTime: [{ required: true, message: '下架时间为空，请设置下架时间', trigger: 'change' }],
  validType: [{ required: true, message: '学习有效期为空，请设置学习有效期', trigger: 'change' }],
  validDuration: [{ required: true, validator: validateValidDuration, trigger: 'blur' }],
  introduce: [{ required: true, message: '课程介绍为空，请输入课程介绍', trigger: 'blur' }],
  usePeople: [{ required: true, message: '适用人群为空，请输入适用人群', trigger: 'blur' }],
  detail: [{ required: true, message: '课程详情为空，请输入课程详情', trigger: 'blur' }],
}

/** 分类树：`admin=1` 才带已禁用分类（老项目同样传 `admin: true`） */
async function loadCategories(): Promise<void> {
  try {
    categoryOptions.value = toCascaderOptions(unwrapData(await getSimpleCategoryTree(true)) ?? [])
  } catch {
    // 分类拿不到时级联是空的，页面仍然可用（拦截器已提示）
  }
}

/** 老项目在 `watchEffect` 里只判断 `id !== 'null'`；这里由父组件把 id 解析好后再传下来 */
let detailLoaded = false
const draftVersion = ref<number>()
async function loadDetail(id: Id): Promise<void> {
  try {
    const detail = unwrapData(await getCourseBaseInfo(id, false))
    if (!detail) return

    draftVersion.value = detail.version
    form.id = detail.id
    form.name = detail.name ?? ''
    form.coverUrl = detail.coverUrl ?? ''
    form.introduce = detail.introduce ?? ''
    form.usePeople = detail.usePeople ?? ''
    form.detail = detail.detail ?? ''
    form.purchaseEndTime = detail.purchaseEndTime ?? ''
    form.canUpdate = detail.canUpdate !== false
    form.cateNames = detail.cateNames ?? ''
    // 售卖模式与有效期的口径转换只在这里做一次
    form.freeMode = detail.free ? 0 : 1
    form.validType = (detail.validDuration ?? 0) > PERMANENT_VALID_DURATION ? '2' : '1'
    form.validDuration = form.validType === '1' ? detail.validDuration : undefined
    // 详情给的是分，表单里是元
    form.price = detail.price ? (detail.price / 100).toFixed(2) : ''
    form.thirdCateId = [detail.firstCateId, detail.secondCateId, detail.thirdCateId].filter(
      (item): item is Id => item !== undefined && item !== null,
    )

    emit('step-loaded', detail.step ?? 0)
  } catch {
    // 详情拉不到时保留空表单（新建形态），不阻塞用户重新填写
  }
}

watch(
  () => props.courseId,
  async (id) => {
    // 只在首次拿到 id 时回填：保存成功后父组件会写回同一个 id，不能把用户正在改的表单冲掉
    if (detailLoaded || id === undefined) return
    detailLoaded = true
    await loadDetail(id)
  },
  { immediate: true },
)

void loadCategories()

/** 级联回传宽类型，收敛成 `Id[]` */
function handleCategoryChange(value: unknown): void {
  form.thirdCateId = Array.isArray(value)
    ? value.filter((item): item is Id => typeof item === 'string' || typeof item === 'number')
    : []
}

function handleFreeChange(value: unknown): void {
  if (typeof value !== 'number') return
  form.freeMode = value
  // 切换售卖模式时清掉价格，避免"免费课程带着上次填的价格"提交上去
  form.price = ''
}

function handleValidTypeChange(value: unknown): void {
  form.validType = typeof value === 'string' ? value : '1'
  form.validDuration = undefined
}

function handleEndTimeChange(value: unknown): void {
  form.purchaseEndTime = typeof value === 'string' ? value : ''
}

/** 名称 / 介绍 / 人群 / 详情：按字节宽度截断并刷新计数器 */
function handleTextInput(
  field: 'name' | 'introduce' | 'usePeople' | 'detail',
  value: string,
): void {
  const limit = field === 'name' ? 30 : field === 'detail' ? 500 : 200
  form[field] = validateTextLength(value, limit).val
}

/** 价格失焦补两位小数（元） */
function handlePriceBlur(): void {
  const price = Number(form.price)
  if (Number.isFinite(price) && price > 0) form.price = price.toFixed(2)
}

/** 本月数输入只留正整数（老项目这里会把 0 开头的值改成 1，更粗暴） */
function handleValidDurationInput(value: string): void {
  form.validDuration = value === '' ? undefined : Number(value.replace(/\D/g, ''))
}

/**
 * 课程封面上传。
 *
 * 走 tj-media 的 `POST /media/v2/files`（multipart 字段名 `file`）→ `FileDTO{id,filename,path}`，
 * 封面地址取 `path`。**不新建 `src/api/media.ts`**：媒资模块由另一个任务负责，
 * 这里只借用它的通用文件接口，不替它定义 api 文件。
 */
async function handleUpload(options: UploadRequestOptions): Promise<void> {
  const file = options.file
  if (!['image/jpeg', 'image/jpg', 'image/png'].includes(file.type)) {
    ElMessage.error('仅能是上传PNG、JPG、JPEG类型图片!')
    return
  }
  if (file.size / 1024 / 1024 >= 2) {
    ElMessage.error('图片大小不超过 2MB!')
    return
  }

  const body = new FormData()
  body.append('file', file)

  try {
    // 不手动设 Content-Type：浏览器需要自己带上 multipart 边界
    const res: ApiResponse<{ id: Id; filename?: string; path?: string }> = await request.post(
      `${MEDIA_API_PREFIX}/v2/files`,
      body,
    )
    const uploaded = unwrapData(res)
    if (!uploaded?.path) {
      ElMessage.error('上传失败：服务端未返回文件地址')
      return
    }
    form.coverUrl = uploaded.path
    options.onSuccess?.(uploaded)
    ElMessage.success('上传成功')
  } catch {
    // 失败提示由拦截器负责
  }
}

/** 保存并推进：`next` → 父组件切下一步；`getback` → 父组件回列表 */
async function submit(mode: WizardSaveMode): Promise<void> {
  if (props.courseId !== undefined && draftVersion.value == null) {
    ElMessage.warning('课程草稿尚未加载，请刷新后重试')
    return
  }
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  const lastCateId = form.thirdCateId[form.thirdCateId.length - 1]
  const payload: CourseBaseInfoSaveDTO = {
    id: form.id,
    version: draftVersion.value,
    name: form.name,
    // 后端只认三级分类 id；只选到一级 / 二级时传最末一级
    thirdCateId: lastCateId,
    coverUrl: form.coverUrl,
    introduce: form.introduce,
    usePeople: form.usePeople,
    detail: form.detail,
    free: form.freeMode === 0,
    // 免费课程价格强制 0 分；付费价格按元转分（四舍五入，避免 12.34 * 100 = 1233.9999…）
    price: form.freeMode === 0 ? 0 : Math.round(Number(form.price) * 100),
    purchaseEndTime: form.purchaseEndTime,
    validDuration: isTimeLimit.value ? Number(form.validDuration ?? 0) : PERMANENT_VALID_DURATION,
  }

  try {
    const saved = unwrapData(await saveCourseBaseInfo(payload))
    ElMessage.success('恭喜你，操作成功！')
    // 新建课程时 id 由后端生成，后续几步都靠它；父组件会把它写进 URL
    if (saved?.id !== undefined) {
      detailLoaded = true
      form.id = saved.id
      draftVersion.value = saved.version
      emit('saved', saved.id)
    }
    if (mode === 'getback') emit('back')
    else emit('next')
  } catch {
    // 保存失败提示由拦截器统一处理
  }
}

defineExpose({ submit })
</script>

<template>
  <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
    <el-form-item label="课程分类：" prop="thirdCateId">
      <el-cascader
        v-if="form.canUpdate"
        :model-value="form.thirdCateId"
        :options="categoryOptions"
        placeholder="请选择"
        clearable
        filterable
        @update:model-value="handleCategoryChange"
      />
      <!-- 已上架 / 已完结的课程不允许改分类，用中文路径只读展示（对齐老项目） -->
      <el-input v-else :model-value="form.cateNames" disabled />
    </el-form-item>

    <el-form-item label="课程名称：" prop="name">
      <div>
        <el-input
          v-model="form.name"
          placeholder="请输入"
          clearable
          :disabled="!form.canUpdate"
          @input="handleTextInput('name', $event)"
        />
        <span class="ft-12 ft-cl-2">{{ nameCount }}/30</span>
      </div>
    </el-form-item>

    <el-form-item label="课程封面：" prop="coverUrl">
      <div>
        <div v-if="form.coverUrl" class="marg-bt-10">
          <img :src="form.coverUrl" alt="课程封面" class="cover-preview" />
        </div>
        <el-upload
          action="#"
          :show-file-list="false"
          accept="image/png,image/jpeg"
          :http-request="handleUpload"
          :disabled="!form.canUpdate"
        >
          <el-button :disabled="!form.canUpdate">
            {{ form.coverUrl ? '重新上传' : '上传封面' }}
          </el-button>
        </el-upload>
        <div class="ft-12 ft-cl-2">图片大小不超过2M，建议尺寸472*264，仅支持PNG JPG JPEG</div>
        <el-button
          v-if="form.coverUrl && form.canUpdate"
          link
          type="danger"
          @click="form.coverUrl = ''"
        >
          删除封面
        </el-button>
      </div>
    </el-form-item>

    <el-form-item label="售卖模式：" prop="freeMode">
      <el-radio-group :model-value="form.freeMode" @update:model-value="handleFreeChange">
        <el-radio :value="0" :disabled="!form.canUpdate">免费</el-radio>
        <el-radio :value="1" :disabled="!form.canUpdate">付费</el-radio>
      </el-radio-group>
    </el-form-item>

    <el-form-item v-if="form.freeMode === 1" label="课程价格：" prop="price">
      <div class="fx-al-ct">
        <el-input
          v-model="form.price"
          type="number"
          placeholder="请输入"
          clearable
          :disabled="!form.canUpdate"
          @blur="handlePriceBlur"
        />
        <span class="marg-lf-10">元</span>
      </div>
    </el-form-item>

    <el-form-item label="下架时间：" prop="purchaseEndTime">
      <el-date-picker
        :model-value="form.purchaseEndTime"
        type="datetime"
        value-format="YYYY-MM-DD HH:mm:ss"
        placeholder="请选择下架时间"
        :disabled-date="disabledEndDate"
        :default-time="defaultEndTime"
        :disabled="!form.canUpdate"
        @update:model-value="handleEndTimeChange"
      />
    </el-form-item>

    <el-form-item label="学习有效期：" prop="validType">
      <el-radio-group :model-value="form.validType" @update:model-value="handleValidTypeChange">
        <el-radio value="1" :disabled="!form.canUpdate">限时</el-radio>
        <el-radio value="2" :disabled="!form.canUpdate">永久</el-radio>
      </el-radio-group>
    </el-form-item>

    <el-form-item v-if="isTimeLimit" label="" prop="validDuration">
      <div class="fx-al-ct">
        <el-input
          :model-value="form.validDuration"
          type="number"
          placeholder="请输入"
          :disabled="!form.canUpdate"
          @update:model-value="handleValidDurationInput"
        />
        <span class="marg-lf-10">月</span>
      </div>
    </el-form-item>

    <el-form-item label="课程介绍：" prop="introduce">
      <div>
        <el-input
          v-model="form.introduce"
          type="textarea"
          :rows="4"
          resize="none"
          placeholder="请输入，最多可添加200个字"
          @input="handleTextInput('introduce', $event)"
        />
        <span class="ft-12 ft-cl-2">{{ introduceCount }}/200</span>
      </div>
    </el-form-item>

    <el-form-item label="适用人群：" prop="usePeople">
      <div>
        <el-input
          v-model="form.usePeople"
          type="textarea"
          :rows="4"
          resize="none"
          placeholder="请输入，最多可添加200个字"
          @input="handleTextInput('usePeople', $event)"
        />
        <span class="ft-12 ft-cl-2">{{ usePeopleCount }}/200</span>
      </div>
    </el-form-item>

    <el-form-item label="课程详情：" prop="detail">
      <div class="w-full">
        <RichTextEditor
          v-model="form.detail"
          :min-height="260"
          placeholder="请输入课程详情（支持富文本排版与 AI 辅助润色）"
        />
        <span class="ft-12 ft-cl-2">正文约 {{ detailCount }}/500 字</span>
      </div>
    </el-form-item>

    <el-form-item label="教师介绍：">
      <div v-loading="courseTeachersLoading" class="teacher-preview">
        <el-empty
          v-if="props.courseId === undefined"
          :image-size="56"
          description="新课程保存后，可在第5步设置教师"
        />
        <el-empty
          v-else-if="!visibleCourseTeachers.length"
          :image-size="56"
          description="暂未设置课程教师，请到第5步添加"
        />
        <div v-else class="teacher-preview__list">
          <div
            v-for="teacher in visibleCourseTeachers"
            :key="teacher.id"
            class="teacher-preview__item"
          >
            <img
              v-if="teacher.photo || teacher.icon"
              :src="teacher.photo || teacher.icon"
              class="teacher-preview__avatar"
              alt=""
            />
            <div class="teacher-preview__body">
              <div class="teacher-preview__name">
                {{ teacher.name || '未命名教师' }}
                <span v-if="teacher.job" class="teacher-preview__job">{{ teacher.job }}</span>
              </div>
              <div class="teacher-preview__intro">{{ teacher.introduce || '暂无介绍' }}</div>
            </div>
          </div>
        </div>
      </div>
    </el-form-item>
  </el-form>
</template>

<style lang="scss" scoped>
/* 封面预览尺寸是页面独有的固定值，用 SCSS 比堆一串原子类好读 */
.cover-preview {
  width: 236px;
  height: 132px;
  object-fit: cover;
  border-radius: 4px;
}

.teacher-preview {
  width: 100%;
  min-height: 72px;
}

.teacher-preview__list {
  display: grid;
  gap: 10px;
}

.teacher-preview__item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  background: var(--color-background1);
  border: 1px solid var(--color-background2);
  border-radius: 4px;
}

.teacher-preview__avatar {
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  border-radius: 50%;
  object-fit: cover;
}

.teacher-preview__body {
  min-width: 0;
}

.teacher-preview__name {
  color: var(--color-font2);
  font-size: 14px;
  font-weight: 600;
}

.teacher-preview__job {
  margin-left: 8px;
  color: var(--color-font9);
  font-size: 12px;
  font-weight: 400;
}

.teacher-preview__intro {
  margin-top: 4px;
  overflow: hidden;
  color: var(--color-font9);
  font-size: 12px;
  line-height: 20px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
