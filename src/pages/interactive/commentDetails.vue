<script setup lang="ts">
/**
 * 回答详情 / 评论管理（迁移自 `tj-admin/src/pages/interactive/commentDetails.vue`）。
 *
 * 路由：`/interactive/commentDetails?id={回答id}&qId={问题id}` ——
 * 老项目的路由没声明任何参数，页面从一开始就只能靠 `route.query` 取值，这里显式按 query 约定。
 * 两个 id 都**原样当字符串**用（雪花号转 Number 会丢精度）；回答 id 缺失时整页空状态、不发请求。
 *
 * 与老项目的差异（去 bug，不加功能）：
 *   - "我来评论"提交：老项目调用未定义的 `getQuestionsReply`（必抛 `ReferenceError`），
 *     这里走真实接口 `POST /learning/v2/replies`（见 `ReplyDialog`）；
 *   - 评论分页：老项目往 `ReplyPageQuery` 里塞了不存在的 `admin: true`，这里按后端字段传 `answerId`；
 *   - 上级回答隐藏时"显示"被拦下的判断，老项目读的是 `ReplyVO` 里不存在的 `replyFolded`
 *     （永远为假 → 永远拦不住），这里按当前回答自身的 `hidden` 走确认/直接调，
 *     评论列表侧则用回答的 `hidden` 作为上级状态。
 */
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRequest } from 'vue-hooks-plus'

import { getReplyDetail, getReplyPage, type ReplyPageQuery, type ReplyVO } from '@/api/qa'
import { sameId, unwrapData, type Id, type PageDTO } from '@/api/types'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import CommentTable from './components/CommentTable.vue'
import ReplyBaseInfo from './components/ReplyBaseInfo.vue'
import ReplyDialog from './components/ReplyDialog.vue'
import { toggleReplyLike } from './components/reply-like'

// 详情页不从菜单进入（菜单是 `src/config/menu.ts` 里的显式表，这里标记只为表明意图）
definePage({ meta: { title: '回答详情', hidden: true } })

const route = useRoute()
const router = useRouter()

/** 回答 id（`?id=`）：字符串原样使用，缺失时走空状态 */
const answerId = computed<string>(() => (typeof route.query.id === 'string' ? route.query.id : ''))
/** 所属问题 id（`?qId=`）：列表页带过来，提交评论时后端必填（回答详情接口不回传它） */
const questionId = computed<string>(() =>
  typeof route.query.qId === 'string' ? route.query.qId : '',
)
const hasId = computed<boolean>(() => answerId.value !== '')

/** 评论列表分页 */
const commentQuery = reactive<ReplyPageQuery & { pageNo: number; pageSize: number }>({
  pageNo: 1,
  pageSize: 10,
})

const {
  data: reply,
  loading: replyLoading,
  run: loadReply,
} = useRequest(() => getReplyDetail(answerId.value), {
  manual: true,
  formatResult: unwrapData<ReplyVO>,
})

const {
  data: comments,
  loading: commentLoading,
  run: loadComments,
} = useRequest(() => getReplyPage({ ...commentQuery, answerId: answerId.value }), {
  manual: true,
  formatResult: unwrapData<PageDTO<ReplyVO>>,
})

/** 评论行：请求失败 / 未返回 data 时退回空数组 */
const rows = computed<ReplyVO[]>(() => comments.value?.list ?? [])
const total = computed<number>(() => comments.value?.total ?? 0)

/** 回复弹层：带上 targetReplyId / targetUserId 就是"回复某条评论"，否则是直接评论这条回答 */
const replyVisible = ref(false)
const targetReplyId = ref<Id>()
const targetUserId = ref<Id>()

/**
 * id 有值（含首屏）就取数；id 为空时一个请求都不发。
 * 用 watch 而不是 onMounted：页签复用同一实例、只换 `?id=` 时同样要重新取数。
 */
watch(
  answerId,
  (id) => {
    if (!id) return
    commentQuery.pageNo = 1
    loadReply()
    loadComments()
  },
  { immediate: true },
)

function handlePageChange(pageNo: number): void {
  commentQuery.pageNo = pageNo
  loadComments()
}

function handleSizeChange(pageSize: number): void {
  commentQuery.pageSize = pageSize
  commentQuery.pageNo = 1
  loadComments()
}

/** 回复某条评论：`answerId` 固定为当前回答，目标是这条评论 */
function handleReplyComment(targetId: Id, userId?: Id): void {
  targetReplyId.value = targetId
  targetUserId.value = userId
  replyVisible.value = true
}

/** 头部"我来评论"：直接评论这条回答，不带目标回复 */
function handleComment(): void {
  targetReplyId.value = undefined
  targetUserId.value = undefined
  replyVisible.value = true
}

/** 回复成功 / 隐藏显示成功：详情与评论列表一起刷新 */
function handleChanged(): void {
  loadReply()
  loadComments()
}

/** 评论点赞：乐观更新由 `toggleReplyLike` 完成，数据留在页面侧 */
function handleLike(replyId: Id): void {
  void toggleReplyLike(rows.value.find((item) => sameId(item.id, replyId)))
}

/** 头部这条回答的点赞 */
function handleBaseLike(): void {
  void toggleReplyLike(reply.value)
}

/** 返回：带上问题 id 回问题详情，没带 qId 时退回列表页 */
function handleBack(): void {
  void router.push(
    questionId.value
      ? { path: '/interactive/details', query: { id: questionId.value } }
      : '/interactive',
  )
}
</script>

<template>
  <div v-if="!hasId" class="page-card">
    <el-empty description="缺少回答 id，请从问题详情进入" />
  </div>

  <div v-else>
    <!-- 回答信息 -->
    <ReplyBaseInfo
      v-if="reply"
      :data="reply"
      :question-id="questionId || undefined"
      @updated="handleChanged"
      @reply="handleComment"
      @like="handleBaseLike"
    />
    <div v-else class="page-card">
      <!-- 回答信息：加载中给骨架，不要"空白卡片 + 转圈"（原因同 interactive/details.vue） -->
      <SkeletonBlock v-if="replyLoading" variant="descriptions" :rows="4" :column-count="2" />
      <el-empty v-else description="未获取到回答信息" />
    </div>

    <!-- 评论列表 -->
    <CommentTable
      :rows="rows"
      :total="total"
      :loading="commentLoading"
      :page-no="commentQuery.pageNo"
      :page-size="commentQuery.pageSize"
      :parent-hidden="reply?.hidden ?? false"
      @page-change="handlePageChange"
      @size-change="handleSizeChange"
      @changed="handleChanged"
      @like="handleLike"
      @reply="handleReplyComment"
    />

    <div class="page-card fx-ct">
      <el-button type="primary" @click="handleBack">返回</el-button>
    </div>

    <ReplyDialog
      v-model:visible="replyVisible"
      :question-id="questionId || undefined"
      :answer-id="answerId"
      :target-reply-id="targetReplyId"
      :target-user-id="targetUserId"
      @success="handleChanged"
    />
  </div>
</template>
