<script setup lang="ts">
/**
 * 添加 / 编辑优惠券。
 *
 * 对应老项目 `tj-admin/src/pages/marketing/add.vue` + `components/BaseInfo.vue`：
 *   - 无 `id` 即"新增"，有 `id` 为"编辑"（老项目是 `/marketing/add/:id`，`null` 表示新增）；
 *   - 表单字段、必填项、报错文案逐条对齐 docs/tj-admin-inventory.md §2.8.2；
 *   - 「领用期限 / 使用期限」老项目注释掉了（`此功能放在了发放弹出层里`），本项目同样只在
 *     列表页的「发放」弹层里设置，这里不重复放控件。
 *
 * 相对老项目修正的点：
 *   - 老项目表单里的使用范围级联数据来自 localStorage（`catchDataesStore.getCategoryTree`），
 *     编辑回显还要靠 `categoryMap` 手动拼父级；本项目直接调 `/course/v2/course/categorys/all`
 *     拿三级树，再用树自己算出"三级 id → 完整路径"的映射，不再依赖本地缓存；
 *   - `rangeType = scopes ? 1 : 0` 对空数组也是 1（老项目 bug），这里按长度判断；
 *   - 金额/折扣校验器照抄文案，但不再既写 `required` 又写 `validator`（老项目会一次弹两条报错）。
 */
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import {
  COUPON_SCOPE_OPTIONS,
  COUPON_TYPE_OPTIONS,
  COUPON_WAY_OPTIONS,
  queryCouponById,
  saveCoupon,
  updateCoupon,
  type CouponDetailVO,
  type CouponDiscountType,
  type CouponFormDTO,
  type CouponObtainWay,
  type CouponScopeVO,
} from '@/api/marketing'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import { queryCategoryTree, type CategoryNode } from '@/api/question'
import { unwrapData } from '@/api/types'
import { inputNum, validateTextLength } from '@/utils/format'

import RedeemLook from './components/RedeemLook.vue'

definePage({ meta: { title: '添加编辑' } })

const route = useRoute()
const router = useRouter()

/** 编辑 id：query 里的字符串原样透传，绝不做 `Number(id)` */
const couponId = computed<string>(() => (typeof route.query.id === 'string' ? route.query.id : ''))
const isEdit = computed<boolean>(() => couponId.value !== '')

type RuleCallback = (error?: string | Error) => void

interface CouponForm {
  id?: string
  name: string
  /** 使用范围：0 不限定 / 1 指定课程分类 */
  rangeType?: 0 | 1
  /** 级联选择器的值：每个选中三级分类对应一条完整路径 */
  cateIds: string[][]
  type?: CouponDiscountType
  /** 满减门槛（元，字符串：输入框直接给的值） */
  amountCondition: string
  /** 优惠金额（元） */
  discountAmount: string
  /** 折扣（8.5 折写 8.5） */
  discountRate: string
  /** 最高减（元） */
  maxDiscountAmount: string
  obtainWay?: CouponObtainWay
  totalNum: string
  perNum: string
}

function createForm(): CouponForm {
  return {
    id: undefined,
    name: '',
    rangeType: undefined,
    cateIds: [],
    type: undefined,
    amountCondition: '',
    discountAmount: '',
    discountRate: '',
    maxDiscountAmount: '',
    obtainWay: undefined,
    totalNum: '',
    perNum: '',
  }
}

const form = reactive<CouponForm>(createForm())
const formRef = ref<FormInstance>()
const submitting = ref(false)
const redeemVisible = ref(false)

/** 题目/优惠券共用同一棵课程分类树（老项目也是同一个 `getTypeAll`） */
const { data: categoryTree } = useRequest(() => queryCategoryTree(true), {
  formatResult: unwrapData<CategoryNode[]>,
})

/** 级联选择器的选项：`value` 一律转成字符串，避免雪花号在 number/string 之间来回转换导致回显不上 */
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

const cascaderOptions = computed<CascaderOption[]>(() =>
  toCascaderOptions(categoryTree.value ?? []),
)

/** 三级分类 id → 级联路径（编辑回显用：`scopes` 只给三级 id） */
const pathMap = computed<Map<string, string[]>>(() => {
  const map = new Map<string, string[]>()
  const walk = (nodes: CategoryNode[], parents: string[]): void => {
    nodes.forEach((node) => {
      const path = [...parents, String(node.id)]
      map.set(String(node.id), path)
      if (node.children?.length) walk(node.children, path)
    })
  }
  walk(categoryTree.value ?? [], [])
  return map
})

