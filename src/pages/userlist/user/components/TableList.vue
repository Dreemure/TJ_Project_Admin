<script setup lang="ts">
/**
 * 后台用户表格 + 分页 + 行内动作（迁移自 `user/components/TableList.vue`）。
 *
 * 列与文案逐字对齐老项目：序号 / 后台用户名称 / 后台用户手机号 / 角色 / 注册时间 / 状态 / 操作。
 * 老项目模板里还有一个"删除"动作但被注释掉了，且后端没有删除用户的接口，所以这里不提供。
 */
import type { StaffVO } from '@/api/user'
import { PERMISSION } from '@/config/permission-codes'
import { usePermission } from '@/stores/permission'
import { formatTimeOrdinary } from '@/utils/datetime'

import SkeletonBlock from '@/components/SkeletonBlock.vue'
import type { SkeletonColumn } from '@/components/skeleton'

import ResetPasswordDialog from '../../components/ResetPasswordDialog.vue'
import UserAvatar from '../../components/UserAvatar.vue'
import UserStatusTag from '../../components/UserStatusTag.vue'
import { useResetPassword } from '../../components/use-reset-password'
import { useUserStatus } from '../../components/use-user-status'

defineProps<{
  list: StaffVO[]
  loading: boolean
  total: number
  /** 当前页（父级 `query.pageNo`） */
  pageNo: number
  /** 每页条数（父级 `query.pageSize`） */
  pageSize: number
  /**
   * 首屏骨架列宽（与下面的 `el-table-column` 一一对应，由页面提供）。
   *
   * 放在页面而不是这里：列宽在模板里是写死的，只有页面同时掌握"真实表格"和"骨架"
   * 两边的列定义，才能保证加列 / 改宽度时不会只改一边（详见 `order/index.vue`）。
   */
  columns: SkeletonColumn[]
}>()

const emit = defineEmits<{
  (e: 'refresh'): void
  (e: 'edit', row: StaffVO): void
  (e: 'page-change', page: number): void
  (e: 'size-change', size: number): void
}>()

const { toggling, toggle } = useUserStatus(() => emit('refresh'))
const { has } = usePermission()

/**
 * el-table 插槽给出的行类型是 Element Plus 自己的 `DefaultRow`（`Record<PropertyKey, any>`），
 * 它没有声明 `id`，直接传给下面这些类型化的动作函数会报"缺少 id"。这里统一收窄一次。
 */
function rowOf(row: Record<PropertyKey, unknown>): StaffVO {
  return row as unknown as StaffVO
}

const {
  visible: resetVisible,
  submitting: resetting,
  target: resetTarget,
  open: openReset,
  confirm: confirmReset,
} = useResetPassword(() => emit('refresh'))
</script>

<template>
  <!-- 首屏骨架：仅当"加载中且尚无数据"；翻页时表格保留上一页数据 + v-loading 遮罩，不替换 -->
  <SkeletonBlock
    v-if="loading && list.length === 0"
    variant="table"
    :columns="columns"
    :rows="pageSize"
  />

  <el-table v-else v-loading="loading" :data="list" border stripe>
    <el-table-column type="index" label="序号" width="100" align="center" />

    <el-table-column label="后台用户名称" min-width="240">
      <template #default="{ row }">
        <div class="fx-al-ct">
          <UserAvatar class="marg-rt-10" :src="row.icon" :name="row.name" />
          <span>{{ row.name }}</span>
        </div>
      </template>
    </el-table-column>

    <el-table-column prop="cellPhone" label="后台用户手机号" min-width="160" />
    <el-table-column prop="roleName" label="角色" min-width="150" />
    <!-- 老项目用 `:formatter="formatTime"`，但 `utils/format.ts` 的 `formatTime` 签名是给旧版
           el-table 写的，与当前 Element Plus 的 formatter 类型对不上，这里直接在插槽里格式化。 -->
    <el-table-column label="注册时间" min-width="220">
      <template #default="{ row }">{{ formatTimeOrdinary(row.createTime) ?? '-' }}</template>
    </el-table-column>

    <el-table-column label="状态" min-width="120">
      <template #default="{ row }">
        <UserStatusTag :status="row.status" />
      </template>
    </el-table-column>

    <el-table-column label="操作" fixed="right" width="190" align="center">
      <template #default="{ row }">
        <!-- 禁用状态不能编辑 / 重置密码（老项目是把这两个按钮置灰） -->
        <el-button
          v-if="has(PERMISSION.USER_MANAGE)"
          link
          type="primary"
          :disabled="row.status === 0"
          @click="emit('edit', rowOf(row))"
        >
          编辑
        </el-button>
        <el-button
          v-if="has(PERMISSION.USER_MANAGE)"
          link
          :type="row.status === 0 ? 'success' : 'danger'"
          :loading="toggling"
          @click="toggle(rowOf(row))"
        >
          {{ row.status === 1 ? '禁用' : '启用' }}
        </el-button>
        <el-button
          v-if="has(PERMISSION.USER_RESET_PASSWORD)"
          link
          type="primary"
          :disabled="row.status === 0"
          @click="openReset(rowOf(row))"
        >
          重置密码
        </el-button>
      </template>
    </el-table-column>

    <template #empty>
      <el-empty description="暂无数据" />
    </template>
  </el-table>

  <el-pagination
    v-if="total > 0"
    class="marg-tp-15 fx-ct"
    layout="total, sizes, prev, pager, next, jumper"
    :total="total"
    :current-page="pageNo"
    :page-size="pageSize"
    :page-sizes="[10, 20, 30, 40]"
    @current-change="emit('page-change', $event)"
    @size-change="emit('size-change', $event)"
  />

  <ResetPasswordDialog
    v-model="resetVisible"
    :user-name="resetTarget?.name ?? ''"
    subject-label="用户"
    :loading="resetting"
    @confirm="confirmReset"
  />
</template>
