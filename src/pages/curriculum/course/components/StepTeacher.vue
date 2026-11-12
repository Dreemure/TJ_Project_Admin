<script setup lang="ts">
/**
 * 向导第 5 步：课程老师。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/tearch/index.vue`：
 * 表格列 序号 / 教师名称 / 教师介绍 / 排序 / 用户端是否显示 / 操作，
 * 可 选择教师（最多 5 名）、隐藏-显示、上下移排序、移除老师；
 * 保存走 `POST /course/v2/courses/teachers/save`（body `{id, teachers:[{id,isShow}]}`）。
 *
 * 与老项目的差异：
 *   1. 头像放大弹窗（老项目 `ImageMagnify`）不搬：新项目没有这个通用组件，
 *      放大头像不是课程老师的核心行为，直接展示头像即可；
 *   2. 老项目的"排序"是背景图箭头类名，这里用 `el-button link` + `:disabled`；
 *   3. 老项目这一页保存成功后**始终回列表页**（没有"保存并下一步"），保持一致。
 */
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import {
  getCourseDraftVersion,
  getCourseTeachers,
  saveCourseTeachers,
  type CourseTeacherVO,
} from '@/api/course'
import { unwrapData, type ApiResponse, type Id } from '@/api/types'
import type { TeacherPageVO } from '@/api/user'

import TeacherPicker from './TeacherPicker.vue'
import type { WizardSaveMode } from '../types'

const props = defineProps<{
  /** 课程 id：undefined = 还没保存基本信息 */
  courseId?: Id
}>()

const emit = defineEmits<{
  (e: 'next'): void
  (e: 'back'): void
}>()

/** 课程老师的本地可编辑副本 */
const teachers = ref<CourseTeacherVO[]>([])

const draftVersion = ref<number>()

async function fetchTeachers(): Promise<ApiResponse<CourseTeacherVO[]> | undefined> {
  if (props.courseId === undefined) return undefined
  // `see=0` 是编辑态
  const version = await getCourseDraftVersion(props.courseId)
  const result = await getCourseTeachers(props.courseId, false)
  draftVersion.value = version
  return result
}

const { data, loading } = useRequest(fetchTeachers, {
  // 显式泛型：TNB/tsgo 下省掉泛型会把 data 推成 {}（见 docs/migration-conventions.md §4）。
  // 不用 initialData：该库 formatResult + initialData 的重载不成立（见 course/index.vue 注释）
  formatResult: unwrapData<CourseTeacherVO[]>,
})

watch(
  data,
  (list) => {
    // 首次响应回来之前不动 UI；请求失败时 list 一直是 undefined，页面走空状态
    if (list === undefined) return
    teachers.value = list.map((teacher) => ({
      id: teacher.id,
      name: teacher.name ?? '',
      photo: teacher.photo ?? teacher.icon ?? '',
      introduce: teacher.introduce ?? '',
      job: teacher.job ?? '',
      isShow: teacher.isShow !== false,
    }))
  },
  { immediate: true },
)

const selectedIds = computed<Id[]>(() => teachers.value.map((teacher) => teacher.id))

/**
 * el-table 的插槽 `row` 是 Element Plus 的 `DefaultRow`（`Record<PropertyKey, any>`），
 * 结构上就是课程老师行；集中收窄一次（接口没有索引签名，所以要经 `unknown` 转）。
 */
function toTeacherRow(row: Record<PropertyKey, unknown>): CourseTeacherVO {
  return row as unknown as CourseTeacherVO
}

// ========== 选择教师 ==========

const pickerVisible = ref(false)

/** 后端教师行 → 课程老师行：老项目把 `intro` 拷进 `introduce`，这里同样处理 */
function toCourseTeacher(row: TeacherPageVO): CourseTeacherVO {
  return {
    id: row.id,
    name: row.name ?? '',
    photo: row.photo ?? row.icon ?? '',
    introduce: row.intro ?? '',
    job: row.job ?? '',
    // 新加入的老师默认在用户端展示（老项目勾选后也是显示态）
    isShow: true,
  }
}

function handleTeachersConfirm(picked: TeacherPageVO[]): void {
  const existing = new Set(teachers.value.map((teacher) => String(teacher.id)))
  for (const row of picked) {
    if (!existing.has(String(row.id))) teachers.value.push(toCourseTeacher(row))
  }
}

