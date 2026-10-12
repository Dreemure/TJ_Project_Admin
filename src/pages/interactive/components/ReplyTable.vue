<script setup lang="ts">
/**
 * 回答列表（迁移自 `tj-admin/src/pages/interactive/components/AnswerItem.vue`）。
 *
 * 保留老项目的行为口径：
 *   - 回答内容超过 50 字才挂 hover 弹层（`el-popover`，2 行省略）；
 *   - 点赞先翻图标与数字（乐观更新），请求失败由页面回滚；
 *   - 上级问题处于隐藏状态时，不允许把回答单独置为"显示"（老项目提示"上一级回复为隐藏状态，无法显示"）。
 *
 * 与老项目的差异：
 *   - 点赞请求体按后端真实 DTO，由页面组装（老项目传 `{id, liked}`，后端只认 `{bizId, bizType, liked}`）；
 *   - 隐藏确认文案改成回答口径（老项目把问题的"连带隐藏回答和评价"文案复制到了回答上，
 *     而 `PUT /learning/v2/admin/replies/{id}/hidden/{hidden}` 只影响这一条回答）。
 */
import { ElMessage, ElMessageBox } from 'element-plus'

import { hideReply, type ReplyVO } from '@/api/qa'
import type { Id } from '@/api/types'
import { tableTimeFormatter } from './table-helpers'

defineProps<{
  /** 回答列表行 */
  rows: ReplyVO[]
  /** 总条数 */
  total: number
  /** 表格 loading（由页面持有的 useRequest 提供） */
  loading: boolean
  pageNo: number
  pageSize: number
  /** 上级问题是否隐藏：隐藏时回答单独置为"显示"在用户端也看不到，页面侧拦一道 */
  parentHidden: boolean
}>()

const emit = defineEmits<{
  (e: 'page-change', pageNo: number): void
  (e: 'size-change', pageSize: number): void
  /** 隐藏/显示成功：页面重新取数 */
  (e: 'changed'): void
  /** 点赞：数据在页面手里，这里只上报 replyId */
  (e: 'like', replyId: Id): void
  /** 回复该回答：页面打开弹层并把该 id 作为 `ReplyDTO.answerId` */
  (e: 'reply', replyId: Id): void
  /** 查看更多：跳到回答详情页 */
  (e: 'view-more', replyId: Id): void
}>()

/** 隐藏：只影响这一条回答，但要确认（文案按回答口径） */
async function handleHide(id: Id): Promise<void> {
  try {
    await ElMessageBox.confirm('此操作将隐藏该条回答及所属的评论，是否继续隐藏？', '提示', {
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

/** 显示：无需二次确认；上级问题隐藏时直接拦下，避免"显示"了用户端也看不到 */
async function handleShow(id: Id, parentHidden: boolean): Promise<void> {
  if (parentHidden) {
    ElMessage.warning('上一级问题为隐藏状态，无法显示')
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
    <div class="ft-16 ft-wt-600 marg-bt-15">回答列表</div>

    <el-table v-loading="loading" :data="rows" border stripe>
      <el-table-column type="index" label="序号" align="center" width="100" />

      <el-table-column label="学员昵称" min-width="180">
        <template #default="{ row }">
          <div class="fx-al-ct">
            <img
              v-if="row.userIcon"
              :src="row.userIcon"
              class="w-24px h-24px marg-rt-10 rounded-full"
              alt=""
            />
            <span>{{ row.userName }}</span>
          </div>
        </template>
      </el-table-column>

      <el-table-column label="回答内容" width="350">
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

      <el-table-column prop="replyTimes" label="回答数量" align="center" width="150" />

      <el-table-column label="点赞数量" align="center" width="150">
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
        label="回答时间"
        align="center"
        min-width="200"
        :formatter="tableTimeFormatter"
      />

      <el-table-column label="操作" fixed="right" align="center" min-width="220">
        <template #default="{ row }">
          <el-button link type="primary" @click="emit('reply', row.id)">回复</el-button>
          <el-button v-if="!row.hidden" link type="danger" @click="handleHide(row.id)">
            隐藏
          </el-button>
          <el-button v-else link type="primary" @click="handleShow(row.id, parentHidden)">
            显示
          </el-button>
          <el-button link type="primary" @click="emit('view-more', row.id)">查看更多</el-button>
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
