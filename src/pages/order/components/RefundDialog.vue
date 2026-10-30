<script setup lang="ts">
/**
 * 发起退款弹层（迁移自 `tj-admin/src/pages/order/components/refund.vue`）。
 *
 * 老项目的问题与这里的处理：
 *   1. 老项目 `:label="item.label"` 绑的是**中文字符串**（同时 `value` 数字没用上），
 *      提交给后端 `RefundFormDTO.refundReason` 的确实是文案 —— 本项目沿用同一口径
 *      （`refundReasonOptions` 就是那五个字符串），否则订单详情/退款详情里的展示会对不上；
 *   2. 老项目多传了 `applyerType: 2`，后端 DTO 上没有这个字段，去掉；
 *   3. 老项目成功/失败都调 `getlist()`（孙组件 `$emit` 而没有 `defineEmits`，直接 ReferenceError），
 *      这里改成 `emit('success')` 让页面 `run()` 重取；
 *   4. 老项目「保存」前没有确认步骤，误点就提交退款，这里加一次 `ElMessageBox.confirm`。
 *
 * 错误提示由 `utils/request` 拦截器统一负责，页面不再弹第二个错误 toast。
 */
import { reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import { applyRefund, refundReasonOptions, type RefundFormDTO } from '@/api/refund'

const props = defineProps<{
  visible: boolean
  /** 子订单 id（`OrderDetailAdminVO.id`），退款按子订单发起 */
  orderDetailId: string | number
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'success'): void
}>()

const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive<Omit<RefundFormDTO, 'orderDetailId'>>({
  refundReason: '',
  questionDesc: '',
})

/** 校验文案逐字对齐老项目（"退款原因为空，请选择退款原因" / "退款说明为空，请输入退款说明"） */
const rules: FormRules = {
  refundReason: [{ required: true, message: '退款原因为空，请选择退款原因', trigger: 'change' }],
  questionDesc: [{ required: true, message: '退款说明为空，请输入退款说明', trigger: 'blur' }],
}

function close(): void {
  emit('update:visible', false)
}

/** 弹层关闭前复位：不复位的话下次打开还留着上一次选的原因 */
function handleClosed(): void {
  formRef.value?.resetFields()
  form.refundReason = ''
  form.questionDesc = ''
}

async function handleSubmit(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid || submitting.value) return

  try {
    await ElMessageBox.confirm('确定要发起该子订单的退款申请吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }

  submitting.value = true
  try {
    await applyRefund({
      orderDetailId: props.orderDetailId,
      refundReason: form.refundReason,
      questionDesc: form.questionDesc,
    })
    ElMessage.success('申请成功!')
    close()
    emit('success')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    :model-value="visible"
    title="选择退款原因"
    width="560px"
    :close-on-click-modal="false"
    @update:model-value="emit('update:visible', $event)"
    @closed="handleClosed"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="105px">
      <el-form-item label="退款原因" prop="refundReason">
        <el-radio-group v-model="form.refundReason" class="reason-group">
          <!-- Element Plus 2.6+ 的取值属性是 `value`，`:label` 已废弃（老项目用的是 label） -->
          <el-radio v-for="item in refundReasonOptions" :key="item" :value="item">
            {{ item }}
          </el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="退款说明：" prop="questionDesc">
        <el-input
          v-model="form.questionDesc"
          type="textarea"
          placeholder="请输入"
          resize="none"
          maxlength="100"
          show-word-limit
          :rows="4"
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="close">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">保存</el-button>
    </template>
  </el-dialog>
</template>

<style lang="scss" scoped>
/* 老项目的退款原因是竖排单选（选项文案很长，横排会挤成一团） */
.reason-group {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
</style>