/** 优惠券名称按"字节宽度"截断到 20（中文算 1，英文算 0.5），与老项目同一口径 */
const nameNumVal = computed<number>(() => validateTextLength(form.name, 20).numVal)

/** 编辑态回显用的原始范围（三级分类 id），等分类树到位后再换算成级联路径 */
const editScopes = ref<CouponScopeVO[]>([])

// 详情与分类树是两个并发请求，谁先回来不一定：这里用 watch 统一换算路径，避免"树后到 → 回显不出来"
watch([pathMap, editScopes], () => {
  if (!isEdit.value || editScopes.value.length === 0) return
  form.cateIds = editScopes.value.map(
    (scope) => pathMap.value.get(String(scope.id)) ?? [String(scope.id)],
  )
})

/** 详情回填：老项目在 `BaseInfo.getDetailData` 里做，这里等价搬过来 */
const { loading: detailLoading } = useRequest(() => queryCouponById(couponId.value), {
  ready: computed(() => isEdit.value),
  formatResult: unwrapData<CouponDetailVO>,
  onSuccess: (detail) => {
    if (!detail) return
    form.id = String(detail.id)
    form.name = detail.name ?? ''
    const scopes = detail.scopes ?? []
    // 老项目 `scopes ? 1 : 0` 对空数组也会判成"指定课程分类"，这里按长度判断
    form.rangeType = scopes.length > 0 ? 1 : 0
    editScopes.value = scopes
    form.type = detail.discountType
    form.amountCondition = detail.thresholdAmount ? String(detail.thresholdAmount / 100) : ''
    form.maxDiscountAmount = detail.maxDiscountAmount ? String(detail.maxDiscountAmount / 100) : ''
    if (detail.discountType === 2) {
      form.discountRate = detail.discountValue ? String(detail.discountValue / 10) : ''
    } else {
      form.discountAmount = detail.discountValue ? String(detail.discountValue / 100) : ''
    }
    form.obtainWay = detail.obtainWay
    form.totalNum = detail.totalNum === undefined ? '' : String(detail.totalNum)
    form.perNum = detail.userLimit === undefined ? '' : String(detail.userLimit)
  },
})

// ========== 校验 ==========

/** 金额格式：老项目 `validate.js` 里 amount() 的两条文案 */
function checkAmountFormat(value: string): string | null {
  const num = Number(value)
  if (!value || Number.isNaN(num)) return '金额格式错误，请重新输入'
  if (num >= 10000 || num <= 0) return '金额需大于0元, 小于10000.00元，请重新输入'
  if (!/^\d+\.?\d{0,2}$/.test(value)) return '金额格式错误，最多两位小数'
  return null
}

/** 首位是 0 的两位数（01、02）在老项目里算格式错误 */
function isLeadingZero(value: string): boolean {
  return value.length === 2 && value.startsWith('0')
}

function validateAmountCondition(_rule: unknown, value: unknown, callback: RuleCallback): void {
  // 无门槛券没有"满"这一项
  if (form.type === 3) return callback()
  const text = typeof value === 'string' ? value : ''
  if (!text) return callback(new Error('满减金额为空，请输入满减金额'))
  const message = checkAmountFormat(text)
  callback(message ? new Error(message) : undefined)
}

function validateDiscountAmount(_rule: unknown, value: unknown, callback: RuleCallback): void {
  // 折扣券填的是"打几折"，走 discountRate
  if (form.type === 2) return callback()
  const text = typeof value === 'string' ? value : ''
  if (!text) {
    return callback(
      new Error(
        form.type === 3 ? '无门槛金额为空，请输入无门槛金额' : '优惠金额为空，请输入优惠金额',
      ),
    )
  }
  const message = checkAmountFormat(text)
  if (message) return callback(new Error(message))
  if (form.type !== 3 && Number(text) >= Number(form.amountCondition)) {
    return callback(new Error('优惠金额不能大于/等于满减金额'))
  }
  callback()
}

