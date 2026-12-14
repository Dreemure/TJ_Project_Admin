<script setup lang="ts">
/**
 * 添加 / 编辑题目。
 *
 * 对应老项目 `tj-admin/src/pages/title/add.vue`（1070 行），字段与报错文案对齐
 * docs/tj-admin-inventory.md §2.9.2：
 *   - 所属题目分类（三级级联，必填）、题目类型、难易程度、分值、题目名称、选项、正确答案、答案解析；
 *   - 选择题一行一个选项，行内勾选正确答案（单选用 radio，多选/不定向用 checkbox）；
 *   - 老项目固定 4 行 A–D，这里按任务要求支持增删行（最少 2 行、最多 8 行，选项字母用 `numLetter` 生成）。
 *
 * 相对老项目修正/简化的点：
 *   - 老项目注释掉了 Tinymce 富文本（`放在二期`），本项目改用 AiEditor（`RichTextEditor.vue`）
 *     支持题干、主观题参考答案与答案解析的富文本编辑与 AI 辅助，不再保留老项目那套 `getFlag`/`getNswers` 死代码；
 *   - 老项目「保存并继续」跳 `/title/add/null` 再靠 `watchEffect`（判断的还是写错的
 *     `/title/details/null`）强制重挂载，这里保存成功后直接把表单复位，不再依赖路径 hack；
 *   - 老项目提交的 `courseIds` 后端 `QuestionFormDTO` 里没有这个字段（会被静默忽略），
 *     为避免"选了不生效"的死控件，本项目不再渲染「所属课程」下拉；
 *   - `answer` 客观题提交逗号分隔的选项序号（判断题 1 正确 / 0 错误），主观题（type=5）提交参考答案 HTML，与后端 `QuestionDetailVO.answer` 同格式。
 */
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import {
  DIFFICULTY_OPTIONS,
  JUDGE_ANSWER_OPTIONS,
  QUESTION_TYPE_OPTIONS,
  addQuestion,
  checkQuestionName,
  queryCategoryTree,
  queryQuestionById,
  splitAnswer,
  updateQuestion,
  type CategoryNode,
  type QuestionDetailVO,
  type QuestionDifficulty,
  type QuestionFormDTO,
  type QuestionType,
} from '@/api/question'
import RichTextEditor from '@/components/RichTextEditor.vue'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import { unwrapData, type Id } from '@/api/types'
import { numLetter, removeHTMLTag, validateTextLength } from '@/utils/format'

definePage({ meta: { title: '添加编辑' } })

const route = useRoute()
const router = useRouter()

/** 编辑 id：query 字符串原样透传（雪花号不能 Number） */
const questionId = computed<string>(() =>
  typeof route.query.id === 'string' ? route.query.id : '',
)
const isEdit = computed<boolean>(() => questionId.value !== '')

type RuleCallback = (error?: string | Error) => void

/** 选项行：`key` 只用于 v-for 的稳定 key（内容会被编辑，不能当 key） */
interface OptionRow {
  key: number
  content: string
}

interface QuestionForm {
  id?: string
  name: string
  type?: QuestionType
  difficulty?: QuestionDifficulty
  /** 分值：先留空，让老项目那句"分值为空，请设置分值"能真正触发 */
  score?: number
  /** 分类路径（一级/二级/三级 id），提交口径与老项目一致 */
  cateIds: string[]
  options: OptionRow[]
  /** 单选题答案：选项序号 */
  singleAnswer?: number
  /** 多选/不定向答案：选项序号数组 */
  multiAnswer: number[]
  /** 判断题答案：1 正确 / 0 错误 */
  judgeAnswer?: 0 | 1
  /** 主观题参考答案文本 */
  subjectiveAnswer: string
  analysis: string
}

let optionKey = 0

/** 新建 count 行空选项（默认 4 行 A–D，与老项目一致） */
function createOptions(count: number): OptionRow[] {
  return Array.from({ length: count }, () => {
    optionKey += 1
    return { key: optionKey, content: '' }
  })
}

