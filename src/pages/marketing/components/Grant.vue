<script setup lang="ts">
/**
 * 发放弹层：设置领用/使用期限。
 *
 * 对应老项目 `tj-admin/src/pages/marketing/components/Grant.vue`（列表页「发放」按钮打开）。
 * 字段、文案、校验提示全部照抄老项目，只修掉它跑不通的地方：
 *   - 老项目 `watch("formData")` 里 `grantWay === 2 && deadlineType === 1` 分支引用了未定义的 `forms`
 *     → 一定 ReferenceError。这里改成「校验器自己判断当前分支」，不再动态替换 rules 集合；
 *   - 老项目 `granted`（是否已发放）字段在新后端 `CouponPageVO` 里不存在，所以不再置灰"使用期限方式"；
 *   - 老项目成功的 `emit('getList')` 写在 `if (valid)` 外面，校验失败也会刷新列表，
 *     这里改成只在发放成功后通知父组件刷新。
 *
 * 提交口径（后端 `CouponIssueFormDTO`）：立刻发放只传 `issueEndTime`，定时发放传
 * `issueBeginTime` + `issueEndTime`；使用期限二选一 —— `termDays` 或 `termBeginTime` + `termEndTime`。
 */
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  GRANT_DEADLINE_OPTIONS,
  GRANT_TYPE_OPTIONS,
  issueCoupon,
  type CouponIssueFormDTO,
  type CouponPageVO,
} from '@/api/marketing'
import { endOfDayDefault, isBeforeDaysAgo, parse, rangeDefaultTime } from '@/utils/datetime'

const props = defineProps<{
  visible: boolean
  /** 当前要发放的券（老项目 grantData） */
  coupon: CouponPageVO | null
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'saved'): void
}>()

/** el-dialog 的双向绑定不能直接写 prop */
const visible = computed<boolean>({
  get: () => props.visible,
  set: (value) => emit('update:visible', value),
})

type RuleCallback = (error?: string | Error) => void

interface GrantForm {
  /** 发放方式：1 立刻发放 / 2 定时发放 */
  grantWay?: 1 | 2
  /** 立刻发放时的领用结束时间 */
  endTime: string
  /** 定时发放时的领用起止时间 */
  receiveRange: string[]
  /** 使用期限方式：1 固定天数 / 2 固定时间段 */
  deadlineType?: 1 | 2
  /** 固定天数 */
  termValidity: string
  /** 固定时间段的使用起止时间 */
  useRange: string[]
}

function createForm(): GrantForm {
  return {
    grantWay: undefined,
    endTime: '',
    receiveRange: [],
    deadlineType: undefined,
    termValidity: '',
    useRange: [],
  }
}

const form = reactive<GrantForm>(createForm())
const formRef = ref<FormInstance>()
const submitting = ref(false)

/** 时间选择器默认落到 23:59:59（老项目 default-time 的做法，避免默认 00:00 让"当天"看着不可用） */
const END_OF_DAY = endOfDayDefault()
const RANGE_DEFAULT_TIME: [Date, Date] = rangeDefaultTime()

/**
 * 把 `YYYY-MM-DD HH:mm:ss` 解析成时间戳，解析不了返回 null。
 *
 * 老实现是 `new Date(value.replace(/-/g, '/')).getTime()` —— 先把 `-` 换成 `/`，
 * 因为"部分内核不认带空格的日期串"。这是当年的浏览器补丁：`Date` 对非 ISO 字符串的
 * 解析本来就依赖实现（`2026-10-13 10:00:00` 在旧 Safari 上直接是 `Invalid Date`）。
 * dayjs 内部走固定的正则+日期构造，跨内核结果一致，这个补丁可以彻底去掉。
 *
 * 返回值仍是**毫秒时间戳**：下面所有校验都在做 `<` / `>` 的数值比较，
 * 保持返回值类型不变，diff 才只落在"怎么解析"上。
 */
function toTimestamp(value: unknown): number | null {
  const d = parse(value)
  return d ? d.valueOf() : null
}

/** 立刻发放的领用结束时间：老项目只禁掉"昨天以前"（口径见 `isBeforeDaysAgo`） */
function disablePastDate(time: Date): boolean {
  return isBeforeDaysAgo(time, 1)
}

/** 使用期限不能早于领用期限（立刻发放按当前时间算，定时发放按领用开始时间算） */
function disableUseDate(time: Date): boolean {
  if (form.grantWay === 1) return isBeforeDaysAgo(time, 1)
  const start = toTimestamp(form.receiveRange[0])
  return start !== null && time.getTime() < start - 24 * 60 * 60 * 1000
}

