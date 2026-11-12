<script setup lang="ts">
/**
 * 向导第 2 步：课程目录（章 / 小节）。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/catalogue/index.vue`：
 * 章可改名、章排序、添加小节、删除本章；小节可改名、上下移、删除本节；
 * 保存走 `POST /course/v2/courses/catas/save/{id}/2`，body 就是章节数组。
 *
 * 与老项目的差异：
 *   1. 保存时**只提交后端认识的字段**（`CataSaveDTO{id,type,name,index,sections}`）——
 *      老项目直接把前端对象整个 POST 上去，`isEdit` / `subId` / `courseId: 1` 这些前端字段也一起发了；
 *   2. 章 / 小节的"排序"用 `el-button link` + `:disabled` 表示，不再用老项目那套 `up` / `upforbid`
 *      背景图类名（新项目没有这些图片资源，UnoCSS 里也没有对应 shortcut）；
 *   3. 老项目 `activeNames = reactive(['1'])` 拿数组当 `el-collapse` 的 v-model（展开态永远不对），
 *      这里不接管展开态。
 */
import { ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import {
  getCourseCatalogue,
  getCourseDraftVersion,
  saveCourseCatalogue,
  type CataVO,
} from '@/api/course'
import { unwrapData, type ApiResponse, type Id } from '@/api/types'
import { validateTextLength } from '@/utils/format'

import ChapterSortDialog from './ChapterSortDialog.vue'
import { cloneCata, createChapter, createSection, toCataSaveDTO } from '../cata'
import type { WizardSaveMode } from '../types'

const props = defineProps<{
  /** 课程 id：undefined = 还没保存基本信息 */
  courseId?: Id
}>()

const emit = defineEmits<{
  (e: 'next'): void
  (e: 'back'): void
}>()

/** 目录的本地可编辑副本（后端返回的数据不直接改，避免"取消"后无法还原） */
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
  // `see=false` 是编辑态（`?see=0`）；`withPractice=false` 表示这一步不带阶段考试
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

/** 后端数据 → 本地副本；空目录时补一个空白章（老项目行为，让用户能直接填） */
watch(
  data,
  (list) => {
    // 首次响应回来之前不动 UI；请求失败时 list 一直是 undefined，页面走"暂无目录"空状态
    if (list === undefined) return
    const copy = list.map(cloneCata)
    chapters.value = copy.length > 0 ? copy : [createChapter(1)]
  },
  { immediate: true },
)

function handleAddChapter(): void {
  chapters.value.push(createChapter(chapters.value.length + 1))
}

function handleAddSection(chapter: CataVO): void {
  const sections = chapter.sections ?? []
  sections.push(createSection(sections.length + 1))
  chapter.sections = sections
}

/**
 * 章节名 / 小节名输入：按字节宽度限制 30。
 *
 * 空名称只在行内给提示（老项目是一行红字），**不要**在这里弹 toast ——
 * 每敲一个字都会触发 input 事件，弹 toast 会刷屏；提交时再统一提示。
 */
function handleNameInput(item: CataVO, value: string): void {
  item.name = validateTextLength(value, 30).val
}

/** 点名字进入行内编辑态；默认名（"章名称"/"小节名称"）先清空，省得用户手动删 */
function handleNameClick(item: CataVO): void {
  item.isEdit = true
  if (item.name === '章名称' || item.name === '小节名称') item.name = ''
}

function handleNameBlur(item: CataVO): void {
  if (item.name !== '') item.isEdit = false
}

// ========== 排序 ==========

const sortVisible = ref(false)
/** 正在排序的章下标 */
const sortIndex = ref(0)

function handleSortOpen(index: number): void {
  sortIndex.value = index
  sortVisible.value = true
}

function handleSortConfirm(target: number): void {
  const list = chapters.value
  const [moved] = list.splice(sortIndex.value, 1)
  if (moved === undefined) return
  list.splice(Math.min(Math.max(target - 1, 0), list.length), 0, moved)
}

/** 小节上下移：只交换相邻两项，越界直接忽略 */
function moveSection(chapter: CataVO, index: number, delta: number): void {
  const list = chapter.sections
  if (!list) return
  const target = index + delta
  if (target < 0 || target >= list.length) return
  const current = list[index]
  const neighbour = list[target]
  if (current === undefined || neighbour === undefined) return
  list[index] = neighbour
  list[target] = current
}

// ========== 删除 ==========

async function handleDeleteChapter(index: number): Promise<void> {
  const chapter = chapters.value[index]
  if (chapter === undefined) return

  // 章下有小节才需要二次确认（老项目行为）
  if ((chapter.sections?.length ?? 0) > 0) {
    try {
      await ElMessageBox.confirm(
        `该章节下包含${chapter.sections?.length ?? 0}个小节，是否继续删除？`,
        '删除本章',
        { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' },
      )
    } catch {
      return
    }
  }

  chapters.value.splice(index, 1)
  ElMessage.success('删除成功')
}

async function handleDeleteSection(chapter: CataVO, index: number): Promise<void> {
  try {
    await ElMessageBox.confirm(
      '若删除该小节，阶段三、四中的小节将一同删除，是否继续删除？',
      '删除本节',
      { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }

  chapter.sections?.splice(index, 1)
  ElMessage.success('删除成功')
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
  if (chapters.value.length === 0) {
    ElMessage.error('未设置章，请设置章')
    return
  }

  for (const [index, chapter] of chapters.value.entries()) {
    if (!chapter.name?.trim()) {
      ElMessage.error('章名称为空,请输入章名称')
      return
    }
    for (const section of chapter.sections ?? []) {
      if (!section.name?.trim()) {
        ElMessage.error('小节名称为空,请输入小节名称')
        return
      }
    }
    // 提交前按当前顺序重排 index
    chapter.index = index + 1
  }

  try {
    await saveCourseCatalogue(props.courseId, version, chapters.value.map(toCataSaveDTO))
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
    <div class="fx-sb marg-bt-15">
      <span class="ft-14 ft-cl-2">章按 01/02 顺序展示，小节可上下移调整顺序</span>
      <el-button type="primary" @click="handleAddChapter">新增章</el-button>
    </div>

    <el-empty v-if="chapters.length === 0" description="暂无目录，请先新增章" />

    <!-- 不接管展开态：老项目拿数组当 v-model，展开状态一直是错的 -->
    <el-collapse v-else accordion>
      <el-collapse-item v-for="(chapter, chapterIndex) in chapters" :key="chapterIndex">
        <template #title>
          <div class="fx-sb w-full pd-lr-10">
            <div class="fx-al-ct">
              <span class="ft-wt-600">
                {{ chapterIndex + 1 > 9 ? chapterIndex + 1 : `0${chapterIndex + 1}` }}
              </span>

              <span
                v-if="!chapter.isEdit"
                class="marg-lf-10 cur-pt"
                @click.stop="handleNameClick(chapter)"
              >
                {{ chapter.name }}
              </span>
              <!-- 用 span 包一层承接 click.stop：el-input 没有声明 click 事件，直接写在组件上类型不通过 -->
              <span v-else class="marg-lf-10" @click.stop>
                <el-input
                  class="chapter-name-input"
                  :model-value="chapter.name"
                  placeholder="请输入"
                  clearable
                  @update:model-value="handleNameInput(chapter, $event)"
                  @blur="handleNameBlur(chapter)"
                />
                <span v-if="chapter.name === ''" class="ft-12 ft-cl-err marg-lf-10">
                  章名称为空，请输入章名称
                </span>
              </span>
            </div>

            <div class="fx-al-ct" @click.stop>
              <el-button
                link
                type="primary"
                :disabled="chapter.canUpdate === false"
                @click.stop="handleSortOpen(chapterIndex)"
              >
                章排序
              </el-button>
              <el-button link type="primary" @click.stop="handleAddSection(chapter)">
                添加小节
              </el-button>
              <el-button
                link
                type="danger"
                :disabled="chapter.canUpdate === false"
                @click.stop="handleDeleteChapter(chapterIndex)"
              >
                删除本章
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

          <el-table-column label="小节名称" min-width="260">
            <template #default="{ row }">
              <span v-if="!row.isEdit" class="cur-pt" @click="handleNameClick(toCataRow(row))">
                {{ row.name }}
              </span>
              <el-input
                v-else
                :model-value="row.name"
                placeholder="请输入"
                clearable
                @update:model-value="handleNameInput(toCataRow(row), $event)"
                @blur="handleNameBlur(toCataRow(row))"
              />
              <span v-if="row.name === ''" class="ft-12 ft-cl-err"
                >小节名称为空,请输入小节名称</span
              >
            </template>
          </el-table-column>

          <el-table-column label="排序" width="200">
            <template #default="{ $index }">
              <el-button
                link
                type="primary"
                :disabled="$index === 0 || $index <= (chapter.maxSectionIndexOnShelf ?? 0)"
                @click="moveSection(chapter, $index, -1)"
              >
                上移
              </el-button>
              <el-button
                link
                type="primary"
                :disabled="
                  $index === (chapter.sections?.length ?? 0) - 1 ||
                  $index < (chapter.maxSectionIndexOnShelf ?? 0)
                "
                @click="moveSection(chapter, $index, 1)"
              >
                下移
              </el-button>
            </template>
          </el-table-column>

          <el-table-column label="操作" width="140">
            <template #default="{ $index }">
              <el-button
                link
                type="danger"
                :disabled="chapter.canUpdate === false"
                @click="handleDeleteSection(chapter, $index)"
              >
                删除本节
              </el-button>
            </template>
          </el-table-column>

          <template #empty>
            <el-empty description="暂无数据" />
          </template>
        </el-table>
      </el-collapse-item>
    </el-collapse>

    <ChapterSortDialog
      v-model:visible="sortVisible"
      :current="chapters[sortIndex]?.index ?? sortIndex + 1"
      :total="chapters.length"
      :min="(chapters[sortIndex]?.maxIndexOnShelf ?? 0) + 1"
      @confirm="handleSortConfirm"
    />
  </div>
</template>

<style lang="scss" scoped>
/* 章名内联编辑输入框需要固定宽度，否则会把折叠面板标题挤变形 */
.chapter-name-input {
  width: 280px;
}
</style>