function createForm(): QuestionForm {
  return {
    id: undefined,
    name: '',
    type: undefined,
    difficulty: undefined,
    score: undefined,
    cateIds: [],
    options: createOptions(4),
    singleAnswer: undefined,
    multiAnswer: [],
    judgeAnswer: undefined,
    subjectiveAnswer: '',
    analysis: '',
  }
}

const form = reactive<QuestionForm>(createForm())
const formRef = ref<FormInstance>()
const submitting = ref(false)
/** 编辑态原始题目名称：名称未改动时跳过网络查重，减少无效请求 */
const originalName = ref('')

type CascaderOption = {
  value: string
  label: string
  children?: CascaderOption[]
}

function toCascaderOptions(nodes: CategoryNode[]): CascaderOption[] {
  return nodes.map((node) => ({
    value: String(node.id),
    label: node.name ?? '',
    children: node.children?.length ? toCascaderOptions(node.children) : undefined,
  }))
}

const { data: categoryTree } = useRequest(() => queryCategoryTree(true), {
  formatResult: unwrapData<CategoryNode[]>,
})

const cascaderOptions = computed<CascaderOption[]>(() =>
  toCascaderOptions(categoryTree.value ?? []),
)

const nameNumVal = computed<number>(() => validateTextLength(removeHTMLTag(form.name), 200).numVal)
const analysisNumVal = computed<number>(
  () => validateTextLength(removeHTMLTag(form.analysis), 300).numVal,
)
const subjectiveAnswerNumVal = computed<number>(
  () => validateTextLength(removeHTMLTag(form.subjectiveAnswer), 300).numVal,
)

function optionNumVal(row: OptionRow): number {
  return validateTextLength(row.content, 200).numVal
}

// ========== 校验 ==========

/** 题目名称：空 → 题目为空；不足 5 个字 → 5-200；重复 → 该题目已存在 */
async function validateName(_rule: unknown, value: unknown, callback: RuleCallback): Promise<void> {
  const html = typeof value === 'string' ? value : ''
  const text = removeHTMLTag(html)
  if (!text) return callback(new Error('题目为空，请设置题目'))
  if (validateTextLength(text, 200).numVal < 5) {
    return callback(new Error('题目名称需输入5-200个字'))
  }
  if (html.length > 512) {
    return callback(new Error('题目名称（含富文本格式）最多 512 字符'))
  }
  if (html === originalName.value) return callback()
  try {
    const res = await checkQuestionName(html, form.id)
    if (res.data === false) return callback(new Error('该题目已存在'))
    callback()
  } catch {
    // 后端不可用时不要卡住保存（响应拦截器已提示过一次）；真正的唯一性后端还会再校验
    callback()
  }
}

/** 单个选项：空 → 选项内容为空；不足 1 个字 → 1-200；与其它选项重复 → 选项重复 */
function validateOption(index: number, value: unknown, callback: RuleCallback): void {
  const text = typeof value === 'string' ? value : ''
  if (!text) return callback(new Error('选项内容为空，请输入选项内容'))
  if (validateTextLength(text, 200).numVal < 1) {
    return callback(new Error('选项内容需输入1-200个字'))
  }
  const duplicated = form.options.some(
    (row, rowIndex) => rowIndex !== index && row.content !== '' && row.content === text,
  )
  if (duplicated) return callback(new Error('选项重复，请重新输入'))
  callback()
}

function validateAnalysis(_rule: unknown, value: unknown, callback: RuleCallback): void {
  const html = typeof value === 'string' ? value : ''
  const text = removeHTMLTag(html)
  if (!text) return callback(new Error('答案解析为空，请输入答案解析'))
  if (validateTextLength(text, 300).numVal < 5) {
    return callback(new Error('答案解析需输入5-300个字'))
  }
  if (html.length > 1000) {
    return callback(new Error('答案解析（含富文本格式）最多 1000 字符'))
  }
  callback()
}

function validateSubjectiveAnswer(_rule: unknown, value: unknown, callback: RuleCallback): void {
  const html = typeof value === 'string' ? value : ''
  const text = removeHTMLTag(html)
  if (!text) return callback(new Error('参考答案为空，请输入参考答案'))
  if (html.length > 512) {
    return callback(new Error('参考答案（含富文本格式）最多 512 字符'))
  }
  callback()
}