// ========== 校验（消息文案与老项目一致） ==========

function validateEndTime(_rule: unknown, value: unknown, callback: RuleCallback): void {
  if (form.grantWay !== 1) return callback()
  const end = toTimestamp(value)
  if (end === null) return callback(new Error('领用期限为空，请设置领用期限'))
  if (end < Date.now()) return callback(new Error('领用期限需晚于当前时间'))
  if (form.deadlineType === 2) {
    const useEnd = toTimestamp(form.useRange[1])
    if (useEnd !== null && end > useEnd) {
      return callback(new Error('领用结束时间需等于/早于使用结束时间'))
    }
  }
  callback()
}

function validateReceiveRange(_rule: unknown, value: unknown, callback: RuleCallback): void {
  if (form.grantWay !== 2) return callback()
  const range = Array.isArray(value) ? value : []
  const start = toTimestamp(range[0])
  const end = toTimestamp(range[1])
  if (start === null) return callback(new Error('请选择开始日期'))
  if (end === null) return callback(new Error('领用期限为空，请设置领用期限'))
  if (start < Date.now()) return callback(new Error('领用期限需晚于当前时间'))
  if (end <= start) return callback(new Error('领用结束时间需晚于领用开始时间'))
  if (form.deadlineType === 2) {
    const useStart = toTimestamp(form.useRange[0])
    const useEnd = toTimestamp(form.useRange[1])
    if (useStart !== null && useStart < start) {
      return callback(new Error('领用开始时间需等于/早于使用开始时间'))
    }
    if (useEnd !== null && useEnd < end) {
      return callback(new Error('领用结束时间需等于/早于使用结束时间'))
    }
  }
  callback()
}

function validateTermValidity(_rule: unknown, value: unknown, callback: RuleCallback): void {
  if (form.deadlineType !== 1) return callback()
  if (value === '' || value === undefined || value === null) {
    return callback(new Error('使用期限为空，请设置使用期限'))
  }
  const days = Number(value)
  if (!Number.isInteger(days) || days < 1 || days > 99) {
    return callback(new Error('请输入1-99的整数'))
  }
  callback()
}

function validateUseRange(_rule: unknown, value: unknown, callback: RuleCallback): void {
  if (form.deadlineType !== 2) return callback()
  const range = Array.isArray(value) ? value : []
  const start = toTimestamp(range[0])
  const end = toTimestamp(range[1])
  if (start === null) return callback(new Error('请选择开始日期'))
  if (end === null) return callback(new Error('使用期限为空，请设置使用期限'))
  if (form.grantWay === 1) {
    const issueEnd = toTimestamp(form.endTime)
    if (start < Date.now()) return callback(new Error('使用期限需晚于当前时间'))
    if (issueEnd !== null && end < issueEnd) {
      return callback(new Error('使用结束时间需等于/晚于领用结束时间'))
    }
  } else {
    const issueStart = toTimestamp(form.receiveRange[0])
    const issueEnd = toTimestamp(form.receiveRange[1])
    if (issueEnd !== null && end < issueEnd) {
      return callback(new Error('使用结束时间需等于/晚于领用结束时间'))
    }
    if (issueStart !== null && start < issueStart) {
      return callback(new Error('使用开始时间需等于/晚于领用开始时间'))
    }
  }
  callback()
}

const rules = reactive<FormRules>({
  grantWay: [{ required: true, message: '发放方式为空，请选择发放方式', trigger: 'change' }],
  deadlineType: [{ required: true, message: '使用期限为空，请设置使用期限', trigger: 'change' }],
  endTime: [{ validator: validateEndTime, trigger: 'change' }],
  receiveRange: [
    {
      type: 'array',
      required: true,
      message: '领用期限为空，请设置领用期限',
      validator: validateReceiveRange,
      trigger: 'change',
    },
  ],
  termValidity: [{ validator: validateTermValidity, trigger: 'blur' }],
  useRange: [
    {
      type: 'array',
      required: true,
      message: '使用期限为空，请设置使用期限',
      validator: validateUseRange,
      trigger: 'change',
    },
  ],
})

// ========== 交互 ==========

/** 切换发放方式：老项目会清空已填的期限，避免两种方式的残留值混在一起提交 */
function handleGrantWayChange(): void {
  form.endTime = ''
  form.receiveRange = []
  form.useRange = []
  formRef.value?.clearValidate(['endTime', 'receiveRange', 'useRange'])
}

