<script setup lang="ts">
/**
 * 章排序弹窗。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/catalogue/sort.vue`：
 * 标题「章排序」、字段「将本章移动至序号：」（`el-input-number`，最小值 = 已上架序号上限 + 1，
 * 最大值 = 章总数），输入值与当前序号相同时报 `序号错误，请重新输入!`。
 */
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

const visible = defineModel<boolean>('visible', { required: true })

const props = defineProps<{
  /** 当前章的序号（1 基） */
  current: number
  /** 章总数：可移动的最大序号 */
  total: number
  /** 可移动的最小序号（已上架的章不能往前挪） */
  min: number
}>()

const emit = defineEmits<{ (e: 'confirm', index: number): void }>()

const target = ref(1)

// 每次打开都把输入框重置成"当前序号"，避免沿用上一次的目标值
watch(visible, (opened) => {
  if (opened) target.value = props.current
})

function handleChange(value: number | undefined): void {
  target.value = value ?? props.current
}

function handleSubmit(): void {
  if (props.current === target.value) {
    ElMessage.error('序号错误，请重新输入!')
    visible.value = false
    return
  }
  emit('confirm', target.value)
  visible.value = false
}
</script>

<template>
  <el-dialog v-model="visible" title="章排序" width="420px">
    <el-form label-width="150px">
      <el-form-item label="将本章移动至序号：">
        <el-input-number
          :model-value="target"
          :min="min"
          :max="total"
          @update:model-value="handleChange"
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="handleSubmit">提交</el-button>
    </template>
  </el-dialog>
</template>