function validateDiscountRate(_rule: unknown, value: unknown, callback: RuleCallback): void {
  if (form.type !== 2) return callback()
  const text = typeof value === 'string' ? value : ''
  if (!text) return callback(new Error('折扣为空，请输折扣'))
  const rate = Number(text)
  if (!rate) return callback(new Error('折扣格式错误，请重新输入'))
  if (rate >= 10 || rate <= 0.01) return callback(new Error('折扣需大于0，小于10.0'))
  if (!/^\d+\.?\d{0,1}$/.test(text)) return callback(new Error('折扣格式错误，最多一位小数'))
  callback()
}

function validateMaxDiscountAmount(_rule: unknown, value: unknown, callback: RuleCallback): void {
  // 无门槛、满减两种类型没有"最高减"
  if (form.type === 3 || form.type === 4) return callback()
  const text = typeof value === 'string' ? value : ''
  if (!text) return callback(new Error('最高满减金额为空，请输入最高满减金额'))
  const message = checkAmountFormat(text)
  if (message) return callback(new Error(message))
  const max = Number(text)
  if (form.type === 2) {
    // 折扣券：最高减不能小于"打完折之后的价格"
    const discounted =
      Number(form.amountCondition) - Number(form.amountCondition) * (Number(form.discountRate) / 10)
    if (max < discounted) return callback(new Error('最高满减金额不能小于折扣后的价格'))
  } else if (max < Number(form.discountAmount)) {
    return callback(new Error('最高满减金额需大于/等于满减金额'))
  }
  callback()
}

function validateTotalNum(_rule: unknown, value: unknown, callback: RuleCallback): void {
  const text = typeof value === 'string' ? value : ''
  if (!text) return callback(new Error('发放数量为空，请设置发放数量'))
  if (isLeadingZero(text)) return callback(new Error('格式错误，请重新输入'))
  const num = Number(text)
  if (num > 5000 || num <= 0) return callback(new Error('请输入1～5000的整数'))
  if (num < Number(form.perNum)) return callback(new Error('发放数量需大于限领数量'))
  callback()
}

function validatePerNum(_rule: unknown, value: unknown, callback: RuleCallback): void {
  const text = typeof value === 'string' ? value : ''
  if (!text) return callback(new Error('每人限领数量为空，请设置每人限领数量'))
  if (isLeadingZero(text)) return callback(new Error('格式错误，请重新输入'))
  const num = Number(text)
  if (num > 10 || num <= 0) return callback(new Error('请输入大于0，小于11的正整'))
  if (num > Number(form.totalNum)) return callback(new Error('限量数量不能大于发放数量'))
  callback()
}

const rules = reactive<FormRules>({
  name: [
    { required: true, message: '优惠券名称为空，请输入优惠券名称', trigger: 'blur' },
    // 老项目 rule 是 min:2 但文案写"4-20个字符"，文案照抄（详见 inventory §2.8.2）
    { min: 2, message: '请输入4-20个字符', trigger: 'blur' },
  ],
  rangeType: [{ required: true, message: '适用范围为空，请设置使用范围', trigger: 'change' }],
  // 必须写 type: 'array'，否则空数组 `[]` 在 async-validator 眼里不算"空"（老项目漏了这行）
  cateIds: [{ type: 'array', required: true, message: '请选择课程分类', trigger: 'change' }],
  type: [{ required: true, message: '优惠券类型为空，请设置优惠券类型', trigger: 'change' }],
  obtainWay: [{ required: true, message: '推广方式为空，请设置推广方式', trigger: 'change' }],
  amountCondition: [{ validator: validateAmountCondition, trigger: 'blur' }],
  discountAmount: [{ validator: validateDiscountAmount, trigger: 'blur' }],
  discountRate: [{ validator: validateDiscountRate, trigger: 'blur' }],
  maxDiscountAmount: [{ validator: validateMaxDiscountAmount, trigger: 'blur' }],
  totalNum: [{ validator: validateTotalNum, trigger: 'blur' }],
  perNum: [{ validator: validatePerNum, trigger: 'blur' }],
})

// ========== 输入控制（老项目 utils/index.js 的 channelInput* / inputNum） ==========

function handleNameInput(): void {
  // 与老项目一致：名称里不允许空格，且按字节宽度截到 20
  form.name = validateTextLength(form.name.replace(/\s/g, ''), 20).val
}

/** 数字输入框禁掉 e / - / +（`el-input type="number"` 默认允许这几个字符） */
function handleNumberKeydown(event: Event | KeyboardEvent): void {
  const key = 'key' in event ? event.key : ''
  if (key === 'e' || key === '-' || key === '+') {
    event.preventDefault()
  }
}

