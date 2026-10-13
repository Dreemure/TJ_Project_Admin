<script setup lang="ts">
/**
 * 回答详情头部（迁移自 `tj-admin/src/pages/interactive/components/BaseInfoReplie.vue`）。
 *
 * 与老项目的差异：
 *   - 老项目的显示/隐藏判断读 `baseData.replyFolded`（上级回答是否隐藏），
 *     `ReplyVO` 里没有这个字段 —— 判断永远为假，"显示"永远被拦下。这里不再复刻该判断：
 *     后端 `PUT /learning/v2/admin/replies/{id}/hidden/{hidden}` 才是真正的约束，
 *     按 `hidden` 走确认 / 直接调即可；
 *   - 老项目"我来评论"提交调用未定义的 `getQuestionsReply`（必抛 `ReferenceError`），
 *     本组件只负责上报事件，提交由页面侧 `ReplyDialog` 走真实接口 `POST /learning/v2/replies`。
 */
import { ElMessage, ElMessageBox } from 'element-plus'

import { hideReply, type ReplyVO } from '@/api/qa'
import type { Id } from '@/api/types'
import { formatTimeOrdinary } from '@/utils/datetime'

const props = defineProps<{
  /** 回答详情（来自 `GET /learning/v2/admin/replies/{id}`） */
  data: ReplyVO
  /** 所属问题 id：`ReplyDTO.questionId` 必填，缺失时禁用"我来评论"（后端详情接口不回传它） */
  questionId?: Id
}>()

const emit = defineEmits<{
  /** 隐藏/显示成功：页面刷新详情与评论列表 */
  (e: 'updated'): void
  /** 点击"我来评论" */
  (e: 'reply'): void
  /** 点击点赞图标：数据由页面持有并做乐观更新 */
  (e: 'like'): void
}>()

/** 隐藏 / 显示：隐藏要确认，显示直接调 */
async function handleToggleHidden(): Promise<void> {
  const nextHidden = !props.data.hidden

  if (nextHidden) {
    try {
      await ElMessageBox.confirm('此操作将隐藏该条回答及所属的评论，是否继续隐藏？', '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning',
      })
    } catch {
      return // 用户取消
    }
  }

  try {
    await hideReply(props.data.id, nextHidden)
    ElMessage.success('恭喜你，操作成功！')
    emit('updated')
  } catch {
    // 失败提示由 axios 响应拦截器统一处理
  }
}
</script>

<template>
  <div class="page-card">
    <div class="fx-sb fx-al-ct marg-bt-10">
      <div class="fx-al-ct">
        <img
          v-if="data.userIcon"
          :src="data.userIcon"
          class="w-32px h-32px marg-rt-10 rounded-full"
          alt=""
        />
        <span class="ft-14">{{ data.userName ?? '匿名学员' }}</span>
      </div>
      <div>
        <el-button type="primary" :disabled="!questionId" @click="emit('reply')">
          我来评论
        </el-button>
        <el-button @click="handleToggleHidden">{{ data.hidden ? '显示' : '隐藏' }}</el-button>
      </div>
    </div>

    <div class="ft-14 ft-cl-2">回答时间：{{ formatTimeOrdinary(data.createTime) ?? '-' }}</div>
    <div class="ft-14 mt-10px">{{ data.content }}</div>

    <div class="fx-al-ct mt-15px ft-14 ft-cl-2">
      <span class="cur-pt fx-al-ct" @click="emit('like')">
        <svg
          class="w-14px h-14px"
          :class="data.liked ? 'fill-danger' : 'fill-ink-3'"
          viewBox="0 0 24 24"
        >
          <path
            d="M2 10h3v11H2V10Zm6 11h7.4a2 2 0 0 0 1.9-1.4l2.6-8A2 2 0 0 0 18 8.9h-4.4l.7-3.3A1.7 1.7 0 0 0 12.6 3.6L8 10v11Z"
          />
        </svg>
        <span class="marg-lf-10">{{ data.likedTimes ?? 0 }}</span>
      </span>
      <span class="ml-15px">回答数量：{{ data.replyTimes ?? 0 }}</span>
      <span v-if="!questionId" class="ml-15px">（缺少问题 id，暂不能评论）</span>
    </div>
  </div>
</template>
