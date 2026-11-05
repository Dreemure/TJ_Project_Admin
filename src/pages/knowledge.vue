<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { aiRequest } from '@/api/aigc'
const documents = ref<{ id: string; text: string }[]>([]),
  text = ref(''),
  busy = ref(false),
  error = ref('')
async function load() {
  documents.value = await aiRequest('/embedding')
}
function fail(e: unknown) {
  error.value = e instanceof Error ? e.message : '操作失败'
}
async function add() {
  busy.value = true
  error.value = ''
  try {
    await aiRequest('/embedding', { method: 'POST', body: JSON.stringify([text.value]) })
    text.value = ''
    await load()
  } catch (e) {
    fail(e)
  } finally {
    busy.value = false
  }
}
async function remove(id: string) {
  if (!window.confirm('删除这条资料？')) return
  try {
    await aiRequest('/embedding/' + id, { method: 'DELETE' })
    await load()
  } catch (e) {
    fail(e)
  }
}
onMounted(() => load().catch(fail))
</script>
<template>
  <main class="knowledge">
    <h1>学习助手知识库</h1>
    <p>添加课程说明、常见问题等学习资料，助手会检索相关内容回答。</p>
    <form @submit.prevent="add">
      <textarea
        v-model="text"
        maxlength="4000"
        aria-label="知识库资料"
        placeholder="输入资料，最多 4000 字"
      /><button :disabled="busy || !text.trim()">{{ busy ? '正在保存…' : '添加资料' }}</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="!documents.length">暂无资料</p>
    <article v-for="doc in documents" :key="doc.id">
      <p>{{ doc.text }}</p>
      <button @click="remove(doc.id)">删除</button>
    </article>
  </main>
</template>
<style scoped>
.knowledge {
  padding: 24px;
  max-width: 1000px;
}
textarea {
  width: 100%;
  min-height: 140px;
  padding: 12px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
}
button {
  padding: 8px 16px;
  margin: 12px 0;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}
article {
  border-top: 1px solid #e5e7eb;
  padding: 16px 0;
}
article p {
  white-space: pre-wrap;
}
p[role='alert'] {
  color: #c22;
}
</style>