/** 金额/折扣输入截断：老项目 `parseInt(v*100)/100`、折扣 `parseInt(v*10)/10` */
function truncate(value: string, factor: number): string {
  const num = Number(value)
  if (!value || Number.isNaN(num) || num <= 0 || num >= 10000) return value
  const fixed = Math.trunc(num * factor) / factor
  return fixed === num ? value : String(fixed)
}

watch(
  () => [form.discountAmount, form.maxDiscountAmount],
  () => {
    form.discountAmount = truncate(form.discountAmount, 100)
    form.maxDiscountAmount = truncate(form.maxDiscountAmount, 100)
  },
)

watch(
  () => form.discountRate,
  () => {
    form.discountRate = truncate(form.discountRate, 10)
  },
)

/** 切换优惠券类型：老项目会把金额相关字段全部清空，避免上一类型的残留值被提交 */
function handleTypeChange(): void {
  form.amountCondition = ''
  form.discountAmount = ''
  form.discountRate = ''
  form.maxDiscountAmount = ''
  formRef.value?.clearValidate([
    'amountCondition',
    'discountAmount',
    'discountRate',
    'maxDiscountAmount',
  ])
}

// ========== 提交 ==========

function buildPayload(): CouponFormDTO {
  // 级联选择器的值是完整路径，后端只要三级 id
  const scopes = form.cateIds
    .map((path) => path[path.length - 1])
    .filter((id): id is string => typeof id === 'string')
  // 折扣券的 discountValue 是「折 × 10」，其余类型是"分"（老项目同一口径）
  const discountValue =
    form.type === 2
      ? Math.round(Number(form.discountRate || 0) * 10)
      : Math.round(Number(form.discountAmount || 0) * 100)
  return {
    id: form.id,
    name: form.name,
    specific: form.rangeType === 1,
    scopes,
    discountType: form.type,
    thresholdAmount: Math.round(Number(form.amountCondition || 0) * 100),
    discountValue,
    maxDiscountAmount: Math.round(Number(form.maxDiscountAmount || 0) * 100),
    obtainWay: form.obtainWay,
    totalNum: Number(form.totalNum),
    userLimit: Number(form.perNum),
  }
}

