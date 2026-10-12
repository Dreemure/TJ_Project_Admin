<script setup lang="ts">
/**
 * 选择教师弹窗（向导第 5 步用）。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/tearch/add.vue`：
 * 标题「选择老师」、按教师名称搜索、表格列 教师名称 / 教师手机号 / 负责课程数量、
 * 已选教师再次打开时保持勾选（`reserve-selection` + `row-key`），最多 5 名。
 *
 * 教师数据来自**已有的** `@/api/user`（`GET /user/v2/teachers/page`）——
 * 老项目走的是 `getTeacherser`（`/us/teachers/page`，旧前缀），本项目复用用户模块的 api 文件，
 * 不重复定义教师列表接口。
 */
import { computed, nextTick, ref, watch } from 'vue'
import { ElMessage, type TableInstance } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import { unwrapData, type ApiResponse, type Id, type PageDTO } from '@/api/types'
import { getTeacherPage, type TeacherPageVO, type UserPageQuery } from '@/api/user'

/** 一个课程最多 5 名老师（老项目硬上限） */
const MAX_TEACHERS = 5

const visible = defineModel<boolean>('visible', { required: true })

const props = defineProps<{
  /** 课程当前已选的教师 id（打开时回显勾选） */
  selectedIds: Id[]
}>()

const emit = defineEmits<{ (e: 'confirm', teachers: TeacherPageVO[]): void }>()

const tableRef = ref<TableInstance>()
const name = ref('')
const pageNo = ref(1)
const pageSize = ref(10)
/** 当前勾选的教师（`reserve-selection` 会把跨页勾选也保留下来） */
const checked = ref<TeacherPageVO[]>([])

function fetchTeachers(): Promise<ApiResponse<PageDTO<TeacherPageVO>>> {
  const params: UserPageQuery = {
    pageNo: pageNo.value,
    pageSize: pageSize.value,
    name: name.value.trim() || undefined,
  }
  return getTeacherPage(params)
}

const { data, loading, run } = useRequest(fetchTeachers, {
  // 弹窗没打开就别拉教师列表：`manual` + 打开时 `run()`（下面 watch visible 里）
  manual: true,
  // 显式泛型：TNB/tsgo 下省掉泛型会把 data 推成 {}（见 conventions §4）。
  // 不用 initialData：该库 formatResult + initialData 的重载不成立（见 course/index.vue 注释）
  formatResult: unwrapData<PageDTO<TeacherPageVO>>,
})

const rows = computed<TeacherPageVO[]>(() => data.value?.list ?? [])
const total = computed(() => data.value?.total ?? 0)

function isSelected(row: TeacherPageVO): boolean {
  return props.selectedIds.some((id) => String(id) === String(row.id))
}

/** 数据变化后把"课程已选老师"重新勾上（老项目在 baseData 的 watch 里 setTimeout 做同一件事） */
function syncChecked(): void {
  void nextTick(() => {
    const table = tableRef.value
    if (!table) return
    for (const row of rows.value) {
      if (isSelected(row)) table.toggleRowSelection(row, true)
    }
  })
}

watch(rows, syncChecked)

watch(visible, (opened) => {
  if (!opened) return
  name.value = ''
  pageNo.value = 1
  checked.value = []
  tableRef.value?.clearSelection()
  run()
  syncChecked()
})

/** 超过 5 名时把刚勾上的那一行取消掉，并保留原来的选择 */
function handleSelectionChange(selection: TeacherPageVO[]): void {
  if (selection.length > MAX_TEACHERS) {
    ElMessage.error(`最多可设置${MAX_TEACHERS}名课程老师!`)
    const latest = selection[selection.length - 1]
    if (latest) tableRef.value?.toggleRowSelection(latest, false)
    return
  }
  checked.value = selection
}

function handleSearch(): void {
  pageNo.value = 1
  run()
}

function handlePageChange(page: number): void {
  pageNo.value = page
  run()
}

function handleSizeChange(size: number): void {
  pageSize.value = size
  pageNo.value = 1
  run()
}

function handleSubmit(): void {
  if (checked.value.length === 0) {
    ElMessage.error('请至少设置一名教师!')
    return
  }
  emit('confirm', [...checked.value])
  visible.value = false
}
</script>

<template>
  <el-dialog v-model="visible" title="选择老师" width="760px">
    <el-form :inline="true" @submit.prevent>
      <el-form-item>
        <el-input v-model="name" placeholder="请输入教师名称" clearable />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="loading" @click="handleSearch">搜索</el-button>
      </el-form-item>
    </el-form>

    <el-table
      ref="tableRef"
      v-loading="loading"
      :data="rows"
      row-key="id"
      border
      @selection-change="handleSelectionChange"
    >
      <el-table-column type="selection" reserve-selection width="55" />
      <el-table-column prop="name" label="教师名称" min-width="150" />
      <el-table-column prop="cellPhone" label="教师手机号" min-width="150" />
      <el-table-column prop="courseAmount" label="负责课程数量" min-width="150" />

      <template #empty>
        <el-empty description="暂无教师数据" />
      </template>
    </el-table>

    <el-pagination
      v-if="total > 0"
      class="mt-15px fx-ct"
      layout="total, sizes, prev, pager, next"
      :total="total"
      :current-page="pageNo"
      :page-size="pageSize"
      :page-sizes="[10, 20, 30, 40]"
      @current-change="handlePageChange"
      @size-change="handleSizeChange"
    />

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="handleSubmit">提交</el-button>
    </template>
  </el-dialog>
</template>
