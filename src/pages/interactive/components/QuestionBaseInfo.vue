<script setup lang="ts">
/**
 * 问题详情头部（迁移自 `tj-admin/src/pages/interactive/components/BaseInfo.vue`）。
 *
 * 与老项目的差异：
 *   - 老项目显示/隐藏按钮读的是 `baseData.folded`（`QuestionAdminVO` 里没有这个字段），
 *     结果是"隐藏"永远走确认框、"显示"永远走不到；这里统一按真实字段 `hidden` 判断
 *     （见 docs/tj-admin-inventory.md §2.4.2）；
 *   - 隐藏成功后的提示沿用老项目文案"恭喜你，操作成功！"，并向上抛出 `updated` 让页面刷新详情与回答列表。
 */
import { ElMessage, ElMessageBox } from 'element-plus'

import { hideQuestion, type QuestionAdminVO } from '@/api/qa'
import { formatTimeOrdinary } from '@/utils/datetime'
import { joinChapterSection } from './table-helpers'

const props = defineProps<{
  /** 问题详情（来自 `GET /learning/v2/admin/questions/{id}`） */
  data: QuestionAdminVO
}>()

const emit = defineEmits<{
  /** 隐藏/显示成功：页面需要同时刷新详情与回答列表 */
  (e: 'updated'): void
  /** 点击"我来回复"：弹层由页面持有 */
  (e: 'reply'): void
}>()

/** 隐藏 / 显示：隐藏会连带隐藏回答和评价，先确认；显示直接调 */
async function handleToggleHidden(): Promise<void> {
  const nextHidden = !props.data.hidden

  if (nextHidden) {
    try {
      await ElMessageBox.confirm('此操作将隐藏该条提问及所属的回答和评价，是否继续隐藏？', '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning',
      })
    } catch {
      return // 用户取消
    }
  }

  try {
    await hideQuestion(props.data.id, nextHidden)
    ElMessage.success('恭喜你，操作成功！')
    emit('updated')
  } catch {
    // 失败提示由 axios 响应拦截器统一处理
  }
}
</script>

<template>
  <div class="page-card">
    <div class="fx-al-ct marg-bt-10">
      <img
        v-if="data.userIcon"
        :src="data.userIcon"
        class="w-32px h-32px marg-rt-10 rounded-full"
        alt=""
      />
      <span class="ft-14">{{ data.userName ?? '匿名学员' }}</span>
    </div>

    <div class="fx-sb fx-al-ct marg-bt-10">
      <span class="ft-16 ft-wt-600">{{ data.title ?? '（无标题）' }}</span>
      <div>
        <el-button type="primary" @click="emit('reply')">我来回复</el-button>
        <el-button @click="handleToggleHidden">{{ data.hidden ? '显示' : '隐藏' }}</el-button>
      </div>
    </div>

    <div class="ft-14 ft-cl-2">提问时间：{{ formatTimeOrdinary(data.createTime) ?? '-' }}</div>
    <div class="ft-14 mt-10px">{{ data.description }}</div>

    <ul class="fx-wp ft-14 ft-cl-2 mt-15px">
      <li class="w-1/3 mb-8px">课程分类：{{ data.categoryName ?? '-' }}</li>
      <li class="w-1/3 mb-8px">课程名称：{{ data.courseName ?? '-' }}</li>
      <li class="w-1/3 mb-8px">课程负责老师：{{ data.teacherName ?? '-' }}</li>
      <li class="w-1/3 mb-8px">
        所属章节：{{ joinChapterSection(data.chapterName, data.sectionName) || '-' }}
      </li>
      <li class="w-1/3 mb-8px">回答数量：{{ data.answerTimes ? data.answerTimes : '暂无' }}</li>
      <li class="w-1/3 mb-8px">用户端状态：{{ data.hidden ? '隐藏' : '显示' }}</li>
    </ul>
  </div>
</template>
