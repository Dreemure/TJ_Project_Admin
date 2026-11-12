<script setup lang="ts">
/**
 * 向导第 3 步：课程视频。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/video/index.vue`：
 * 按章展示小节，每行可 选择视频 / 解绑 / 预览 / 设置免费试看；保存走
 * `POST /course/v2/courses/media/save/{id}`，body 是 `CourseMediaDTO[]`（老项目同样把**所有**小节都提交，
 * 未绑定视频的小节 `mediaId` 传 null，等于解绑）。
 *
 * 与老项目的差异：
 *   1. **本地上传不实现**：老项目走腾讯云点播 SDK（`vod-js-sdk-v6` + `TcVod`），
 *      本项目不允许新增 npm 依赖，所以按钮保留但禁用，并提示去「媒资管理」上传 —— 不伪造上传成功；
 *   2. 预览不再依赖腾讯云播放器：只用后端 `mediaUrl` 走原生 `<video>`，拿不到就空状态（见 `VideoPreviewDialog`）；
 *   3. `getVodSignature()`、`handleChange` / `handleRemove` / `handleProgress` 这些老项目里的死代码不再复刻。
 */
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import {
  getCourseBaseInfo,
  getCourseCatalogue,
  getCourseDraftVersion,
  saveCourseMedia,
  type CataVO,
  type CourseBaseInfoVO,
  type CourseMediaDTO,
} from '@/api/course'
import { unwrapData, type ApiResponse, type Id } from '@/api/types'
import { formatSeconds } from '@/utils/datetime'

import MediaPicker from './MediaPicker.vue'
import VideoPreviewDialog from './VideoPreviewDialog.vue'
import type { WizardSaveMode } from '../types'

/** `MediaPicker` 里声明的媒资行结构，这里只需要用到的那几个字段 */
interface PickedMedia {
  id: Id
  filename?: string
  duration?: number
}

const props = defineProps<{
  /** 课程 id：undefined = 还没保存基本信息 */
  courseId?: Id
}>()

const emit = defineEmits<{
  (e: 'next'): void
  (e: 'back'): void
}>()

/** 目录的本地副本，只关心媒体相关字段 */
const chapters = ref<CataVO[]>([])

/**
 * el-table 的插槽 `row` 是 Element Plus 的 `DefaultRow`（`Record<PropertyKey, any>`），
 * 结构上就是小节行；集中收窄一次（接口没有索引签名，所以要经 `unknown` 转）。
 */
function toCataRow(row: Record<PropertyKey, unknown>): CataVO {
  return row as unknown as CataVO
}

const draftVersion = ref<number>()

async function fetchCatalogue(): Promise<ApiResponse<CataVO[]> | undefined> {
  if (props.courseId === undefined) return undefined
  const version = await getCourseDraftVersion(props.courseId)
  const result = await getCourseCatalogue({ id: props.courseId, see: false, withPractice: false })
  draftVersion.value = version
  return result
}

const { data, loading } = useRequest(fetchCatalogue, {
  // 显式泛型：TNB/tsgo 下省掉泛型会把 data 推成 {}（见 conventions §4）。
  // 不用 initialData：该库 formatResult + initialData 的重载不成立（见 course/index.vue 注释）
  formatResult: unwrapData<CataVO[]>,
})

/** 课程是否免费：免费课程不允许设置"免费试看"（老项目把 switch 整体禁用） */
async function fetchCourse(): Promise<ApiResponse<CourseBaseInfoVO> | undefined> {
  if (props.courseId === undefined) return undefined
  return getCourseBaseInfo(props.courseId, false)
}

const { data: courseInfo } = useRequest(fetchCourse, {
  formatResult: unwrapData<CourseBaseInfoVO>,
})

/** `undefined` 时按"付费"处理（试看开关可用），避免后端不可用时整页瘫掉 */
const isFreeCourse = computed(() => courseInfo.value?.free === true)

watch(
  data,
  (list) => {
    // 首次响应回来之前不动 UI；请求失败时 list 一直是 undefined，页面走"暂无小节"空状态
    if (list === undefined) return
    chapters.value = list.map((chapter) => ({
      id: chapter.id ?? null,
      name: chapter.name ?? '',
      sections: (chapter.sections ?? []).map((section) => ({
        id: section.id ?? null,
        name: section.name ?? '',
        type: section.type ?? 2,
        mediaId: section.mediaId ?? null,
        mediaName: section.mediaName ?? '',
        mediaDuration: section.mediaDuration ?? 0,
        trailer: section.trailer === true,
      })),
    }))
  },
  { immediate: true },
)

/** 本课程已引用的视频 id（用于选择弹窗里置灰） */
const usedMediaIds = computed<Id[]>(() =>
  chapters.value
    .flatMap((chapter) => (chapter.sections ?? []).map((section) => section.mediaId))
    .filter((id): id is Id => id !== null && id !== undefined),
)

const pickerVisible = ref(false)
/** 正在为哪个小节选视频 */
const pickerSection = ref<CataVO | null>(null)

function handleOpenPicker(section: CataVO): void {
  pickerSection.value = section
  pickerVisible.value = true
}

