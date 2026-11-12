<script setup lang="ts">
/**
 * 向导第 4 步：课程题目。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/topic/index.vue`：
 *   - 按章展示小节（这一步要带阶段考试，所以 `withPractice=true`）；
 *   - 每个章可以「添加阶段考试」（调 `GET /course/v2/courses/generator` 拿一个雪花 id），
 *     已有阶段考试的章按钮置灰；
 *   - 小节的「设置题目 / 查看题目」打开题目穿梭框，保存时先存目录 `step=4`，再存题目绑定；
 *   - 阶段考试可以删除（确认文案与老项目一致）。
 *
 * 与老项目的差异：
 *   1. 老项目把"已绑定题目"（`GET /courses/subjects/get/{id}`）和"本次新选的题目"用两套数组
 *      互相 splice 合并，逻辑绕且会漏数据；这里统一用 `cataId → subjectIds` 一张 Map 维护，
 *      提交时直接按 Map 生成 `CataSubjectDTO[]`；
 *   2. 老项目删除阶段考试时要同时在两个数组里删，这里只删一处（Map 里同步清掉）。
 */
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import {
  generatePracticeCataId,
  getCourseCatalogue,
  getCourseSubjectList,
  getCourseDraftVersion,
  saveCourseTopics,
  type CataSimpleSubjectVO,
  type CataSubjectDTO,
  type CataVO,
} from '@/api/course'
import { unwrapData, type Id } from '@/api/types'

import SubjectPicker from './SubjectPicker.vue'
import { cataKey, cloneCata, toCataSaveDTO } from '../cata'
import type { WizardSaveMode } from '../types'

/** 这一步要的两份数据：目录（带阶段考试）+ 已绑定的题目 */
interface TopicStepData {
  chapters: CataVO[]
  subjects: CataSimpleSubjectVO[]
}

const props = defineProps<{
  /** 课程 id：undefined = 还没保存基本信息 */
  courseId?: Id
}>()

const emit = defineEmits<{
  (e: 'next'): void
  (e: 'back'): void
}>()

const chapters = ref<CataVO[]>([])

/**
 * el-table 的插槽 `row` 是 Element Plus 的 `DefaultRow`（`Record<PropertyKey, any>`），
 * 结构上就是小节行；集中收窄一次（接口没有索引签名，所以要经 `unknown` 转）。
 */
function toCataRow(row: Record<PropertyKey, unknown>): CataVO {
  return row as unknown as CataVO
}
/** `cataId`（字符串化）→ 已绑定题目 id */
const subjectMap = ref(new Map<string, Id[]>())
/** `cataId`（字符串化）→ 题目总分 */
const scoreMap = ref(new Map<string, number>())

const draftVersion = ref<number>()

async function fetchStepData(): Promise<TopicStepData> {
  if (props.courseId === undefined) return { chapters: [], subjects: [] }

  const id = props.courseId
  const version = await getCourseDraftVersion(id)
  const [catalogue, subjects] = await Promise.all([
    getCourseCatalogue({ id, see: false, withPractice: true }),
    getCourseSubjectList(id),
  ])
  draftVersion.value = version
  return { chapters: unwrapData(catalogue) ?? [], subjects: unwrapData(subjects) ?? [] }
}

const { data, loading } = useRequest(fetchStepData, {
  // 这里不需要 formatResult：service 已经返回页面要用的结构
  initialData: { chapters: [], subjects: [] } as TopicStepData,
})

watch(
  data,
  (payload) => {
    chapters.value = (payload.chapters ?? []).map((chapter) => {
      const cloned = cloneCata(chapter)
      // 一个章只能有一个阶段考试（type 3），用于置灰"添加阶段考试"
      cloned.isCheck = (cloned.sections ?? []).some((section) => section.type === 3)
      return cloned
    })

    const bindings = new Map<string, Id[]>()
    const scores = new Map<string, number>()
    for (const item of payload.subjects ?? []) {
      // 后端返回 `subjects:[{id,name}]`，只取 id；`subjectIds` 是前端派生字段（兼容两种形态）
      const ids = item.subjectIds ?? (item.subjects ?? []).map((subject) => subject.id)
      bindings.set(cataKey(item.cataId), ids)
    }
    for (const chapter of chapters.value) {
      for (const section of chapter.sections ?? []) {
        const key = cataKey(section.id)
        if (!scores.has(key)) scores.set(key, section.totalScore ?? 0)
      }
    }
    subjectMap.value = bindings
    scoreMap.value = scores
  },
  { immediate: true },
)

/** 已绑定题目数量：本地 Map 优先，其次用后端给的小节字段 */
function sectionSubjectCount(section: CataVO): number {
  const bound = subjectMap.value.get(cataKey(section.id))
  return bound ? bound.length : (section.subjectNum ?? 0)
}

function sectionTotalScore(section: CataVO): number {
  return scoreMap.value.get(cataKey(section.id)) ?? section.totalScore ?? 0
}

// ========== 阶段考试 ==========

async function handleAddPractice(chapter: CataVO): Promise<void> {
  if (chapter.isCheck) return
  try {
    const generated = unwrapData(await generatePracticeCataId())
    if (generated?.id === undefined) {
      ElMessage.error('生成阶段考试失败，请重试')
      return
    }
    const sections = chapter.sections ?? []
    sections.push({
      id: generated.id,
      name: '阶段考试',
      // 3 = 阶段考试（1 章 / 2 小节）
      type: 3,
      subjectNum: 0,
      totalScore: 0,
    })
    chapter.sections = sections
    chapter.isCheck = true
  } catch {
    // 失败提示由拦截器统一处理
  }
}

