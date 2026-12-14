<script setup lang="ts">
/**
 * 媒资管理（迁移自 `tj-admin/src/pages/curriculum/media/index.vue`）。
 *
 * 数据源：`GET /media/v2/medias`（`MediaQuery{name,pageNo,pageSize,sortBy,isAsc}` → `PageDTO<MediaVO>`）。
 *
 * 页面结构与老项目一致：查询卡片（只有「视频名称」）+「已上传 / 上传中」两个页签 +
 * 已上传表格（服务端分页）/ 上传中队列（客户端分页）+ 预览弹层 + 上传结束汇总弹层。
 *
 * 与老项目的差异（都是有意的，接口层说明见 `@/api/media` 顶部）：
 *   1. **上传不再走腾讯云点播 SDK**：`vod-js-sdk-v6` 不是本项目的依赖，规范也禁止新增依赖，
 *      所以改成 `el-upload` 自定义 `http-request` → `POST /media/v2/files` 传文件 →
 *      `POST /media/v2/medias` 登记媒资。上传签名的接口（`GET /media/v2/medias/signature/upload`）
 *      后端是有的，但没有 SDK 能消费它，因此队列只能「取消」（真实 abort 传输），
 *      不能像老项目那样暂停后续传（那是点播 SDK 的分片续传能力）；
 *   2. 老项目 `/video/:id` 路由指向的 `pages/curriculum/media/video.vue` 是 **0 字节空文件**，
 *      本项目**不建该路由**，预览改成页面内的弹层（`components/PreviewDialog.vue`）；
 *   3. 老项目「上传中」列表的「选择」列与「批量暂停 / 批量删除」按钮是死代码
 *      （`@selection-change` 挂在列上被 Vue 忽略、按钮被注释），不迁移。
 */