/** 保存并继续：老项目跳 `/marketing/add/null` 并靠 watchEffect 强制重挂载，这里回到无 id 的新增态 */
function resetToCreate(): void {
  Object.assign(form, createForm())
  editScopes.value = []
  formRef.value?.clearValidate()
  if (route.query.id !== undefined) {
    void router.replace('/marketing/add')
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

  const payload = buildPayload()
  submitting.value = true
  try {
    if (form.id) {
      await updateCoupon(form.id, payload)
    } else {
      await saveCoupon(payload)
    }
    ElMessage.success('恭喜你，操作成功！')
    if (back) {
      void router.push('/marketing')
      return
    }
    resetToCreate()
  } catch {
    // 失败提示由响应拦截器统一弹出（老项目读 res.data.msg 再弹一次，会重复）
  } finally {
    submitting.value = false
  }
}

function handleCancel(): void {
  void router.push('/marketing')
}
</script>

<template>
  <SkeletonBlock v-if="detailLoading" variant="card" :rows="8" />
  <div v-else>
    <div class="page-card">
      <h3 class="ft-16 ft-wt-600 marg-bt-15">优惠券基本信息</h3>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
        <el-form-item label="优惠券名称：" prop="name">
          <div class="name-item">
            <el-input
              v-model="form.name"
              placeholder="请输入"
              @input="handleNameInput"
              @keydown.space.prevent
            />
            <span class="num-text" :class="nameNumVal === 0 ? 'tip' : ''">{{ nameNumVal }}/20</span>
          </div>
        </el-form-item>

        <el-form-item label="使用范围：" prop="rangeType">
          <el-radio-group v-model="form.rangeType">
            <el-radio v-for="item in COUPON_SCOPE_OPTIONS" :key="item.value" :value="item.value">
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>

        <!-- 只有"指定课程分类"才需要选分类；分类树来自 /course/v2/categorys/all -->
        <el-form-item v-if="form.rangeType === 1" label="" prop="cateIds">
          <el-cascader
            v-model="form.cateIds"
            placeholder="请选择"
            :options="cascaderOptions"
            :props="{ multiple: true }"
            collapse-tags
            filterable
            style="width: 100%"
          />
        </el-form-item>

        <el-form-item label="优惠券类型：" prop="type">
          <el-radio-group v-model="form.type" @change="handleTypeChange">
            <el-radio v-for="item in COUPON_TYPE_OPTIONS" :key="item.value" :value="item.value">
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>

        <template v-if="form.type">
          <!-- 每满减 / 满减 / 折扣 都要填"满"多少 -->
          <el-form-item v-if="form.type !== 3" label="" prop="amountCondition">
            <span class="input-prefix">{{ form.type === 1 ? '每满' : '满' }}</span>
            <el-input
              v-model="form.amountCondition"
              type="number"
              placeholder="请输入"
              class="input-num"
              @keydown="handleNumberKeydown"
            />
            <span class="input-suffix">元</span>
          </el-form-item>

          <!-- 无门槛 / 每满减 / 满减 填"减"多少 -->
          <el-form-item
            v-if="form.type === 1 || form.type === 3 || form.type === 4"
            label=""
            prop="discountAmount"
          >
            <span v-if="form.type !== 3" class="input-prefix">减</span>
            <el-input
              v-model="form.discountAmount"
              type="number"
              placeholder="请输入"
              class="input-num"
              @keydown="handleNumberKeydown"
            />
            <span class="input-suffix">元</span>
          </el-form-item>

          <!-- 折扣券填"打几折" -->
          <el-form-item v-if="form.type === 2" label="" prop="discountRate">
            <span class="input-prefix">打</span>
            <el-input
              v-model="form.discountRate"
              type="number"
              placeholder="请输入"
              class="input-num"
              @keydown="handleNumberKeydown"
            />
            <span class="input-suffix">折</span>
          </el-form-item>

          <!-- 折扣 / 每满减 有"最高减" -->
          <el-form-item v-if="form.type !== 3 && form.type !== 4" label="" prop="maxDiscountAmount">
            <span class="input-prefix">最高减</span>
            <el-input
              v-model="form.maxDiscountAmount"
              type="number"
              placeholder="请输入"
              class="input-num"
              @keydown="handleNumberKeydown"
            />
            <span class="input-suffix">元</span>
          </el-form-item>
        </template>

        <h3 class="ft-16 ft-wt-600 marg-bt-15">优惠券推广方式</h3>

        <el-form-item label="推广方式：" prop="obtainWay">
          <el-radio-group v-model="form.obtainWay">
            <el-radio v-for="item in COUPON_WAY_OPTIONS" :key="item.value" :value="item.value">
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="发放数量：" prop="totalNum">
          <el-input
            v-model="form.totalNum"
            placeholder="请输入"
            class="input-num"
            @input="form.totalNum = inputNum(form.totalNum)"
          />
          <span class="input-suffix">张</span>
        </el-form-item>

        <el-form-item label="每人限领：" prop="perNum">
          <el-input
            v-model="form.perNum"
            placeholder="请输入"
            class="input-num"
            @input="form.perNum = inputNum(form.perNum)"
          />
          <span class="input-suffix">张</span>
        </el-form-item>
      </el-form>
    </div>

    <div class="page-card fx-ct">
      <!-- 编辑已发放的兑换码券时，能顺手看一眼码（老项目只在列表页提供） -->
      <el-button v-if="isEdit && form.obtainWay === 2" @click="redeemVisible = true">
        查看兑换码
      </el-button>
      <el-button @click="handleCancel">取消</el-button>
      <el-button :loading="submitting" @click="handleSubmit(true)">保存并返回</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit(false)">
        保存并继续
      </el-button>
    </div>

    <RedeemLook v-model:visible="redeemVisible" :coupon-id="couponId" />
  </div>
</template>

<style scoped lang="scss">
.name-item {
  display: flex;
  align-items: center;
  width: 100%;
}

.num-text {
  margin-left: 10px;
  color: var(--color-font2);
  font-size: 12px;

  &.tip {
    color: var(--color-error);
  }
}

.input-prefix {
  margin-right: 8px;
  color: var(--color-font1);
}

.input-suffix {
  margin-left: 8px;
  color: var(--color-font1);
}

/* 金额/数量输入框宽度统一，避免每个表单项各写一套 */
.input-num {
  width: 200px;
  margin-right: 0;
}
</style>
