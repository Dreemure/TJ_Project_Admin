<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox, type InputInstance } from 'element-plus'

import { aiRequest } from '@/api/aigc'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import { formatDateTime } from '@/utils/datetime'

definePage({ meta: { title: '助手知识库' } })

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

interface Report {
  messageId: string
  excerpt: string
  updatedAt: number
}

const documents = ref<KnowledgeDocument[]>([])
const usage = ref<UsageRow[]>([])
const reports = ref<Report[]>([])
const editing = ref<KnowledgeDocument>()
const editorTitle = ref<InputInstance>()
const title = ref('')
const source = ref('')
const text = ref('')
const offset = ref(0)
const busy = ref(false)
const error = ref('')
const statsLoading = ref(false)
const usageError = ref('')
const reportsError = ref('')
const pageSize = 20
const canSave = computed(
  () => !busy.value && title.value.trim().length > 0 && text.value.trim().length > 0,
)
const currentPage = computed(() => offset.value / pageSize + 1)
const canGoBack = computed(() => offset.value > 0)
const canGoForward = computed(() => documents.value.length >= pageSize)

function requestError(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback
}

async function load(page = offset.value) {
  documents.value = await aiRequest('/embedding/documents?offset=' + page)
  offset.value = page
}

function edit(doc?: KnowledgeDocument) {
  editing.value = doc
  title.value = doc?.title ?? ''
  source.value = doc?.source ?? ''
  text.value = doc?.text ?? ''
  if (doc) void nextTick(() => editorTitle.value?.focus())
}

async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (e) {
    error.value = requestError(e, '操作失败')
  } finally {
    busy.value = false
  }
}

async function save() {
  if (!canSave.value) return
  await run(async () => {
    const doc = editing.value
    const path = doc ? `/embedding/documents/${doc.id}` : '/embedding/documents'
    await aiRequest(path, {
      method: doc ? 'PUT' : 'POST',
      body: JSON.stringify({
        title: title.value,
        source: source.value,
        text: text.value,
        version: doc?.version ?? 0,
      }),
    })
    edit()
    ElMessage.success('草稿已保存')
    await load(0)
  })
}

async function publish(doc: KnowledgeDocument) {
  await run(async () => {
    await aiRequest('/embedding/documents/' + doc.id + '/publish?version=' + doc.version, {
      method: 'POST',
    })
    if (editing.value?.id === doc.id) edit()
    ElMessage.success(doc.status === 'published' ? '向量已重建' : '资料已发布')
    await load()
  })
}

