<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { aiRequest } from '@/api/aigc'

interface KnowledgeDocument {
  id: string
  title: string
  source: string
  text: string
  version: number
  status: 'draft' | 'published'
  publishedVersion?: number
}

interface UsageRow {
  day: string
  operation: string
  model: string
  result: string
  calls: number
  inputTokens: number
  outputTokens: number
  usageReports: number
  estimatedCny?: number | string
}

const documents = ref<KnowledgeDocument[]>([])
const usage = ref<UsageRow[]>([])
const reports = ref<{ messageId: string; excerpt: string; updatedAt: number }[]>([])
const editing = ref<KnowledgeDocument>()
const title = ref('')
const source = ref('')
const text = ref('')
const offset = ref(0)
const busy = ref(false)
const error = ref('')
const statsError = ref('')
const pageSize = 20

async function load(page = offset.value) {
  documents.value = await aiRequest('/embedding/documents?offset=' + page)
  offset.value = page
}

function edit(doc?: KnowledgeDocument) {
  editing.value = doc
  title.value = doc?.title ?? ''
  source.value = doc?.source ?? ''
  text.value = doc?.text ?? ''
}

async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (e) {
    error.value = e instanceof Error ? e.message : '操作失败'
  } finally {
    busy.value = false
  }
}

async function save() {
  await run(async () => {
    const doc = editing.value
    await aiRequest('/embedding/documents' + (doc ? '/' + doc.id : ''), {
      method: doc ? 'PUT' : 'POST',
      body: JSON.stringify({
        title: title.value,
        source: source.value,
        text: text.value,
        version: doc?.version ?? 0,
      }),
    })
    edit()
    await load(0)
  })
}

async function publish(doc: KnowledgeDocument) {
  await run(async () => {
    await aiRequest('/embedding/documents/' + doc.id + '/publish?version=' + doc.version, {
      method: 'POST',
    })
    if (editing.value?.id === doc.id) edit()
    await load()
  })
}

async function remove(doc: KnowledgeDocument) {
  if (!window.confirm('删除这条资料？')) return
  await run(async () => {
    await aiRequest('/embedding/' + doc.id, { method: 'DELETE' })
    if (editing.value?.id === doc.id) edit()
    await load(documents.value.length === 1 ? Math.max(0, offset.value - pageSize) : offset.value)
  })
}

async function loadStats() {
  statsError.value = ''
  try {
    const [nextUsage, nextReports] = await Promise.all([
      aiRequest<UsageRow[]>('/usage/summary'),
      aiRequest<typeof reports.value>('/usage/reports'),
    ])
    usage.value = nextUsage
    reports.value = nextReports
  } catch (e) {
    statsError.value = e instanceof Error ? e.message : '统计加载失败'
  }
}

onMounted(() => void run(() => load()))
</script>

<template>
  <main class="knowledge">
    <h1>学习助手知识库</h1>
    <p>先保存草稿，检查内容后再发布。新版本发布前，学习助手继续使用上一版。</p>
    <form @submit.prevent="save">
      <label>标题 <input v-model="title" maxlength="120" required /></label>
      <label>来源 <input v-model="source" maxlength="300" placeholder="资料名称或网址" /></label>
      <textarea v-model="text" maxlength="4000" aria-label="知识库资料" required />
      <button :disabled="busy || !title.trim() || !text.trim()">保存草稿</button>
      <button v-if="editing" type="button" :disabled="busy" @click="edit()">取消编辑</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="!busy && !documents.length">这一页没有资料。</p>
    <article v-for="doc in documents" :key="doc.id">
      <strong
        >{{ doc.title }} · 第 {{ doc.version }} 版 ·
        {{ doc.status === 'published' ? '已发布' : '草稿' }}</strong
      >
      <p v-if="doc.status === 'draft' && doc.publishedVersion">
        正在使用第 {{ doc.publishedVersion }} 版
      </p>
      <p v-if="doc.source">{{ doc.source }}</p>
      <p>{{ doc.text }}</p>
      <button :disabled="busy" @click="edit(doc)">编辑</button>
      <button :disabled="busy" @click="publish(doc)">
        {{ doc.status === 'published' ? '重建向量' : '审核并发布' }}
      </button>
      <button :disabled="busy" @click="remove(doc)">删除</button>
    </article>
    <button :disabled="busy || offset === 0" @click="run(() => load(offset - pageSize))">
      上一页
    </button>
    <button
      :disabled="busy || documents.length < pageSize"
      @click="run(() => load(offset + pageSize))"
    >
      下一页
    </button>
    <h2>调用统计和举报</h2>
    <button @click="loadStats">加载最近七天用量和举报</button>
    <p v-if="statsError" role="alert">{{ statsError }}</p>
    <table v-if="usage.length">
      <thead>
        <tr>
          <th>日期（UTC）</th>
          <th>操作</th>
          <th>模型</th>
          <th>结果</th>
          <th>次数</th>
          <th>输入 Token</th>
          <th>输出 Token</th>
          <th>有用量回报的次数</th>
          <th>已统计费用（估算）</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in usage" :key="[row.day, row.operation, row.model, row.result].join(':')">
          <td>{{ row.day }}</td>
          <td>{{ row.operation }}</td>
          <td>{{ row.model }}</td>
          <td>{{ row.result }}</td>
          <td>{{ row.calls }}</td>
          <td>{{ row.inputTokens }}</td>
          <td>{{ row.outputTokens }}</td>
          <td>{{ row.usageReports }}</td>
          <td>{{ row.estimatedCny == null ? '—' : '¥' + row.estimatedCny }}</td>
        </tr>
      </tbody>
    </table>
    <article v-for="report in reports" :key="report.messageId">
      <strong>用户举报的回复</strong>
      <p>{{ report.excerpt }}</p>
    </article>
  </main>
</template>

<style scoped>
.knowledge {
  padding: 24px;
  max-width: 1100px;
}
form label {
  display: block;
  margin: 8px 0;
}
input,
textarea {
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 8px;
}
textarea {
  display: block;
  width: 100%;
  min-height: 140px;
}
button {
  padding: 8px 16px;
  margin: 8px 8px 8px 0;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}
article {
  border-top: 1px solid #e5e7eb;
  padding: 16px 0;
}
article p {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
p[role='alert'] {
  color: #b91c1c;
}
th,
td {
  padding: 6px;
  text-align: left;
}
</style>
