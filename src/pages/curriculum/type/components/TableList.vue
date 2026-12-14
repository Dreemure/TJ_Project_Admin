<script setup lang="ts">
/**
 * 课程分类树表格。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/type/components/TableList.vue`：
 * 树形表格（分类名称带子分类数量）、课程数量、排序、更新时间、状态、行操作。
 *
 * 与老项目的差异：
 *   1. 行操作从「彩色文字 span + CSS 置灰」换成 `el-button link` + `:disabled`
 *      —— 老代码里置灰只是视觉，点击照样会调接口（例如已启用的分类点"删除"也会发请求）；
 *   2. 删除 / 禁用启用弹层换成 `ElMessageBox.confirm`，与项目其它列表页统一。
 */
import { ElMessage, ElMessageBox } from 'element-plus'

import { deleteCategory, disableOrEnableCategory, type CategoryVO } from '@/api/category'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import type { SkeletonColumn } from '@/components/skeleton'
import { PERMISSION } from '@/config/permission-codes'
import { usePermission } from '@/stores/permission'
import { formatTimeOrdinary } from '@/utils/datetime'

defineProps<{
  /** 分类树数据 */
  rows: CategoryVO[]
  /** 加载中 */
  loading: boolean
  /** 是否默认展开全部（搜索后展开、重置后收起） */
  expandAll: boolean
}>()

const emit = defineEmits<{
  (e: 'add', parent: CategoryVO): void
  (e: 'edit', row: CategoryVO): void
  (e: 'refresh'): void
}>()

/**
 * el-table 的插槽 `row` 是 Element Plus 的 `DefaultRow`（`Record<PropertyKey, any>`），
 * 结构上就是后端返回的行；这里集中收窄一次（接口没有索引签名，所以要经 `unknown` 转），
 * 免得在每个单元格里到处写断言（与 `pages/marketing/index.vue` 的写法一致）。
 */
function toCategoryRow(row: Record<PropertyKey, unknown>): CategoryVO {
  return row as unknown as CategoryVO
}

/** 骨架列宽（与下方 6 列 el-table-column 一一对齐） */
const COLUMNS: SkeletonColumn[] = [
  { minWidth: 340 },
  { minWidth: 160 },
  { minWidth: 150 },
  { minWidth: 220 },
  { minWidth: 120 },
  { minWidth: 265 },
]

/** 行操作权限：分类增删改要求 course:manage */
const { has } = usePermission()

/** 禁用 / 启用：禁用前先确认，启用直接生效（对齐老项目行为） */
async function handleToggleStatus(row: CategoryVO): Promise<void> {
  const disabling = row.status === 1

  if (disabling) {
    try {
      await ElMessageBox.confirm(
        `禁用后「${row.name ?? ''}」将不再对用户端展示，是否继续？`,
        '禁用分类',
        { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' },
      )
    } catch {
      return
    }
  }

  try {
    await disableOrEnableCategory({ id: row.id, status: disabling ? 0 : 1 })
    ElMessage.success(disabling ? '禁用成功!' : '启用成功!')
    emit('refresh')
  } catch {
    // 失败提示由 request 拦截器统一负责，这里只要保证不再往下走
  }
}

/** 删除：只有"禁用 + 分类下无课程"才能删（后端也会校验，前端先拦一次省一次请求） */
async function handleDelete(row: CategoryVO): Promise<void> {
  if (row.status === 1) return

  if ((row.courseNum ?? 0) > 0) {
    ElMessage.error('该分类下含有课程，无法删除!')
    return
  }

  try {
    await ElMessageBox.confirm('此操作将永久删除该分类，是否继续？', '删除分类', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }

  try {
    await deleteCategory(row.id)
    ElMessage.success('删除成功!')
    emit('refresh')
  } catch {
    // 同上：错误提示交给拦截器
  }
}
</script>

<template>
  <SkeletonBlock v-if="loading && rows.length === 0" variant="table" :columns="COLUMNS" :rows="8" />
  <!--
    `default-expand-all` 只在表格初始化时生效，所以用 key 强制重建来响应搜索/重置的展开切换
  -->
  <el-table
    v-else
    :key="expandAll ? 'expand-all' : 'collapse-all'"
    v-loading="loading"
    :data="rows"
    row-key="id"
    border
    :default-expand-all="expandAll"
    :tree-props="{ children: 'children', hasChildren: 'hasChildren' }"
  >
    <el-table-column label="分类名称" min-width="340">
      <template #default="{ row }">
        <span>{{ row.name }}</span>
        <span v-if="row.children && row.children.length > 0" class="ft-cl-2 marg-lf-10">
          ({{ row.children.length }})
        </span>
      </template>
    </el-table-column>

    <el-table-column prop="courseNum" label="课程数量" min-width="160" />
    <el-table-column prop="index" label="排序" min-width="150" />

    <el-table-column label="更新时间" min-width="220">
      <template #default="{ row }">{{ formatTimeOrdinary(row.updateTime) ?? '-' }}</template>
    </el-table-column>

    <el-table-column label="状态" min-width="120">
      <template #default="{ row }">
        <el-tag :type="row.status === 0 ? 'info' : 'success'" disable-transitions>
          {{ row.status === 0 ? '禁用' : '正常' }}
        </el-tag>
      </template>
    </el-table-column>

    <el-table-column label="操作" fixed="right" min-width="265">
      <template #default="{ row }">
        <el-button
          v-if="has(PERMISSION.COURSE_MANAGE) && row.level !== 3"
          link
          type="primary"
          @click="emit('add', toCategoryRow(row))"
        >
          {{ row.level === 1 ? '添加二级分类' : '添加三级分类' }}
        </el-button>
        <!-- 三级分类下不能再挂子分类，保留一个置灰按钮让层级限制可见（对齐老项目） -->
        <el-button v-else-if="has(PERMISSION.COURSE_MANAGE)" link disabled>
          添加三级分类
        </el-button>

        <el-button
          v-if="has(PERMISSION.COURSE_MANAGE)"
          link
          type="primary"
          @click="emit('edit', toCategoryRow(row))"
        >
          编辑
        </el-button>

        <el-button
          v-if="has(PERMISSION.COURSE_MANAGE)"
          link
          :type="row.status === 1 ? 'warning' : 'primary'"
          @click="handleToggleStatus(toCategoryRow(row))"
        >
          {{ row.status === 1 ? '禁用' : '启用' }}
        </el-button>

        <el-button
          v-if="has(PERMISSION.COURSE_MANAGE)"
          link
          type="danger"
          :disabled="row.status === 1"
          @click="handleDelete(toCategoryRow(row))"
        >
          删除
        </el-button>
      </template>
    </el-table-column>

    <template #empty>
      <el-empty description="暂无数据" />
    </template>
  </el-table>
</template>