/** 选中媒资后回填名称与时长（时长后端给的是秒，可能是小数） */
function handleMediaConfirm(media: PickedMedia): void {
  const section = pickerSection.value
  if (!section) return
  section.mediaId = media.id
  section.mediaName = media.filename ?? ''
  section.mediaDuration = Math.round(media.duration ?? 0)
}

/** 解绑：只清本地，保存时提交 `mediaId: null` 才会真正生效 */
function handleUnbind(section: CataVO): void {
  section.mediaId = null
  section.mediaName = ''
  section.mediaDuration = 0
  section.trailer = false
}

const previewVisible = ref(false)
const previewMediaId = ref<Id | null>(null)
const previewTitle = ref('')

function handlePreview(section: CataVO): void {
  if (section.mediaId === null || section.mediaId === undefined) return
  previewMediaId.value = section.mediaId
  previewTitle.value = section.mediaName ?? ''
  previewVisible.value = true
}

function handleTrailerChange(section: CataVO, value: unknown): void {
  section.trailer = value === true
}

async function submit(mode: WizardSaveMode): Promise<void> {
  if (props.courseId === undefined) {
    ElMessage.error('请先保存基本信息')
    return
  }
  const version = draftVersion.value
  if (version == null) {
    ElMessage.warning('课程草稿尚未加载，请刷新后重试')
    return
  }

  const datas: CourseMediaDTO[] = []
  for (const chapter of chapters.value) {
    for (const section of chapter.sections ?? []) {
      datas.push({
        cataId: section.id ?? null,
        mediaId: section.mediaId ?? null,
        trailer: section.trailer === true,
        videoName: section.mediaName,
        mediaDuration: section.mediaDuration ?? 0,
      })
    }
  }

  if (datas.length === 0) {
    ElMessage.error('未设置小节，请先完成「课程目录」')
    return
  }

  try {
    await saveCourseMedia(props.courseId, version, datas)
    ElMessage.success('恭喜你，操作成功！')
    if (mode === 'getback') emit('back')
    else emit('next')
  } catch {
    // 失败提示由拦截器统一处理
  }
}

defineExpose({ submit })
</script>

<template>
  <div v-loading="loading">
    <el-alert
      v-if="isFreeCourse"
      class="marg-bt-15"
      type="info"
      :closable="false"
      title="免费课程不支持设置「免费试看」"
    />

    <el-empty v-if="chapters.length === 0" description="暂无小节，请先完成「课程目录」" />

    <el-collapse v-else accordion>
      <el-collapse-item v-for="(chapter, chapterIndex) in chapters" :key="chapterIndex">
        <template #title>
          <div class="fx-al-ct pd-lr-10">
            <span class="ft-wt-600">
              {{ chapterIndex + 1 > 9 ? chapterIndex + 1 : `0${chapterIndex + 1}` }}
            </span>
            <span class="marg-lf-10">{{ chapter.name }}</span>
          </div>
        </template>

        <el-table :data="chapter.sections ?? []" border size="small">
          <el-table-column label="序号" width="100" align="center">
            <template #default="{ $index }">
              {{ $index + 1 > 9 ? $index + 1 : `0${$index + 1}` }}
            </template>
          </el-table-column>

          <el-table-column prop="name" label="小节名称" min-width="200" />

          <el-table-column label="视频名称" min-width="320">
            <template #default="{ row }">
              <template v-if="row.mediaId">
                <el-button link type="primary" @click="handlePreview(toCataRow(row))">
                  {{ row.mediaName }}
                </el-button>
                <el-button link type="danger" @click="handleUnbind(toCataRow(row))">解绑</el-button>
              </template>
              <template v-else>
                <el-button link type="primary" @click="handleOpenPicker(toCataRow(row))">
                  选择视频
                </el-button>
                <!--
                  本地上传依赖腾讯云点播 SDK（vod-js-sdk-v6），本项目不新增依赖，
                  所以保留入口但禁用，并引导到「媒资管理」上传（不伪造上传流程）。
                -->
                <el-tooltip
                  placement="top"
                  content="本地上传依赖腾讯云点播 SDK，本项目未引入该依赖；请先到「媒资管理」上传视频后再在此选择"
                >
                  <span><el-button link disabled>本地上传</el-button></span>
                </el-tooltip>
              </template>
            </template>
          </el-table-column>

          <el-table-column label="视频时长" min-width="120">
            <template #default="{ row }">
              {{ (row.mediaDuration ?? 0) > 0 ? formatSeconds(row.mediaDuration) : '' }}
            </template>
          </el-table-column>

          <el-table-column label="免费试看" min-width="180">
            <template #default="{ row }">
              <el-switch
                :model-value="row.trailer === true"
                active-text="试看3分钟"
                :disabled="isFreeCourse"
                @change="handleTrailerChange(toCataRow(row), $event)"
              />
            </template>
          </el-table-column>

          <template #empty>
            <el-empty description="暂无小节" />
          </template>
        </el-table>
      </el-collapse-item>
    </el-collapse>

    <MediaPicker
      v-model:visible="pickerVisible"
      :used-media-ids="usedMediaIds"
      @confirm="handleMediaConfirm"
    />
    <VideoPreviewDialog
      v-model:visible="previewVisible"
      :media-id="previewMediaId"
      :title="previewTitle"
    />
  </div>
</template>
