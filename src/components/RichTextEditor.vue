<script setup lang="ts">
/**
 * 富文本编辑器封装（基于 aieditor-team/AiEditor v2）。
 *
 * - 支持 Vue 3 `v-model`（读写 HTML 字符串），文档为空时归一化为空串，便于与 Element Plus 必填校验配合；
 * - 管理端默认接入自建 `tj-aigc`（`POST /aigc/chat/text`）作为 `AiService`，不在浏览器暴露任何模型密钥；
 * - 通过 `minHeight`、`placeholder`、`editable`、`enableAi` 控制尺寸、只读态与 AI 写作开关。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  AiEditor,
  type AiEditorContext,
  type AiGenerateRequest,
  type AiGenerateResult,
  type AiService,
} from 'aieditor'
import 'aieditor/style.css'

import { aiRequest } from '@/api/aigc'

const props = withDefaults(
  defineProps<{
    modelValue?: string
    placeholder?: string
    minHeight?: number
    editable?: boolean
    /** 是否启用 AiEditor 内置 AI 写作能力（走后端 /aigc/chat/text） */
    enableAi?: boolean
  }>(),
  {
    modelValue: '',
    placeholder: '请输入内容…',
    minHeight: 200,
    editable: true,
    enableAi: true,
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'blur'): void
}>()

const containerRef = ref<HTMLElement | null>(null)
let editorInstance: AiEditor | null = null
let lastSyncedHtml = props.modelValue ?? ''

/** 仅包含空段落且无图片/表格/分割线时视为"空"，避免 `<p></p>` 绕过表单必填校验 */
function normalizeHtml(instance: AiEditor): string {
  const html = instance.getHTML()
  const plainText = instance.getText().trim()
  if (!plainText && !/<(img|table|hr|iframe|video|audio)\b/i.test(html)) {
    return ''
  }
  return html
}

/** 复用后端 `tj-aigc` 的 `/chat/text` 作为 AiEditor 的自定义 AI 服务（不暴露密钥） */
function createAigcService(): AiService {
  return {
    async generate(
      request: AiGenerateRequest,
      context: AiEditorContext,
    ): Promise<AiGenerateResult> {
      const segments: string[] = []
      if (request.instructions?.trim()) {
        segments.push(`要求：${request.instructions.trim()}`)
      }
      if (request.scope === 'selection' && context.selectedText.trim()) {
        segments.push(`选中内容：\n${context.selectedText.trim()}`)
      } else if (request.scope === 'document' && context.text.trim()) {
        segments.push(`当前文档内容：\n${context.text.trim()}`)
      }
      segments.push(`指令：${request.prompt.trim()}`)

      const text = await aiRequest<string>('/chat/text', {
        method: 'POST',
        body: segments.join('\n\n'),
        signal: request.signal,
      })
      const output = typeof text === 'string' ? text : String(text ?? '')
      request.onChunk?.(output)
      return { text: output }
    },
  }
}

onMounted(() => {
  if (!containerRef.value) return
  editorInstance = new AiEditor({
    element: containerRef.value,
    locale: 'zh-CN',
    theme: 'light',
    editable: props.editable,
    placeholder: props.placeholder,
    content: props.modelValue || '',
    toolbar: {
      style: 'compact',
      size: 'small',
      overflow: 'wrap',
    },
    ai: props.enableAi ? createAigcService() : undefined,
    aiChat: props.enableAi ? undefined : false,
    onUpdate: () => {
      if (!editorInstance) return
      const next = normalizeHtml(editorInstance)
      if (next !== lastSyncedHtml) {
        lastSyncedHtml = next
        emit('update:modelValue', next)
      }
    },
    onBlur: () => {
      emit('blur')
    },
  })
})

watch(
  () => props.modelValue,
  (next) => {
    const incoming = next ?? ''
    if (!editorInstance || incoming === lastSyncedHtml) return
    lastSyncedHtml = incoming
    editorInstance.setContent(incoming, false)
  },
)

watch(
  () => props.editable,
  (editable) => {
    editorInstance?.setEditable(editable)
  },
)

onBeforeUnmount(() => {
  editorInstance?.destroy()
  editorInstance = null
})
</script>

<template>
  <div class="rich-text-editor" :style="{ '--editor-min-height': `${minHeight}px` }">
    <div ref="containerRef" class="rich-text-editor__host" />
  </div>
</template>

<style scoped lang="scss">
.rich-text-editor {
  width: 100%;
  border-radius: 4px;
  overflow: hidden;
}

.rich-text-editor__host :deep(.aie-container),
.rich-text-editor__host :deep(.aie-editor) {
  min-height: var(--editor-min-height, 200px);
}

.rich-text-editor__host :deep(.ProseMirror) {
  min-height: calc(var(--editor-min-height, 200px) - 56px);
}
</style>
