<script setup lang="ts">
/**
 * 「我来回复 / 我来评论」弹层（迁移自 `tj-admin/src/pages/interactive/components/Reply.vue`）。
 *
 * 关键修复：提交走真实接口 `POST /learning/v2/replies`（body `ReplyDTO`）。
 * 老项目"评论提交"调用的是 `getQuestionsReply(...)` —— 该函数在它自己的文件里既没定义也没 import，
 * 点保存必抛 `ReferenceError`（见 docs/tj-admin-inventory.md §2.4.3），
 * 所以老后台的回复功能从来没提交成功过；这里按 `docs/api-controllers.md` 的
 * `InteractionReplyController#saveReply` 接上，不臆造 URL。
 *
 * 字段限制沿用老项目口径：按「中文 1 / 英文数字 0.5」的字节宽度限制 200（`validateTextLength`），
 * 因此不能直接用 `el-input` 的 `maxlength`（那按字符数算）。
 */
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { saveReply, type ReplyDTO } from '@/api/qa'
import type { Id } from '@/api/types'
import { validateTextLength } from '@/utils/format'

const props = defineProps<{
  /** 弹层显隐（父页面用 `v-model:visible` 控制） */
  visible: boolean
  /** 所属问题 id：`ReplyDTO.questionId` 后端 `@NotNull`，缺了必 400 */
  questionId?: Id
  /** 回复的上级回答 id：回复回答时为该回答 id，回复评论时为评论所属的回答 id */
  answerId?: Id
  /** 被回复的那条回复 id（回复"评论的评论"才有） */
  targetReplyId?: Id
  /** 被回复人 id（回复"评论的评论"才有） */
  targetUserId?: Id
}>()

const emit = defineEmits<{
  (e: 'update:visible', visible: boolean): void
  /** 提交成功：页面刷新回答/评论列表 */
  (e: 'success'): void
}>()

const content = ref('')
const submitting = ref(false)

/** 已输入字数（老项目的 `numVal`） */
const numVal = computed<number>(() => validateTextLength(content.value, 200).numVal)

/** 每次打开都清空上一次的内容，避免把上一条回复带进来 */
watch(
  () => props.visible,
  (visible) => {
    if (visible) content.value = ''
  },
)

/** 输入即按字节宽度截断（老项目 `textInput` 的行为） */
function handleInput(): void {
  content.value = validateTextLength(content.value, 200).val
}

function handleClose(): void {
  emit('update:visible', false)
}

async function handleSubmit(): Promise<void> {
  if (!content.value.trim()) {
    ElMessage.error('回复内容不能为空，请输入')
    return
  }
  if (props.questionId == null || props.questionId === '') {
    // 问题 id 只能从列表页带过来（回答/评论详情接口不回传它），缺失时不发请求
    ElMessage.error('缺少问题 id，无法提交回复')
    return
  }
  if (submitting.value) return

  submitting.value = true
  const payload: ReplyDTO = {
    content: content.value,
    anonymity: false,
    questionId: props.questionId,
    answerId: props.answerId,
    targetReplyId: props.targetReplyId,
    targetUserId: props.targetUserId,
    isStudent: false,
  }

  try {
    await saveReply(payload)
    ElMessage.success('恭喜你，操作成功！')
    handleClose()
    emit('success')
  } catch {
    // 失败提示由 axios 响应拦截器统一处理
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    :model-value="visible"
    title="我来回复"
    width="520px"
    @update:model-value="emit('update:visible', $event)"
  >
    <el-input
      v-model="content"
      type="textarea"
      :rows="5"
      placeholder="请输入您的回复，学员很期待您的回复哦！"
      resize="none"
      @input="handleInput"
    />
    <div class="text-right ft-12 ft-cl-des mt-5px">{{ numVal }}/200</div>

    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">保存</el-button>
    </template>
  </el-dialog>
</template>
