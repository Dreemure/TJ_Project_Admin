<script setup lang="ts">
/**
 * 退款处理结果 / 审批面板（迁移自 `tj-admin/src/pages/refund/components/Result.vue`）。
 *
 * 两种形态：
 *   - `status === 1`（待审批）：渲染审批表单 —— 审批结果（同意 / 拒绝，必填）、
 *     审批意见（**只在拒绝时出现，且必填**）、备注（选填），三项都限 100 字符；
 *   - 其它状态：只读展示审批结果 / 审批意见 / 备注。
 *
 * 相对老项目的修正（老项目这里有一串真 bug）：
 *   1. 老项目「保存并继续」把未赋值的 `refundId` 拼进路由（`/order/refundDetails/null`），
 *      且没有 `await` 审批请求就跳转；这里 `await approveRefund(...)` 成功后才去取
 *      `GET /v2/refund-apply/next`，拿到 id 才跳转，拿不到就弹「已全部审批完成」；
 *   2. 老项目只读块用的是 `baseData.refundStatus === 4` 判断拒绝（字段名写错，永远不成立），
 *      这里按 `status` 判断；
 *   3. 老项目用 `validateTextLength` + 手工计数，这里用 `maxlength` + `show-word-limit`，
 *      口径一致（100）但少一堆样板代码。
 *
 * 后端缺口：`docs/api-controllers.md` §6.10 —— 没有强制退款 / 重试退款 / 重新查询渠道接口，
 * 所以审批面板只有「同意 / 拒绝」两个动作，没有其它退款按钮（不臆造 URL）。
 */
import { computed, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  approveRefund,
  getNextRefundApply,
  refundApproveTypeData,
  type ApproveFormDTO,
  type RefundApplyVO,
} from '@/api/refund'
import { PERMISSION } from '@/config/permission-codes'
import { usePermission } from '@/stores/permission'

const props = defineProps<{
  /** 退款详情（父页面取数，提交时只需要 id / status） */
  detail?: RefundApplyVO
}>()

const emit = defineEmits<{
  /** 审批成功：父页面重取详情 */
  (e: 'approved'): void
  /** 「保存并继续」拿到下一个待审批退款 id（父页面跳转过去） */
  (e: 'next', id: string | number): void
  /** 已经没有任何待审批退款（父页面弹「已全部审批完成」） */
  (e: 'finished'): void
}>()

const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive<Omit<ApproveFormDTO, 'id'>>({
  approveType: 0,
  approveOpinion: '',
  remark: '',
})

/** 待审批才显示表单，其余状态只读；没有退款权限的账号即使拿到链接也只看只读区块 */
const { has } = usePermission()
const editable = computed(() => props.detail?.status === 1 && has(PERMISSION.REFUND_MANAGE))

/**
 * 审批意见的必填只在「拒绝」时生效。
 *
 * 用 computed 而不是 `formRef.validateField` 硬判断：`el-form-item` 的 `v-if`
 * 会连规则一起摘掉，这里保持规则对象与 `approveType` 同步即可。
 */
const rules = computed<FormRules>(() => ({
  approveType: [{ required: true, message: '审批结果为空，请选择审批结果', trigger: 'change' }],
  approveOpinion:
    form.approveType === 2
      ? [{ required: true, message: '审批意见为空，请输入审批意见', trigger: 'blur' }]
      : [],
}))

/** 只读块：审批结果文案（老项目口径：取消退款显示「无」，同意/成功/失败显示「同意退款」，拒绝显示「拒绝退款」） */
const resultText = computed(() => {
  const status = props.detail?.status
  if (status === 2) return '无'
  if (status === 3 || status === 5 || status === 6) return '同意退款'
  if (status === 4) return '拒绝退款'
  return '无'
})

/** 只读块：备注为空显示「无」 */
const remarkText = computed(() => props.detail?.remark || '无')

/** 只读块：审批意见为空显示「无」 */
const opinionText = computed(() => props.detail?.approveOpinion || '无')

/**
 * 提交审批。
 *
 * @param next `true` = 「保存并继续」（提交后跳下一个待审批单）；`false` = 「保存并返回」。
 * 由父页面通过 `ref` 调用，对应老项目 `result.value.handleSubmit(str)` 的用法。
 */
async function handleSubmit(next: boolean): Promise<void> {
  if (submitting.value) return
  if (!has(PERMISSION.REFUND_MANAGE)) {
    ElMessage.warning('你没有退款审批权限')
    return
  }
  const id = props.detail?.id
  if (id == null) {
    ElMessage.warning('缺少退款单 id，无法审批')
    return
  }

  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  const confirmText = form.approveType === 1 ? '确定同意该退款申请吗？' : '确定拒绝该退款申请吗？'
  try {
    await ElMessageBox.confirm(confirmText, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }

  submitting.value = true
  try {
    await approveRefund({
      id,
      approveType: form.approveType,
      approveOpinion: form.approveOpinion,
      remark: form.remark,
    })
    // 成功文案逐字对齐老项目
    ElMessage.success('恭喜你，操作成功！')
    formRef.value?.resetFields()
    form.approveType = 0
    form.approveOpinion = ''
    form.remark = ''
    emit('approved')

    if (!next) return
    const res = await getNextRefundApply()
    const nextId = res?.data?.id
    if (nextId != null) {
      emit('next', nextId)
    } else {
      emit('finished')
    }
  } finally {
    submitting.value = false
  }
}

defineExpose({ handleSubmit })
</script>

<template>
  <div>
    <div class="ft-16 ft-wt-600 marg-bt-15">处理结果</div>

    <el-form
      v-if="editable"
      ref="formRef"
      :model="form"
      :rules="rules"
      label-width="110px"
      @submit.prevent
    >
      <el-form-item label="审批结果：" prop="approveType">
        <el-radio-group v-model="form.approveType">
          <el-radio v-for="item in refundApproveTypeData" :key="item.value" :value="item.value">
            {{ item.label }}
          </el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item v-if="form.approveType === 2" label="审批意见：" prop="approveOpinion">
        <el-input
          v-model="form.approveOpinion"
          type="textarea"
          placeholder="请输入"
          resize="none"
          maxlength="100"
          show-word-limit
          :rows="3"
        />
      </el-form-item>
      <el-form-item label="备注：" prop="remark">
        <el-input
          v-model="form.remark"
          type="textarea"
          placeholder="请输入"
          resize="none"
          maxlength="100"
          show-word-limit
          :rows="3"
        />
      </el-form-item>
    </el-form>

    <el-descriptions v-else :column="1" border>
      <el-descriptions-item label="审批结果：">{{ resultText }}</el-descriptions-item>
      <el-descriptions-item label="审批意见：">{{ opinionText }}</el-descriptions-item>
      <el-descriptions-item label="备注：">{{ remarkText }}</el-descriptions-item>
    </el-descriptions>
  </div>
</template>