async function handleDeletePractice(chapter: CataVO, index: number): Promise<void> {
  try {
    await ElMessageBox.confirm('此操作将永久删除阶段测试，是否继续？', '删除阶段考试', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }

  const section = chapter.sections?.[index]
  chapter.sections?.splice(index, 1)
  // 本地绑定与分数也要一起清掉，否则提交时会带出已删除小节的题目
  if (section) {
    subjectMap.value.delete(cataKey(section.id))
    scoreMap.value.delete(cataKey(section.id))
    subjectMap.value = new Map(subjectMap.value)
    scoreMap.value = new Map(scoreMap.value)
  }
  chapter.isCheck = (chapter.sections ?? []).some((item) => item.type === 3)
  ElMessage.success('删除成功')
}

// ========== 设置题目 ==========

const pickerVisible = ref(false)
const pickerSection = ref<CataVO | null>(null)

/** 打开弹窗时回显这个小题已选的题目 */
const pickerSelectedIds = computed<Id[]>(() => {
  const section = pickerSection.value
  return section ? (subjectMap.value.get(cataKey(section.id)) ?? []) : []
})

function handleOpenPicker(section: CataVO): void {
  if (section.id === null || section.id === undefined) {
    ElMessage.error('请先保存「课程目录」再设置题目')
    return
  }
  pickerSection.value = section
  pickerVisible.value = true
}

function handleSubjectsConfirm(payload: { ids: Id[]; totalScore: number }): void {
  const section = pickerSection.value
  if (!section) return
  const key = cataKey(section.id)
  subjectMap.value.set(key, payload.ids)
  scoreMap.value.set(key, payload.totalScore)
  // Map 是浅层替换触发响应式的：这里重建一次，让上面的 computed / 模板重新求值
  subjectMap.value = new Map(subjectMap.value)
  scoreMap.value = new Map(scoreMap.value)
}

// ========== 保存 ==========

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

  try {
    const datas: CataSubjectDTO[] = []
    for (const chapter of chapters.value) {
      for (const section of chapter.sections ?? []) {
        if (section.id === null || section.id === undefined) continue
        const ids = subjectMap.value.get(cataKey(section.id)) ?? []
        // 空数组不提交：后端会把"没提交"和"清空"当成同一件事，没必要多发一条
        if (ids.length > 0) datas.push({ cataId: section.id, subjectIds: ids })
      }
    }

    await saveCourseTopics(props.courseId, version, chapters.value.map(toCataSaveDTO), datas)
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
    <el-empty v-if="chapters.length === 0" description="暂无小节，请先完成「课程目录」" />

    <el-collapse v-else accordion>
      <el-collapse-item v-for="(chapter, chapterIndex) in chapters" :key="chapterIndex">
        <template #title>
          <div class="fx-sb w-full pd-lr-10">
            <div class="fx-al-ct">
              <span class="ft-wt-600">
                {{ chapterIndex + 1 > 9 ? chapterIndex + 1 : `0${chapterIndex + 1}` }}
              </span>
              <span class="marg-lf-10">{{ chapter.name }}</span>
            </div>
            <div @click.stop>
              <el-button
                link
                type="primary"
                :disabled="chapter.isCheck === true"
                @click.stop="handleAddPractice(chapter)"
              >
                添加阶段考试
              </el-button>
            </div>
          </div>
        </template>

        <el-empty v-if="(chapter.sections?.length ?? 0) === 0" description="暂无小节" />

        <el-table v-else :data="chapter.sections ?? []" border size="small">
          <el-table-column label="序号" width="100" align="center">
            <template #default="{ $index }">
              {{ $index + 1 > 9 ? $index + 1 : `0${$index + 1}` }}
            </template>
          </el-table-column>

          <el-table-column prop="name" label="小节名称" min-width="200" />

          <el-table-column label="题目" min-width="140">
            <template #default="{ row }">
              <el-button link type="primary" @click="handleOpenPicker(toCataRow(row))">
                {{ sectionSubjectCount(toCataRow(row)) > 0 ? '查看题目' : '设置题目' }}
              </el-button>
            </template>
          </el-table-column>

          <el-table-column label="题目数目" min-width="120">
            <template #default="{ row }">{{ sectionSubjectCount(toCataRow(row)) }}</template>
          </el-table-column>

          <el-table-column label="题目分数" min-width="120">
            <template #default="{ row }">{{ sectionTotalScore(toCataRow(row)) }}</template>
          </el-table-column>

          <el-table-column label="操作" min-width="140">
            <template #default="{ row, $index }">
              <el-button
                v-if="row.type === 3"
                link
                type="danger"
                @click="handleDeletePractice(chapter, $index)"
              >
                删除阶段考试
              </el-button>
            </template>
          </el-table-column>

          <template #empty>
            <el-empty description="暂无数据" />
          </template>
        </el-table>
      </el-collapse-item>
    </el-collapse>

    <SubjectPicker
      v-model:visible="pickerVisible"
      :selected-ids="pickerSelectedIds"
      @confirm="handleSubjectsConfirm"
    />
  </div>
</template>