function validateScore(_rule: unknown, value: unknown, callback: RuleCallback): void {
  if (value === undefined || value === null || value === '') {
    return callback(new Error('分值为空，请设置分值'))
  }
  const score = Number(value)
  if (!Number.isInteger(score) || score <= 0 || score > 50) {
    return callback(new Error('请设置1～50的整数'))
  }
  callback()
}

/** 每个选项行的校验规则（行数动态，所以按行生成） */
function optionRules(index: number) {
  return [
    {
      validator: (_rule: unknown, value: unknown, callback: RuleCallback) =>
        validateOption(index, value, callback),
      trigger: 'blur',
    },
  ]
}

const rules = reactive<FormRules>({
  // 必须写 type: 'array'，否则空数组不算"空"（老项目漏了这行，导致不选分类也能过）
  cateIds: [
    {
      type: 'array',
      required: true,
      message: '所属题目分类为空，请选择所属题目分类',
      trigger: 'change',
    },
  ],
  type: [{ required: true, message: '题目类型为空，请设置题目类型', trigger: 'change' }],
  difficulty: [{ required: true, message: '难易程度为空，请设置难易程度', trigger: 'change' }],
  score: [
    { validator: validateScore, trigger: 'blur' },
    { validator: validateScore, trigger: 'change' },
  ],
  name: [{ validator: validateName, trigger: 'blur' }],
  analysis: [{ validator: validateAnalysis, trigger: 'blur' }],
  judgeAnswer: [{ required: true, message: '正确答案为空，请设置正确答案', trigger: 'change' }],
  subjectiveAnswer: [{ validator: validateSubjectiveAnswer, trigger: 'blur' }],
})

// ========== 详情回填 ==========

function fillForm(detail: QuestionDetailVO | undefined): void {
  if (!detail) return
  form.id = String(detail.id)
  form.name = detail.name ?? ''
  originalName.value = detail.name ?? ''
  form.type = detail.type
  form.difficulty = detail.difficulty
  form.score = detail.score ?? 0
  form.analysis = detail.analysis ?? ''
  form.cateIds = [detail.cateId1, detail.cateId2, detail.cateId3]
    .filter((id): id is Id => id !== undefined && id !== null)
    .map((id) => String(id))

  const contents = detail.options ?? []
  form.options =
    detail.type === 4 || detail.type === 5 || contents.length === 0
      ? createOptions(4)
      : contents.map((content) => {
          optionKey += 1
          return { key: optionKey, content }
        })

  const answers = splitAnswer(detail.answer)
  if (detail.type === 5) {
    form.subjectiveAnswer = detail.answer ?? ''
  } else if (detail.type === 4) {
    form.judgeAnswer = answers[0] === 1 ? 1 : 0
  } else if (detail.type === 1) {
    form.singleAnswer = answers[0]
  } else {
    form.multiAnswer = answers
  }
}

const { loading: detailLoading } = useRequest(() => queryQuestionById(questionId.value), {
  ready: computed(() => isEdit.value),
  formatResult: unwrapData<QuestionDetailVO>,
  onSuccess: fillForm,
})

// ========== 交互 ==========

/** 切题型：答案口径完全变了（单选/多选/判断），老项目也是直接清空 */
function handleTypeChange(): void {
  form.singleAnswer = undefined
  form.multiAnswer = []
  form.judgeAnswer = undefined
  form.subjectiveAnswer = ''
  formRef.value?.clearValidate(['judgeAnswer', 'subjectiveAnswer'])
}

/** 多选/不定向：点一下加入或移除答案 */
function handleMultiAnswer(position: number): void {
  const index = form.multiAnswer.indexOf(position)
  if (index >= 0) {
    form.multiAnswer.splice(index, 1)
  } else {
    form.multiAnswer.push(position)
  }
}

function handleAddOption(): void {
  if (form.options.length >= 8) return
  optionKey += 1
  form.options.push({ key: optionKey, content: '' })
}

function handleRemoveOption(index: number): void {
  if (form.options.length <= 2) return
  form.options.splice(index, 1)
  // 删行会让"选项序号"整体前移，已选答案必须清掉，否则会指到别的选项上
  form.singleAnswer = undefined
  form.multiAnswer = []
}

