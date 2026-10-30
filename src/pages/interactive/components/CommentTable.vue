<script setup lang="ts">
/**
 * 评论列表（迁移自 `tj-admin/src/pages/interactive/components/CommentItem.vue`）。
 *
 * 行为口径与老项目一致：昵称列渲染 `userName` + " 回复 " + `targetUserName`（有目标用户时）、
 * 内容超过 50 字挂 hover 弹层、点赞乐观更新、隐藏/显示沿用"该条回答已隐藏/已显示"的提示语。
 *
 * 与老项目的差异：
 *   - 老项目把 `admin: true` 塞进了分页查询参数（新后端 `ReplyPageQuery` 没有该字段，管理端身份由
 *     路径 `/v2/admin/replies/page` 决定），这里不再传；
 *   - 点赞请求体由页面按真实 DTO `{bizId, bizType:'QA', liked}` 组装（老项目传 `{id, liked}`）。
 */
import { ElMessage, ElMessageBox } from 'element-plus'

import { hideReply, type ReplyVO } from '@/api/qa'
import type { Id } from '@/api/types'
import { tableTimeFormatter } from './table-helpers'

defineProps<{
  /** 评论列表行（`GET /learning/v2/admin/replies/page?answerId=`） */
  rows: ReplyVO[]
  total: number
  loading: boolean
  pageNo: number
  pageSize: number
  /** 上级回答是否隐藏：隐藏时评论置为"显示"在用户端也看不到，页面侧拦一道 */
  parentHidden: boolean
}>()

const emit = defineEmits<{
  (e: 'page-change', pageNo: number): void
  (e: 'size-change', pageSize: number): void
  /** 隐藏/显示成功：页面重新取数 */
  (e: 'changed'): void
  /** 点赞：数据在页面手里 */
  (e: 'like', replyId: Id): void
  /** 回复该评论：页面打开弹层并带上 targetReplyId / targetUserId */
  (e: 'reply', replyId: Id, targetUserId?: Id): void
}>()

/** 隐藏：只影响这一条评论 */
async function handleHide(id: Id): Promise<void> {
  try {
    await ElMessageBox.confirm('此操作将隐藏该条评论，是否继续隐藏？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return // 用户取消
  }

  try {
    await hideReply(id, true)
    ElMessage.success('该条回答已隐藏')
    emit('changed')
  } catch {
    // 失败提示由 axios 响应拦截器统一处理
  }
}

/** 显示：无需二次确认；上级回答隐藏时直接拦下 */
async function handleShow(id: Id, parentHidden: boolean): Promise<void> {
  if (parentHidden) {
    ElMessage.warning('上一级回答为隐藏状态，无法显示')
    return
  }

  try {
    await hideReply(id, false)
    ElMessage.success('该条回答已显示')
    emit('changed')
  } catch {
    // 同上
  }
}
</script>

<template>
  <div class="page-card">
    <div class="ft-16 ft-wt-600 marg-bt-15">评论列表</div>

    <el-table v-loading="loading" :data="rows" border stripe>
      <el-table-column label="学员昵称" min-width="280">
        <template #default="{ row }">
          <div class="fx-al-ct">
            <img
              v-if="row.userIcon"
              :src="row.userIcon"
              class="w-24px h-24px marg-rt-10 rounded-full"
              alt=""
            />
            <span>
              {{ row.userName }}{{ row.targetUserName ? ` 回复 ${row.targetUserName}` : '' }}
            </span>
          </div>
        </template>
      </el-table-column>

      <el-table-column label="评论内容" width="350">
        <template #default="{ row }">
          <div class="text-ellipsis-2">
            <el-popover
              v-if="(row.content?.length ?? 0) > 50"
              placement="top-start"
              :width="300"
              trigger="hover"
              :content="row.content"
            >
              <template #reference>{{ row.content }}</template>
            </el-popover>
            <span v-else>{{ row.content }}</span>
          </div>
        </template>
      </el-table-column>

      <el-table-column label="点赞数量" align="center" min-width="120">
        <template #default="{ row }">
          <span class="cur-pt" @click="emit('like', row.id)">
            <svg
              class="w-14px h-14px"
              :class="row.liked ? 'fill-danger' : 'fill-ink-3'"
              viewBox="0 0 24 24"
            >
              <path
                d="M2 10h3v11H2V10Zm6 11h7.4a2 2 0 0 0 1.9-1.4l2.6-8A2 2 0 0 0 18 8.9h-4.4l.7-3.3A1.7 1.7 0 0 0 12.6 3.6L8 10v11Z"
              />
            </svg>
            <span class="marg-lf-10">{{ row.likedTimes ?? 0 }}</span>
          </span>
        </template>
      </el-table-column>

      <el-table-column
        prop="createTime"
        label="评论时间"
        align="center"
        min-width="200"
        :formatter="tableTimeFormatter"
      />

      <el-table-column label="操作" fixed="right" align="center" width="150">
        <template #default="{ row }">
          <el-button link type="primary" @click="emit('reply', row.id, row.userId)">
            回复
          </el-button>
          <el-button v-if="!row.hidden" link type="danger" @click="handleHide(row.id)">
            隐藏
          </el-button>
          <el-button v-else link type="primary" @click="handleShow(row.id, parentHidden)">
            显示
          </el-button>
        </template>
      </el-table-column>

      <template #empty>
        <el-empty description="暂无数据" />
      </template>
    </el-table>

    <el-pagination
      v-if="total > 0"
      class="mt-15px fx-ct"
      layout="total, sizes, prev, pager, next, jumper"
      :total="total"
      :current-page="pageNo"
      :page-size="pageSize"
      :page-sizes="[10, 20, 30, 40]"
      @current-change="emit('page-change', $event)"
      @size-change="emit('size-change', $event)"
    />
  </div>
</template>