async function remove(doc: KnowledgeDocument) {
  try {
    await ElMessageBox.confirm('确定删除《' + doc.title + '》？', '删除资料', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }

  await run(async () => {
    await aiRequest('/embedding/' + doc.id, { method: 'DELETE' })
    if (editing.value?.id === doc.id) edit()
    ElMessage.success('资料已删除')
    const lastItemOnPage = documents.value.length === 1
    const nextOffset = lastItemOnPage ? Math.max(0, offset.value - pageSize) : offset.value
    await load(nextOffset)
  })
}

async function loadStats() {
  if (statsLoading.value) return
  statsLoading.value = true
  usageError.value = ''
  reportsError.value = ''
  try {
    const [nextUsage, nextReports] = await Promise.allSettled([
      aiRequest<UsageRow[]>('/usage/summary'),
      aiRequest<Report[]>('/usage/reports'),
    ])
    if (nextUsage.status === 'fulfilled') {
      usage.value = nextUsage.value
    } else {
      usageError.value = requestError(nextUsage.reason, '调用统计加载失败')
    }

    if (nextReports.status === 'fulfilled') {
      reports.value = nextReports.value
    } else {
      reportsError.value = requestError(nextReports.reason, '举报列表加载失败')
    }
  } finally {
    statsLoading.value = false
  }
}

onMounted(() => {
  void run(() => load())
  void loadStats()
})
</script>

<template>
  <main class="knowledge mx-auto grid w-full max-w-1560px gap-18px">
    <header class="knowledge-heading grid gap-6px">
      <h1>学习助手知识库</h1>
      <p>保存的草稿经审核发布后生效。发布前，学习助手继续使用上一版资料。</p>
    </header>

    <el-alert v-if="error" :title="error" type="error" show-icon :closable="false" />

    <div class="knowledge-grid grid items-start gap-16px">
      <section
        class="knowledge-panel min-w-0 rounded-10px bg-white"
        aria-labelledby="knowledge-editor-title"
      >
        <header
          class="panel-heading mb-16px flex flex-wrap items-center justify-between gap-x-12px gap-y-8px"
        >
          <h2 id="knowledge-editor-title">{{ editing ? '编辑资料' : '新增资料' }}</h2>
          <el-tag v-if="editing" type="info" effect="plain">第 {{ editing.version }} 版</el-tag>
        </header>

        <form class="grid min-w-0 grid-cols-1 gap-16px" @submit.prevent="save">
          <div class="knowledge-fields grid gap-12px">
            <label class="knowledge-field grid min-w-0 gap-6px text-14px text-ink">
              <span>标题</span>
              <el-input
                ref="editorTitle"
                v-model="title"
                maxlength="120"
                aria-label="标题"
                placeholder="输入资料标题"
                required
                :disabled="busy"
              />
            </label>
            <label class="knowledge-field grid min-w-0 gap-6px text-14px text-ink">
              <span>来源 <small>选填</small></span>
              <el-input
                v-model="source"
                maxlength="300"
                aria-label="来源"
                placeholder="资料名称或网址"
                :disabled="busy"
              />
            </label>
          </div>

          <label class="knowledge-field grid min-w-0 gap-6px text-14px text-ink">
            <span>正文</span>
            <el-input
              v-model="text"
              type="textarea"
              aria-label="正文"
              placeholder="输入学习助手可引用的资料正文"
              :autosize="{ minRows: 7, maxRows: 12 }"
              resize="none"
              maxlength="4000"
              show-word-limit
              required
              :disabled="busy"
            />
          </label>

          <footer class="editor-actions flex flex-wrap justify-end gap-8px">
            <el-button v-if="editing" :disabled="busy" @click="edit()">取消编辑</el-button>
            <el-button type="primary" native-type="submit" :disabled="!canSave">保存草稿</el-button>
          </footer>
        </form>
      </section>

      <section
        class="knowledge-panel min-w-0 rounded-10px bg-white"
        aria-labelledby="knowledge-documents-title"
      >
        <header
          class="panel-heading mb-16px flex flex-wrap items-center justify-between gap-x-12px gap-y-8px"
        >
          <h2 id="knowledge-documents-title">资料列表</h2>
          <el-button :loading="busy" @click="run(() => load())">刷新资料</el-button>
        </header>

        <SkeletonBlock
          v-if="busy && !documents.length"
          variant="card"
          :rows="4"
          :column-count="1"
        />
        <el-empty v-else-if="!documents.length && !error" description="暂无资料" :image-size="68" />
        <ul v-else-if="documents.length" class="m-0 list-none p-0">
          <li v-for="doc in documents" :key="doc.id" class="document-row grid gap-8px py-14px">
            <div
              class="document-heading flex flex-wrap items-center justify-between gap-x-12px gap-y-8px"
            >
              <h3>{{ doc.title }}</h3>
              <el-tag :type="doc.status === 'published' ? 'success' : 'info'" effect="plain">
                {{ doc.status === 'published' ? '已发布' : '草稿' }}
              </el-tag>
            </div>
            <p class="document-meta">
              第 {{ doc.version }} 版
              <template v-if="doc.status === 'draft' && doc.publishedVersion">
                · 正在使用第 {{ doc.publishedVersion }} 版
              </template>
            </p>
            <p v-if="doc.source" class="document-source">{{ doc.source }}</p>
            <details class="document-body">
              <summary>查看正文</summary>
              <p>{{ doc.text }}</p>
            </details>
            <footer class="document-actions flex flex-wrap items-center gap-8px">
              <el-button size="small" :disabled="busy" @click="edit(doc)">编辑</el-button>
              <el-button size="small" type="primary" plain :disabled="busy" @click="publish(doc)">
                {{ doc.status === 'published' ? '重建向量' : '审核并发布' }}
              </el-button>
              <el-button size="small" type="danger" text :disabled="busy" @click="remove(doc)">
                删除
              </el-button>
            </footer>
          </li>
        </ul>
        <nav
          v-if="canGoBack || canGoForward"
          class="document-pagination flex flex-wrap items-center justify-end gap-8px pt-12px"
          aria-label="资料分页"
        >
          <el-button :disabled="busy || !canGoBack" @click="run(() => load(offset - pageSize))">
            上一页
          </el-button>
          <span>第 {{ currentPage }} 页</span>
          <el-button :disabled="busy || !canGoForward" @click="run(() => load(offset + pageSize))">
            下一页
          </el-button>
        </nav>
      </section>
    </div>

    <section
      class="knowledge-panel min-w-0 rounded-10px bg-white"
      aria-labelledby="knowledge-monitor-title"
    >
      <header
        class="panel-heading mb-16px flex flex-wrap items-center justify-between gap-x-12px gap-y-8px"
      >
        <h2 id="knowledge-monitor-title">调用统计和举报</h2>
        <el-button :loading="statsLoading" @click="loadStats">刷新统计</el-button>
      </header>

      <div class="knowledge-monitor grid gap-16px">
        <section
          class="monitor-section grid min-w-0 content-start gap-10px"
          aria-labelledby="knowledge-usage-title"
        >
          <h3 id="knowledge-usage-title">近 7 天调用</h3>
          <el-alert v-if="usageError" :title="usageError" type="error" :closable="false" />
          <div v-if="usage.length" class="usage-scroll overflow-x-auto rounded-6px">
            <table
              class="usage-table w-full min-w-44rem border-collapse text-13px"
              aria-labelledby="knowledge-usage-title"
            >
              <thead>
                <tr>
                  <th scope="col">日期（UTC）</th>
                  <th scope="col">操作</th>
                  <th scope="col">模型</th>
                  <th scope="col">结果</th>
                  <th scope="col">次数</th>
                  <th scope="col">输入 Token</th>
                  <th scope="col">输出 Token</th>
                  <th scope="col">用量回报</th>
                  <th scope="col">估算费用</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in usage"
                  :key="[row.day, row.operation, row.model, row.result].join(':')"
                >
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
          </div>
          <p v-else-if="!usageError" class="knowledge-state" role="status">
            {{ statsLoading ? '正在加载调用统计…' : '近 7 天暂无调用记录' }}
          </p>
        </section>

        <section
          class="monitor-section grid min-w-0 content-start gap-10px"
          aria-labelledby="knowledge-reports-title"
        >
          <h3 id="knowledge-reports-title">用户举报</h3>
          <el-alert v-if="reportsError" :title="reportsError" type="error" :closable="false" />
          <ul v-if="reports.length" class="report-list m-0 list-none p-0">
            <li v-for="report in reports" :key="report.messageId" class="grid gap-8px py-14px">
              <time>{{ formatDateTime(report.updatedAt) }}</time>
              <p>{{ report.excerpt }}</p>
            </li>
          </ul>
          <p v-else-if="!reportsError" class="knowledge-state" role="status">
            {{ statsLoading ? '正在加载举报…' : '暂无举报' }}
          </p>
        </section>
      </div>
    </section>
  </main>
</template>

<style lang="scss" scoped>
.knowledge {
  padding: clamp(14px, 2vw, 28px);
}

.knowledge-heading h1 {
  color: var(--color-font1);
  font-size: clamp(21px, 2.2vw, 26px);
  font-weight: 650;
  line-height: 1.35;
}

.knowledge-heading p {
  color: var(--color-font2);
  font-size: 14px;
  line-height: 1.6;
}

.knowledge-grid {
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
}

.knowledge-panel {
  padding: clamp(14px, 1.8vw, 22px);
  border: 1px solid var(--color-background2);
}

.panel-heading h2 {
  color: var(--color-font1);
  font-size: 17px;
  font-weight: 650;
}

.knowledge-fields {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.knowledge-field small,
.document-meta,
.document-source {
  color: var(--color-font2);
  font-size: 13px;
}

.knowledge-field :deep(textarea) {
  line-height: 1.65;
}

.editor-actions :deep(.el-button.is-disabled) {
  opacity: 0.65;
}

.document-row,
.report-list li {
  overflow-wrap: anywhere;
}

.document-row + .document-row,
.report-list li + li {
  border-top: 1px solid var(--color-background2);
}

.document-heading h3,
.monitor-section h3 {
  color: var(--color-font1);
  font-size: 15px;
  font-weight: 600;
}

.document-body summary {
  width: fit-content;
  color: var(--color-main);
  cursor: pointer;
}

.document-body p,
.report-list p {
  margin: 6px 0 0;
  color: var(--color-font1);
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.document-actions :deep(.el-button + .el-button),
.editor-actions :deep(.el-button + .el-button),
.document-pagination :deep(.el-button + .el-button) {
  margin-left: 0;
}

.knowledge-monitor {
  grid-template-columns: minmax(0, 3fr) minmax(200px, 1fr);
}

.knowledge-state {
  padding: 18px 12px;
  border-radius: 6px;
  background: var(--color-background5);
  color: var(--color-font2);
  text-align: center;
}

.usage-scroll {
  border: 1px solid var(--color-background2);
}

.usage-table th,
.usage-table td {
  padding: 9px 10px;
  text-align: left;
  white-space: nowrap;
}

.usage-table th {
  color: var(--color-font1);
  background: var(--color-background5);
  font-weight: 600;
}

.usage-table td {
  border-top: 1px solid var(--color-background2);
}

.report-list time {
  color: var(--color-font2);
  font-size: 12px;
}

@media (max-width: 1080px) {
  .knowledge-grid,
  .knowledge-monitor {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 520px) {
  .knowledge {
    padding: 8px;
  }

  .knowledge-panel {
    padding: 10px;
  }

  .panel-heading :deep(.el-button) {
    max-width: 100%;
    padding-inline: 8px;
  }

  .knowledge-fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