function handleFieldBlur(field: 'name' | 'analysis' | 'subjectiveAnswer'): void {
  void formRef.value?.validateField(field).catch(() => {})
}

function handleOptionInput(row: OptionRow): void {
  row.content = validateTextLength(row.content, 200).val
}

// ========== 提交 ==========

/** 正确答案：单选题一个序号、多选/不定向多个序号、判断题 1/0，全部用逗号串提交 */
function buildAnswer(): string {
  if (form.type === 5) return form.subjectiveAnswer.trim()
  if (form.type === 4) return form.judgeAnswer === undefined ? '' : String(form.judgeAnswer)
  if (form.type === 1) return form.singleAnswer === undefined ? '' : String(form.singleAnswer)
  return [...form.multiAnswer].sort((a, b) => a - b).join(',')
}

/** 提交前的答案校验：文案与老项目一致（这些提示老项目走 ElMessage，不是表单行内报错） */
function checkAnswer(): boolean {
  if (form.type === 4 || form.type === 5) return true // 判断题 / 主观题走表单必填校验
  if (form.type === 1) {
    if (form.singleAnswer === undefined) {
      ElMessage.error('正确答案为空，请设置正确答案')
      return false
    }
    return true
  }
  if (form.multiAnswer.length === 0) {
    ElMessage.error('正确答案为空，请设置正确答案')
    return false
  }
  if (form.type === 2 && form.multiAnswer.length < 2) {
    ElMessage.error('请至少设置两个答案')
    return false
  }
  return true
}

function buildPayload(): QuestionFormDTO {
  return {
    id: form.id,
    name: form.name,
    type: form.type,
    // 后端 QuestionDetailVO 也是 cateId1/2/3 三段，提交整条路径
    cateIds: form.cateIds,
    difficulty: form.difficulty,
    score: form.score,
    // 判断题与主观题没有选项，提交 null
    options: form.type === 4 || form.type === 5 ? null : form.options.map((row) => row.content),
    answer: buildAnswer(),
    // 老项目把空解析归一成 null
    analysis: form.analysis || null,
  }
}

/** 保存并继续：老项目靠跳 `/title/add/null` + watchEffect 重挂载来清表单，这里直接复位 */
function resetToCreate(): void {
  originalName.value = ''
  Object.assign(form, createForm())
  formRef.value?.clearValidate()
  if (route.query.id !== undefined) {
    void router.replace('/title/add')
  }
}

async function handleSubmit(back: boolean): Promise<void> {
  const formEl = formRef.value
  if (!formEl) return
  const valid = await formEl
    .validate()
    .then(() => true)
    .catch(() => false)
  if (!valid) return
  if (!checkAnswer()) return

  const payload = buildPayload()
  submitting.value = true
  try {
    if (form.id) {
      await updateQuestion(form.id, payload)
    } else {
      await addQuestion(payload)
    }
    ElMessage.success('恭喜你，操作成功！')
    if (back) {
      void router.push('/title')
      return
    }
    resetToCreate()
  } catch {
    // 失败提示由响应拦截器统一弹出
  } finally {
    submitting.value = false
  }
}

function handleCancel(): void {
  void router.push('/title')
}
</script>