// ========== 行操作 ==========

function handleToggleShow(teacher: CourseTeacherVO): void {
  teacher.isShow = !(teacher.isShow !== false)
}

function moveTeacher(index: number, delta: number): void {
  const target = index + delta
  if (target < 0 || target >= teachers.value.length) return
  const current = teachers.value[index]
  const neighbour = teachers.value[target]
  if (current === undefined || neighbour === undefined) return
  teachers.value[index] = neighbour
  teachers.value[target] = current
}

async function handleDelete(index: number): Promise<void> {
  try {
    await ElMessageBox.confirm('此操作将该老师移除本课程，是否继续？', '移除老师', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }
  teachers.value.splice(index, 1)
}

// ========== 保存 ==========

async function submit(_mode: WizardSaveMode): Promise<void> {
  if (props.courseId === undefined) {
    ElMessage.error('请先保存基本信息')
    return
  }
  const version = draftVersion.value
  if (version == null) {
    ElMessage.warning('课程草稿尚未加载，请刷新后重试')
    return
  }
  if (teachers.value.length === 0) {
    ElMessage.error('请至少设置一名教师')
    return
  }
  if (!teachers.value.some((teacher) => teacher.isShow !== false)) {
    ElMessage.error('请至少选择一名在用户端展示的教师')
    return
  }

  try {
    await saveCourseTeachers({
      id: props.courseId,
      version,
      teachers: teachers.value.map((teacher) => ({
        id: teacher.id,
        isShow: teacher.isShow !== false,
      })),
    })
    ElMessage.success('恭喜你，操作成功！')
    // 老项目保存课程老师后一律回列表页
    emit('back')
  } catch {
    // 失败提示由拦截器统一处理
  }
}

defineExpose({ submit })
</script>

<template>
  <div v-loading="loading">
    <div class="fx-sb marg-bt-15">
      <span class="ft-14 ft-cl-2">最多可设置 5 名课程老师，至少 1 名在用户端展示</span>
      <el-button type="primary" @click="pickerVisible = true">选择教师</el-button>
    </div>

    <el-table :data="teachers" border>
      <el-table-column label="序号" width="100" align="center">
        <template #default="{ $index }">{{ $index + 1 }}</template>
      </el-table-column>

      <el-table-column label="教师名称" min-width="180">
        <template #default="{ row }">
          <div class="fx-al-ct">
            <img v-if="row.photo" :src="row.photo" alt="教师头像" class="teacher-photo" />
            <span class="marg-lf-10">{{ row.name }}</span>
          </div>
        </template>
      </el-table-column>

      <el-table-column label="教师介绍" min-width="300">
        <template #default="{ row }">
          <span class="text-ellipsis-2">{{ row.introduce }}</span>
        </template>
      </el-table-column>

      <el-table-column label="排序" width="200">
        <template #default="{ $index }">
          <el-button link type="primary" :disabled="$index === 0" @click="moveTeacher($index, -1)">
            上移
          </el-button>
          <el-button
            link
            type="primary"
            :disabled="$index === teachers.length - 1"
            @click="moveTeacher($index, 1)"
          >
            下移
          </el-button>
        </template>
      </el-table-column>

      <el-table-column label="用户端是否显示" min-width="160">
        <template #default="{ row }">
          <el-tag :type="row.isShow !== false ? 'success' : 'info'" disable-transitions>
            {{ row.isShow !== false ? '显示' : '隐藏' }}
          </el-tag>
        </template>
      </el-table-column>

      <el-table-column label="操作" min-width="160">
        <template #default="{ $index, row }">
          <el-button link type="primary" @click="handleToggleShow(toTeacherRow(row))">
            {{ row.isShow !== false ? '隐藏' : '显示' }}
          </el-button>
          <el-button link type="danger" @click="handleDelete($index)">删除</el-button>
        </template>
      </el-table-column>

      <template #empty>
        <el-empty description="暂无课程老师，请先「选择教师」" />
      </template>
    </el-table>

    <TeacherPicker
      v-model:visible="pickerVisible"
      :selected-ids="selectedIds"
      @confirm="handleTeachersConfirm"
    />
  </div>
</template>

<style lang="scss" scoped>
/* 头像尺寸是这一列独有的，用 SCSS 比写一长串原子类清晰 */
.teacher-photo {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  object-fit: cover;
}
</style>