import { computed, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { UploadRawFile, UploadRequestOptions } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import {
  getMediaPage,
  saveMedia,
  uploadFile,
  type FileDTO,
  type MediaQuery,
  type MediaVO,
} from '@/api/media'
import { unwrapData, sameId, type Id, type PageDTO } from '@/api/types'
import type { SkeletonColumn } from '@/components/skeleton'

import PreviewDialog from './components/PreviewDialog.vue'
import SearchForm from './components/SearchForm.vue'
import TableList from './components/TableList.vue'
import UploadCenter from './components/UploadCenter.vue'
import UploadResultDialog from './components/UploadResultDialog.vue'
import type { MediaUploadTask } from './components/types'

definePage({ meta: { title: '媒资管理' } })

/**
 * 表格列宽（首屏骨架与真实表格共用，说明见 `order/index.vue` 的同一段注释）。
 * 顺序与 `components/TableList.vue` 一一对应：序号 / 视频名称 / 大小（MB）/ 视频时长 /
 * 上传人 / 当前引用次数 / 上传时间 / 操作。
 */
const COLUMNS: SkeletonColumn[] = [
  { width: 55 },
  { width: 80 },
  { minWidth: 260 },
  { minWidth: 120 },
  { minWidth: 120 },
  { minWidth: 140 },
  { minWidth: 140 },
  { minWidth: 180 },
  { width: 140 },
]

// ============================================================
//  列表
// ============================================================

const activeName = ref<'first' | 'second'>('first')

/**
 * 查询条件，字段名与后端 `MediaQuery` 完全一致。
 * `sortBy` / `isAsc` 是老项目就有的默认值（按 id 倒序），它们属于 `PageQuery`，后端认这两个字段。
 */
const query = reactive<MediaQuery>({ pageNo: 1, pageSize: 10, sortBy: 'id', isAsc: false })

/** 是否点过搜索：只影响空状态文案（老项目 `isSearch`） */
const searched = ref(false)

/** 请求是否失败：后端没起时不能把「一条数据也没有～」当成真实结果 */
const loadFailed = ref(false)

const {
  data,
  loading,
  run: loadMedia,
} = useRequest(() => getMediaPage({ ...query }), {
  // ⚠️ 泛型必须显式写：交给 TNB 推断会退化成 `{}`（见 docs/migration-conventions.md §4）
  formatResult: unwrapData<PageDTO<MediaVO>>,
  // ⚠️ 这里**不能**再传 `initialData`：vue-hooks-plus 2.4.3 的「formatResult + initialData」那个重载里
  //    `initialData` 被声明成**原始**响应类型（`ApiResponse<...>`）而不是格式化后的类型，
  //    两个选项同时给会一个重载都匹配不上（TS2769）；列表用 `?? []` 兜底即可。
  onSuccess: () => {
    loadFailed.value = false
  },
  onError: () => {
    // 错误提示由响应拦截器统一负责，这里只保证页面不白屏
    loadFailed.value = true
  },
})

const rows = computed(() => data.value?.list ?? [])
const total = computed(() => Number(data.value?.total ?? 0))

/** 空状态文案：老项目按「搜索过 / 没搜索过」给两套提示语，失败时再单独说明 */
const emptyText = computed(() => {
  if (loadFailed.value) return '数据加载失败，请检查后端服务是否已启动'
  return searched.value ? '要不换个字试试～' : '一条数据也没有～'
})

function handleSearch(): void {
  searched.value = true
  query.pageNo = 1
  void loadMedia()
}

function handleReset(): void {
  query.name = undefined
  query.sortBy = 'id'
  query.isAsc = false
  query.pageNo = 1
  searched.value = false
  void loadMedia()
}

function handlePageChange(pageNo: number): void {
  query.pageNo = pageNo
  void loadMedia()
}

function handleSizeChange(pageSize: number): void {
  query.pageSize = pageSize
  query.pageNo = 1
  void loadMedia()
}

/**
 * 排序：老项目「当前引用次数」「上传时间」两列写了 `sortable="custom"`，但 handler 只 `console.log`，
 * 排序并没有发给后端；后端 `PageQuery` 本来就支持 `sortBy` / `isAsc`，这里补上。
 * 取消排序（order 为 null）时回到老项目的默认值：id 倒序。
 */
function handleSortChange(payload: { prop?: string | null; order?: string | null }): void {
  if (!payload.prop || !payload.order) {
    query.sortBy = 'id'
    query.isAsc = false
  } else {
    query.sortBy = payload.prop
    query.isAsc = payload.order === 'ascending'
  }
  query.pageNo = 1
  void loadMedia()
}

/** 切回「已上传」时重新取数（老项目 tab 的 `handleClick` 就是这么做的） */
function handleTabChange(name: string | number): void {
  if (name === 'first') void loadMedia()
}

// ============================================================
//  预览（老项目是挂在表格行上的 Preview 弹层，这里由页面统一持有）
// ============================================================

const previewVisible = ref(false)
const previewRow = ref<MediaVO | null>(null)

/** 表格只把 id 传出来，行数据在页面自己的列表里找（雪花号必须用 `sameId` 比较，不能 `===`） */
function handlePreview(id: Id): void {
  previewRow.value = rows.value.find((item) => sameId(item.id, id)) ?? null
  previewVisible.value = true
}

// ============================================================
//  上传
// ============================================================

/** 「上传中」队列：老项目由点播 SDK 的回调驱动，这里由 `http-request` 与上传进度自己维护 */
const tasks = ref<MediaUploadTask[]>([])
/** uid → 取消函数：el-upload 只认自己发起的 XHR，取消要靠上传时拿到的句柄 */
const aborters = new Map<number, () => void>()
/** uid → 原始文件：失败后「重新上传」还要用它（`:show-file-list="false"` 只是隐藏列表，文件对象没丢） */
const rawFiles = new Map<number, UploadRawFile>()
/** 本批上传的成功 / 失败数，收尾时弹汇总（老项目写死了 0 个失败） */
const successCount = ref(0)
const failedCount = ref(0)
const resultVisible = ref(false)

/**
 * 上传前校验：格式与大小都照老项目口径（mp4 / mpg / vob，且小于 2G），提示文案也保持一致。
 * 老项目这里把「超过 2G」的提示写成了 `type: 'success'`（拒绝上传却弹成功样式），这里改成 warning。
 */
function handleBeforeUpload(rawFile: UploadRawFile): boolean {
  const extension = rawFile.name.slice(rawFile.name.lastIndexOf('.') + 1).toLowerCase()
  if (!['mp4', 'mpg', 'vob'].includes(extension)) {
    ElMessage.error('仅支持上传mp4格式的文件!')
    return false
  }
  if (rawFile.size / 1024 / 1024 >= 2048) {
    ElMessage.warning('上传视频大小不能超过2G!')
    return false
  }
  return true
}

/** el-upload 的自定义上传：入队后交给 `runUploadTask`，返回 Promise 让 el-upload 知道这次请求的状态 */
function handleUploadRequest(options: UploadRequestOptions): Promise<unknown> {
  const raw = options.file
  const task: MediaUploadTask = {
    uid: raw.uid,
    name: raw.name,
    size: raw.size,
    percent: 0,
    status: 'uploading',
  }
  tasks.value.push(task)
  rawFiles.set(raw.uid, raw)
  // 一选文件就切到「上传中」（老项目在 handleChange 里也是这么切的）
  activeName.value = 'second'
  return runUploadTask(task, raw)
}

/**
 * 这一行是不是被用户取消了。
 *
 * 单独抽一个函数是为了绕开 TS 的控制流收窄：`runUploadTask` 里刚给 `task.status` 赋了 'uploading'，
 * 后面再写 `task.status === 'canceled'` 会被判成"两个类型没有交集"（其实是被 await 期间的回调改掉的）。
 */
function isCanceled(task: MediaUploadTask): boolean {
  return task.status === 'canceled'
}

/** 上传一条：`POST /media/v2/files` 拿文件信息 → `POST /media/v2/medias` 登记成媒资 */
async function runUploadTask(task: MediaUploadTask, raw: UploadRawFile): Promise<void> {
  task.status = 'uploading'
  task.percent = 0
  task.error = undefined

  let uploaded: FileDTO
  try {
    const handle = uploadFile(raw, (percent) => {
      task.percent = percent
    })
    aborters.set(task.uid, handle.abort)
    uploaded = await handle.promise
  } catch (error) {
    // 用户点了「取消」：静默收尾，不弹任何提示
    if (isCanceled(task)) return
    task.status = 'error'
    task.error = error instanceof Error ? error.message : '上传失败'
    failedCount.value += 1
    // 这条链路没走 axios 拦截器（见 `@/api/media` 注释），错误提示必须自己来
    ElMessage.error(task.error)
    finishIfIdle()
    return
  } finally {
    aborters.delete(task.uid)
  }

  if (isCanceled(task)) return

  if (!uploaded.path) {
    task.status = 'error'
    task.error = '上传接口没有返回文件地址（FileDTO.path）'
    failedCount.value += 1
    ElMessage.error(task.error)
    finishIfIdle()
    return
  }

  // 登记媒资：这一步走共享 axios 实例，失败提示由响应拦截器负责，这里只改任务状态
  task.status = 'saving'
  task.percent = 100
  try {
    await saveMedia({ fileId: String(uploaded.id), mediaUrl: uploaded.path, filename: task.name })
  } catch {
    task.status = 'error'
    task.error = '媒资登记失败'
    failedCount.value += 1
    finishIfIdle()
    return
  }

  successCount.value += 1
  // 成功的行从队列里摘掉（老项目上传完也是直接 splice），失败 / 取消的行留着让用户重试或删掉
  removeTask(task.uid)
  void loadMedia()
  finishIfIdle()
}

/** 从队列里摘掉一行：若仍在传输则先真实 abort，再清理句柄与原始文件 */
function removeTask(uid: number): void {
  const task = tasks.value.find((item) => item.uid === uid)
  if (task && task.status === 'uploading') {
    task.status = 'canceled'
    aborters.get(uid)?.()
  }
  tasks.value = tasks.value.filter((item) => item.uid !== uid)
  aborters.delete(uid)
  rawFiles.delete(uid)
}

/**
 * 取消上传：确认框文案与老项目一致（「此操作将取消上传视频，是否继续？」）。
 * 真实 abort 正在飞的 XHR，并保留在队列中标为「已取消」，方便后续重试或移出。
 */
async function handleCancel(uid: number): Promise<void> {
  const task = tasks.value.find((item) => item.uid === uid)
  if (!task || task.status !== 'uploading') return

  try {
    await ElMessageBox.confirm('此操作将取消上传视频，是否继续？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    // 用户点了「取消」，什么都不做
    return
  }

  // 先改状态再 abort：请求被中断后 runUploadTask 的 catch 靠这个状态判断"是用户取消"而不弹错误
  task.status = 'canceled'
  aborters.get(uid)?.()
  aborters.delete(uid)
}

/** 批量取消选中的上传中任务 */
async function handleBatchCancel(uids: number[]): Promise<void> {
  const targets = tasks.value.filter(
    (item) => uids.includes(item.uid) && item.status === 'uploading',
  )
  if (targets.length === 0) return

  try {
    await ElMessageBox.confirm(
      `此操作将取消选中的 ${targets.length} 个上传中视频，是否继续？`,
      '提示',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning',
      },
    )
  } catch {
    return
  }

  for (const task of targets) {
    task.status = 'canceled'
    aborters.get(task.uid)?.()
    aborters.delete(task.uid)
  }
}

/** 失败 / 已取消的行重新上传：没有点播 SDK 就没有续传，只能整个文件重传 */
function handleRetry(uid: number): void {
  const task = tasks.value.find((item) => item.uid === uid)
  const raw = rawFiles.get(uid)
  if (!task || !raw) return
  if (task.status === 'uploading' || task.status === 'saving') return
  void runUploadTask(task, raw)
}

/** 批量重试选中的失败/已取消任务 */
function handleBatchRetry(uids: number[]): void {
  for (const uid of uids) {
    handleRetry(uid)
  }
}

/** 批量移出队列（若包含上传中任务先确认并 abort） */
async function handleBatchRemove(uids: number[]): Promise<void> {
  if (uids.length === 0) return
  const uploadingCount = tasks.value.filter(
    (item) => uids.includes(item.uid) && item.status === 'uploading',
  ).length
  if (uploadingCount > 0) {
    try {
      await ElMessageBox.confirm(
        `所选项中包含 ${uploadingCount} 个正在上传的视频，删除将中断上传，是否继续？`,
        '提示',
        {
          confirmButtonText: '确定',
          cancelButtonText: '取消',
          type: 'warning',
        },
      )
    } catch {
      return
    }
  }
  for (const uid of uids) {
    removeTask(uid)
  }
}

/** 重试全部失败/已取消的任务 */
function handleRetryAllFailed(): void {
  const retryUids = tasks.value
    .filter((item) => item.status === 'error' || item.status === 'canceled')
    .map((item) => item.uid)
  handleBatchRetry(retryUids)
}

/** 清空队列里所有失败/已取消的任务 */
function handleClearInactive(): void {
  const inactiveUids = tasks.value
    .filter((item) => item.status === 'error' || item.status === 'canceled')
    .map((item) => item.uid)
  for (const uid of inactiveUids) {
    removeTask(uid)
  }
}

/** 一批上传结束（队列里没有正在传输 / 登记的行）时弹汇总；老项目是"队列空了才弹"，会被失败行卡住 */
function finishIfIdle(): void {
  if (tasks.value.some((item) => item.status === 'uploading' || item.status === 'saving')) return
  if (successCount.value === 0 && failedCount.value === 0) return
  resultVisible.value = true
}

/** 关闭汇总弹层：切回「已上传」并清空本批计数（老项目 handleClose 也是切回 first） */
function handleResultVisible(value: boolean): void {
  resultVisible.value = value
  if (value) return
  activeName.value = 'first'
  successCount.value = 0
  failedCount.value = 0
}
</script>

<template>
  <div>
    <SearchForm
      v-model:name="query.name"
      :loading="loading"
      @search="handleSearch"
      @reset="handleReset"
    />

    <div class="page-card">
      <div class="fx-sb marg-bt-15">
        <span class="ft-16 ft-wt-600">媒资管理</span>
        <el-upload
          action="#"
          :multiple="true"
          :limit="100"
          :show-file-list="false"
          accept=".mp4,.mpg,.vob"
          :before-upload="handleBeforeUpload"
          :http-request="handleUploadRequest"
        >
          <el-button type="primary">上传视频</el-button>
        </el-upload>
      </div>

      <el-tabs v-model="activeName" @tab-change="handleTabChange">
        <el-tab-pane label="已上传" name="first" />
        <el-tab-pane label="上传中" name="second" />
      </el-tabs>

      <TableList
        v-if="activeName === 'first'"
        :rows="rows"
        :total="total"
        :columns="COLUMNS"
        :page-no="query.pageNo ?? 1"
        :page-size="query.pageSize ?? 10"
        :loading="loading"
        :empty-text="emptyText"
        @refresh="loadMedia"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
        @sort-change="handleSortChange"
        @preview="handlePreview"
      />

      <UploadCenter
        v-else
        :tasks="tasks"
        @cancel="handleCancel"
        @retry="handleRetry"
        @remove="removeTask"
        @batch-cancel="handleBatchCancel"
        @batch-retry="handleBatchRetry"
        @batch-remove="handleBatchRemove"
        @retry-all-failed="handleRetryAllFailed"
        @clear-inactive="handleClearInactive"
      />
    </div>

    <PreviewDialog v-model:visible="previewVisible" :media="previewRow" />

    <UploadResultDialog
      :visible="resultVisible"
      :success-count="successCount"
      :failed-count="failedCount"
      @update:visible="handleResultVisible"
    />
  </div>
</template>