<template>
  <SkeletonBlock v-if="detailLoading" variant="card" :rows="8" />
  <div v-else>
    <div class="page-card">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
        <el-form-item label="所属题目分类：" prop="cateIds">
          <el-cascader
            v-model="form.cateIds"
            placeholder="请选择"
            :options="cascaderOptions"
            clearable
            style="width: 100%"
          />
        </el-form-item>

        <el-form-item label="题目类型：" prop="type">
          <el-radio-group v-model="form.type" @change="handleTypeChange">
            <el-radio v-for="item in QUESTION_TYPE_OPTIONS" :key="item.value" :value="item.value">
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="难易程度：" prop="difficulty">
          <el-radio-group v-model="form.difficulty">
            <el-radio v-for="item in DIFFICULTY_OPTIONS" :key="item.value" :value="item.value">
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="分值：" prop="score">
          <el-input-number v-model="form.score" :min="0" :max="50" placeholder="0" />
        </el-form-item>

        <el-form-item label="题目名称：" prop="name">
          <div class="editor-field">
            <RichTextEditor
              v-model="form.name"
              :min-height="180"
              placeholder="请输入题目题干（支持富文本与代码块，正文 5-200 字）"
              @blur="handleFieldBlur('name')"
            />
            <span class="editor-counter">正文约 {{ nameNumVal }}/200 字</span>
          </div>
        </el-form-item>

        <!-- 主观题：输入参考答案，交卷后由教师人工批阅（支持 AI 建议分） -->
        <el-form-item v-if="form.type === 5" label="参考答案：" prop="subjectiveAnswer">
          <div class="editor-field">
            <RichTextEditor
              v-model="form.subjectiveAnswer"
              :min-height="200"
              placeholder="请输入主观题参考答案要点（供人工批阅及 AI 辅助打分参考）"
              @blur="handleFieldBlur('subjectiveAnswer')"
            />
            <span class="editor-counter">正文约 {{ subjectiveAnswerNumVal }}/300 字</span>
          </div>
        </el-form-item>

        <!-- 判断题：只选正确/错误 -->
        <el-form-item v-else-if="form.type === 4" label="正确答案：" prop="judgeAnswer">
          <el-radio-group v-model="form.judgeAnswer">
            <el-radio v-for="item in JUDGE_ANSWER_OPTIONS" :key="item.value" :value="item.value">
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>

        <!-- 单选 / 多选 / 不定向：一行一个选项，行内勾选正确答案 -->
        <template v-else>
          <el-form-item
            v-for="(row, index) in form.options"
            :key="row.key"
            :label="`选项${numLetter(index + 1)}：`"
            :prop="`options.${index}.content`"
            :rules="optionRules(index)"
          >
            <div class="option-item">
              <div class="text-item">
                <el-input
                  v-model="row.content"
                  type="textarea"
                  :rows="2"
                  resize="none"
                  placeholder="请输入，最多可添加200个字"
                  @input="handleOptionInput(row)"
                />
                <span class="num-text">{{ optionNumVal(row) }}/200</span>
              </div>
              <!-- 单选：点一个就替换答案；多选/不定向：点一下加入或移除 -->
              <el-radio
                v-if="form.type === 1"
                v-model="form.singleAnswer"
                :value="index + 1"
                class="marg-lf-10"
              >
                正确
              </el-radio>
              <el-checkbox
                v-else
                :model-value="form.multiAnswer.includes(index + 1)"
                class="marg-lf-10"
                @change="handleMultiAnswer(index + 1)"
              >
                正确
              </el-checkbox>
              <el-button
                link
                type="danger"
                class="marg-lf-10"
                :disabled="form.options.length <= 2"
                @click="handleRemoveOption(index)"
              >
                删除
              </el-button>
            </div>
          </el-form-item>
          <el-form-item label="">
            <el-button :disabled="form.options.length >= 8" @click="handleAddOption">
              添加选项
            </el-button>
          </el-form-item>
        </template>

        <el-form-item label="答案解析：" prop="analysis">
          <div class="editor-field">
            <RichTextEditor
              v-model="form.analysis"
              :min-height="200"
              placeholder="请输入答案解析（正文 5-300 字，支持富文本与 AI 辅助润色）"
              @blur="handleFieldBlur('analysis')"
            />
            <span class="editor-counter">正文约 {{ analysisNumVal }}/300 字</span>
          </div>
        </el-form-item>
      </el-form>
    </div>

    <div class="page-card fx-ct">
      <el-button @click="handleCancel">取消</el-button>
      <el-button :loading="submitting" @click="handleSubmit(true)">保存并返回</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit(false)">
        保存并继续
      </el-button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.text-item {
  position: relative;
  width: 100%;
}

.num-text {
  position: absolute;
  right: 10px;
  bottom: 2px;
  color: var(--color-font2);
  font-size: 12px;
}

.option-item {
  display: flex;
  align-items: center;
  width: 100%;
}

.editor-field {
  width: 100%;
}

.editor-counter {
  display: block;
  margin-top: 4px;
  text-align: right;
  color: var(--color-font2);
  font-size: 12px;
  line-height: 1.2;
}
</style>