/** 切换使用期限方式：清空使用期限 */
function handleDeadlineTypeChange(): void {
  form.useRange = []
  form.termValidity = ''
  formRef.value?.clearValidate(['useRange', 'termValidity'])
}

function handleClose(): void {
  visible.value = false
}

async function handleSubmit(): Promise<void> {
  const coupon = props.coupon
  const formEl = formRef.value
  if (!coupon || !formEl) return

  const valid = await formEl
    .validate()
    .then(() => true)
    .catch(() => false)
  if (!valid) return

  const payload: CouponIssueFormDTO = { id: coupon.id }
  if (form.grantWay === 1) {
    payload.issueEndTime = form.endTime
  } else {
    payload.issueBeginTime = form.receiveRange[0]
    payload.issueEndTime = form.receiveRange[1]
  }
  if (form.deadlineType === 1) {
    payload.termDays = Number(form.termValidity)
  } else {
    payload.termBeginTime = form.useRange[0]
    payload.termEndTime = form.useRange[1]
  }

  submitting.value = true
  try {
    await issueCoupon(coupon.id, payload)
    ElMessage.success('恭喜你，操作成功！')
    emit('saved')
    visible.value = false
  } catch {
    // 失败提示由响应拦截器统一弹出
  } finally {
    submitting.value = false
  }
}

// 每次打开都从空表单开始（老项目 handleClose 里也是这套重置逻辑）
watch(
  () => props.visible,
  (value) => {
    if (!value) return
    Object.assign(form, createForm())
    formRef.value?.clearValidate()
  },
)
</script>

<template>
  <el-dialog v-model="visible" title="设置领用/使用期限" width="660px">
    <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
      <el-form-item label="发放方式：" prop="grantWay">
        <el-radio-group v-model="form.grantWay" @change="handleGrantWayChange">
          <el-radio v-for="item in GRANT_TYPE_OPTIONS" :key="item.value" :value="item.value">
            {{ item.label }}
          </el-radio>
        </el-radio-group>
      </el-form-item>

      <!-- 立刻发放：只填领用结束时间 -->
      <el-form-item v-if="form.grantWay === 1" label="领用期限：" prop="endTime">
        <el-date-picker
          v-model="form.endTime"
          type="datetime"
          value-format="YYYY-MM-DD HH:mm:ss"
          format="YYYY-MM-DD HH:mm:ss"
          placeholder="请设置结束时间"
          :default-time="END_OF_DAY"
          :disabled-date="disablePastDate"
          clearable
        />
      </el-form-item>

      <!-- 定时发放：领用起止时间 -->
      <el-form-item v-if="form.grantWay === 2" label="领用期限：" prop="receiveRange">
        <el-date-picker
          v-model="form.receiveRange"
          type="datetimerange"
          value-format="YYYY-MM-DD HH:mm:ss"
          format="YYYY-MM-DD HH:mm:ss"
          range-separator="至"
          start-placeholder="请设置开始日期"
          end-placeholder="请设置结束日期"
          :default-time="RANGE_DEFAULT_TIME"
          :disabled-date="disablePastDate"
          clearable
        />
      </el-form-item>

      <el-form-item label="使用期限方式：" prop="deadlineType">
        <el-radio-group v-model="form.deadlineType" @change="handleDeadlineTypeChange">
          <el-radio v-for="item in GRANT_DEADLINE_OPTIONS" :key="item.value" :value="item.value">
            {{ item.label }}
          </el-radio>
        </el-radio-group>
      </el-form-item>

      <el-form-item v-if="form.deadlineType === 1" label="使用期限：" prop="termValidity">
        <el-input v-model="form.termValidity" placeholder="请输入" style="width: 200px" />
        <span class="marg-lf-10">天</span>
      </el-form-item>

      <el-form-item v-if="form.deadlineType === 2" label="使用期限：" prop="useRange">
        <el-date-picker
          v-model="form.useRange"
          type="datetimerange"
          value-format="YYYY-MM-DD HH:mm:ss"
          format="YYYY-MM-DD HH:mm:ss"
          range-separator="至"
          start-placeholder="请设置开始日期"
          end-placeholder="请设置结束日期"
          :default-time="RANGE_DEFAULT_TIME"
          :disabled-date="disableUseDate"
          :disabled="
            (form.grantWay === 1 && !form.endTime) ||
            (form.grantWay === 2 && form.receiveRange.length === 0)
          "
          clearable
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">保存</el-button>
    </template>
  </el-dialog>
</template>
