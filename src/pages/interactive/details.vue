<script setup lang="ts">
/**
 * 问题详情（迁移自 `tj-admin/src/pages/interactive/details.vue`）。
 *
 * 结构：问题信息（`QuestionBaseInfo`） + 回答列表（`ReplyTable`） + 回复弹层（`ReplyDialog`）。
 *
 * 与老项目的差异：
 *   - 路由参数从 `:id` 改成 `?id=`（雪花号走路径要额外编码），id **原样当字符串**用，绝不 `Number()`；
 *   - id 缺失时整页显示空状态，不发任何请求；
 *   - 老项目声明的分页/排序参数（`pageNo/pageSize/isAsc/sortBy`）在取数时被漏传，
 *     导致回答列表翻页无效、永远只有后端默认的第一页；这里按声明口径补齐。
 */
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRequest } from 'vue-hooks-plus'

import {
  getQuestionDetail,
  getReplyPage,
  type QuestionAdminVO,
  type ReplyPageQuery,
  type ReplyVO,
} from '@/api/qa'
import { sameId, unwrapData, type Id, type PageDTO } from '@/api/types'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import QuestionBaseInfo from './components/QuestionBaseInfo.vue'
import ReplyDialog from './components/ReplyDialog.vue'
import ReplyTable from './components/ReplyTable.vue'
import { toggleReplyLike } from './components/reply-like'

// 详情页不从菜单进入（菜单是 `src/config/menu.ts` 里的显式表，这里标记只为表明意图）
definePage({ meta: { title: '问题详情', hidden: true } })

const route = useRoute()
const router = useRouter()

/** 问题 id：拿到的就是字符串（雪花号转 Number 会丢精度）；缺失时走空状态 */
const questionId = computed<string>(() =>
  typeof route.query.id === 'string' ? route.query.id : '',
)
const hasId = computed<boolean>(() => questionId.value !== '')

/** 回答列表分页（老项目想用的 `isAsc:false / sortBy:'id'`，即按 id 倒序） */
const replyQuery = reactive<ReplyPageQuery & { pageNo: number; pageSize: number }>({
  pageNo: 1,
  pageSize: 10,
  isAsc: false,
  sortBy: 'id',
})

const {
  data: question,
  loading: questionLoading,
  run: loadQuestion,
} = useRequest(() => getQuestionDetail(questionId.value), {
  manual: true,
  formatResult: unwrapData<QuestionAdminVO>,
})

const {
  data: replies,
  loading: replyLoading,
  run: loadReplies,
} = useRequest(() => getReplyPage({ ...replyQuery, questionId: questionId.value }), {
  manual: true,
  formatResult: unwrapData<PageDTO<ReplyVO>>,
})

/** 回答行：请求失败 / 未返回 data 时退回空数组，表格显示空状态 */
const rows = computed<ReplyVO[]>(() => replies.value?.list ?? [])
const total = computed<number>(() => replies.value?.total ?? 0)

/** 回复弹层：`answerId` 有值代表"回复某条回答"，为空代表"直接回复问题" */
const replyVisible = ref(false)
const replyAnswerId = ref<Id>()

/**
 * id 只要有值（含首屏）就取数；id 为空时一个请求都不发。
 * 用 watch 而不是 onMounted：页签复用同一个组件实例、只换 `?id=` 时也要重新取数。
 */
watch(
  questionId,
  (id) => {
    if (!id) return
    replyQuery.pageNo = 1
    loadQuestion()
    loadReplies()
  },
  { immediate: true },
)

function handlePageChange(pageNo: number): void {
  replyQuery.pageNo = pageNo
  loadReplies()
}

function handleSizeChange(pageSize: number): void {
  replyQuery.pageSize = pageSize
  replyQuery.pageNo = 1
  loadReplies()
}

/** 打开回复弹层：直接回复问题时不带 answerId */
function handleReply(answerId?: Id): void {
  replyAnswerId.value = answerId
  replyVisible.value = true
}

/** 回复成功 / 隐藏显示成功：回答数量与列表都会变，详情与列表一起刷新 */
function handleChanged(): void {
  loadQuestion()
  loadReplies()
}

/** 点赞：乐观更新由 `toggleReplyLike` 完成，数据留在页面侧 */
function handleLike(replyId: Id): void {
  void toggleReplyLike(rows.value.find((item) => sameId(item.id, replyId)))
}

/** 查看更多：带着回答 id 与问题 id 去回答详情页 */
function handleViewMore(replyId: Id): void {
  void router.push({
    path: '/interactive/commentDetails',
    query: { id: String(replyId), qId: questionId.value },
  })
}

function handleBack(): void {
  void router.push('/interactive')
}
</script>

<template>
  <div v-if="!hasId" class="page-card">
    <el-empty description="缺少问题 id，请从问答管理列表进入" />
  </div>

  <div v-else>
    <!--
      问题信息：数据没到时给骨架（而不是 `v-loading` + 空状态）。
      ⚠️ 原来的 `v-else v-loading` + `v-if="!questionLoading"` 空状态写法在加载期间**什么都不显示**
      （一块 140px 的空白 + 转圈），换成骨架后卡片高度与真实内容接近，回答列表到达时不会上下跳。
    -->
    <QuestionBaseInfo
      v-if="question"
      :data="question"
      @reply="handleReply()"
      @updated="handleChanged"
    />
    <div v-else class="page-card">
      <SkeletonBlock v-if="questionLoading" variant="descriptions" :rows="4" :column-count="2" />
      <el-empty v-else description="未获取到问题信息" />
    </div>

    <!-- 回答列表 -->
    <ReplyTable
      :rows="rows"
      :total="total"
      :loading="replyLoading"
      :page-no="replyQuery.pageNo"
      :page-size="replyQuery.pageSize"
      :parent-hidden="question?.hidden ?? false"
      @page-change="handlePageChange"
      @size-change="handleSizeChange"
      @changed="handleChanged"
      @like="handleLike"
      @reply="handleReply"
      @view-more="handleViewMore"
    />

    <div class="page-card fx-ct">
      <el-button type="primary" @click="handleBack">返回</el-button>
    </div>

    <ReplyDialog
      v-model:visible="replyVisible"
      :question-id="questionId"
      :answer-id="replyAnswerId"
      @success="handleChanged"
    />
  </div>
</template>
