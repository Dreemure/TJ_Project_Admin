<script setup lang="ts">
/**
 * 媒资视频选择弹窗（向导第 3 步用）。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/video/addVideo.vue`：
 * 标题「选择媒资视频」、按视频名称搜索、表格列 选择 / 序号 / 视频名称 / 大小（MB）/ 视频时长 /
 * 上传人 / 当前引用次数 / 上传时间，课程里已经引用过的视频置灰不可选，行点击即选中。
 *
 * ⚠️ 媒资列表接口（`GET /media/v2/medias`）**内联调用**，不新建 `src/api/media.ts`：
 * 媒资管理模块（`/curriculum/media`）由另一个任务负责，本模块只借用它的只读列表接口。
 * 参数口径与 `docs/api-controllers.md` §2.4 的 `MediaQuery{name,pageNo,pageSize}` 一致。
 */
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import { MEDIA_API_PREFIX } from '@/api/prefix'
import { unwrapData, type ApiResponse, type Id, type PageDTO, type PageQuery } from '@/api/types'
import request from '@/utils/request'
import { formatSeconds, formatTimeOrdinary } from '@/utils/datetime'

/** `MediaVO`：媒资列表行（后端 `tj-media`） */
interface MediaVO {
  id: Id
  filename?: string
  coverUrl?: string
  /** 时长，单位秒 */
  duration?: number
  /** 字节数 */
  size?: number
  useTimes?: number
  status?: number
  createTime?: string
  creater?: string
}

const visible = defineModel<boolean>('visible', { required: true })

const props = defineProps<{
  /** 本课程已经引用过的视频 id：这些行置灰，避免同一视频重复挂到多个小节 */
  usedMediaIds: Id[]
}>()

const emit = defineEmits<{ (e: 'confirm', media: MediaVO): void }>()

const keyword = ref('')
const selectedId = ref<Id | null>(null)

function fetchMedia(): Promise<ApiResponse<PageDTO<MediaVO>>> {
  const params: PageQuery & { name?: string } = {
    pageNo: 1,
    // 老项目一次拉 10000 条做"全量选择"；后台媒资量级不大，这里给 100 条 + 关键词搜索
    pageSize: 100,
    sortBy: 'id',
    isAsc: false,
    name: keyword.value.trim() || undefined,
  }
  return request.get(`${MEDIA_API_PREFIX}/v2/medias`, { params })
}

const { data, loading, run } = useRequest(fetchMedia, {
  // 弹窗没打开就别拉列表：`manual` + 打开时 `run()`（下面 watch visible 里）
  manual: true,
  // 显式泛型：TNB/tsgo 下省掉泛型会把 data 推成 {}（见 conventions §4）。
  // 不用 initialData：该库 formatResult + initialData 的重载不成立（见 course/index.vue 注释）
  formatResult: unwrapData<PageDTO<MediaVO>>,
})

const rows = computed<MediaVO[]>(() => data.value?.list ?? [])

/**
 * el-table 的插槽 `row` 是 Element Plus 的 `DefaultRow`（`Record<PropertyKey, any>`），
 * 结构上就是媒资行；集中收窄一次（接口没有索引签名，所以要经 `unknown` 转）。
 */
function toMediaRow(row: Record<PropertyKey, unknown>): MediaVO {
  return row as unknown as MediaVO
}

/** id 是雪花号（字符串）与小数（number）混用，比较一律走字符串 */
function isUsed(row: MediaVO): boolean {
  return props.usedMediaIds.some((id) => String(id) === String(row.id))
}

function handleRowClick(row: MediaVO): void {
  if (isUsed(row)) return
  selectedId.value = row.id
}

function handleRadioSelect(row: MediaVO): void {
  if (isUsed(row)) return
  selectedId.value = row.id
}

function handleSubmit(): void {
  const media = rows.value.find((row) => String(row.id) === String(selectedId.value))
  if (!media) {
    ElMessage.error('请选择一个视频文件')
    return
  }
  emit('confirm', media)
  visible.value = false
}

// 每次打开都清空选中并重新取数（老项目靠 onMounted + 手动清空，这里用 watch 更直观）
watch(visible, (opened) => {
  if (!opened) return
  selectedId.value = null
  run()
})
</script>

<template>
  <el-dialog v-model="visible" title="选择媒资视频" width="900px">
    <el-form :inline="true" @submit.prevent>
      <el-form-item>
        <el-input v-model="keyword" placeholder="请选择视频名称关键字" clearable />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="loading" @click="run()">搜索</el-button>
      </el-form-item>
    </el-form>

    <el-table
      v-loading="loading"
      :data="rows"
      border
      stripe
      height="420"
      :row-class-name="({ row }) => (isUsed(row) ? 'row-disabled' : '')"
      @row-click="handleRowClick"
    >
      <el-table-column label="选择" width="80" align="center">
        <template #default="{ row }">
          <el-radio
            :model-value="selectedId ?? ''"
            :value="row.id"
            :disabled="isUsed(toMediaRow(row))"
            @change="handleRadioSelect(toMediaRow(row))"
          >
            <span />
          </el-radio>
        </template>
      </el-table-column>

      <el-table-column type="index" label="序号" width="80" align="center" />
      <el-table-column prop="filename" label="视频名称" min-width="180" />

      <el-table-column label="大小（MB）" min-width="120">
        <template #default="{ row }">{{ ((row.size ?? 0) / 1024 / 1024).toFixed(2) }}</template>
      </el-table-column>

      <el-table-column label="视频时长" min-width="120">
        <template #default="{ row }">{{ formatSeconds(row.duration) }}</template>
      </el-table-column>

      <el-table-column prop="creater" label="上传人" min-width="120" />
      <el-table-column prop="useTimes" label="当前引用次数" min-width="120" />

      <el-table-column label="上传时间" min-width="180">
        <template #default="{ row }">{{ formatTimeOrdinary(row.createTime) ?? '-' }}</template>
      </el-table-column>

      <template #empty>
        <el-empty description="暂无媒资视频，请先到「媒资管理」上传" />
      </template>
    </el-table>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="handleSubmit">提交</el-button>
    </template>
  </el-dialog>
</template>

<style lang="scss" scoped>
/* 已引用的视频整行置灰：选中框已 disabled，行底色再提示一次 */
:deep(.row-disabled) {
  color: var(--color-font2);
  cursor: not-allowed;
}
</style>
