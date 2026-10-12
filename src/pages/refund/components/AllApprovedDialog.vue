<script setup lang="ts">
/**
 * 「所有退款已审批完成」提示弹层（迁移自 `tj-admin/src/pages/refund/components/Dispose.vue`）。
 *
 * 老项目在这里渲染 `Check-Circle-Fill@2x.svg?component` 作为成功图标，
 * 本项目不引入 `?component` 的 SVG 组件写法（和菜单统一用内联 SVG 的约定不一致），
 * 直接用 `el-result` 的 `success` 图标，视觉语义相同、少一个资源依赖。
 *
 * 文案逐字保留：`恭喜您，已经完成了所有待审批退款订单的审批！` / `请返回退款审批页面吧！` /
 * 按钮 `我知道了` → 回到 `/refund`。
 */
import { useRouter } from 'vue-router'

defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
}>()

const router = useRouter()

function handleConfirm(): void {
  emit('update:visible', false)
  void router.push('/refund')
}
</script>

<template>
  <el-dialog
    :model-value="visible"
    title="提示"
    width="420px"
    :close-on-click-modal="false"
    @update:model-value="emit('update:visible', $event)"
  >
    <el-result
      icon="success"
      title="恭喜您，已经完成了所有待审批退款订单的审批！"
      sub-title="请返回退款审批页面吧！"
    />
    <template #footer>
      <el-button type="primary" @click="handleConfirm">我知道了</el-button>
    </template>
  </el-dialog>
</template>
