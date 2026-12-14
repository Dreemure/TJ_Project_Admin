<script setup lang="ts">
/**
 * 教师端主观题人工批阅列表（`/review`）。
 *
 * 默认筛选「待批阅」（`status = 2`，按交卷时间升序先交先批），支持切换到「已批阅」或「全部」，
 * 以及按课程 ID 筛选。点击行操作进入 `/review/detail?id=<recordId>` 进行逐题打分或查看批阅结果。
 */
import { computed, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { useRequest } from 'vue-hooks-plus'

import {
  EXAM_REVIEW_STATUS,
  EXAM_REVIEW_STATUS_OPTIONS,
  queryExamReviewPage,
  type ExamReviewPageQuery,
  type ExamReviewRecordVO,
  type ExamReviewStatus,
} from '@/api/examReview'
import { unwrapData, type PageDTO } from '@/api/types'
import type { SkeletonColumn } from '@/components/skeleton'
import { formatTime } from '@/utils/datetime'

definePage({ meta: { title: '主观题批阅' } })

const COLUMNS: SkeletonColumn[] = [
  { width: 70 },
  { minWidth: 180 },
  { minWidth: 180 },
  { minWidth: 120 },
  { width: 90 },
  { width: 100 },
  { width: 120 },
  { width: 100 },
  { minWidth: 170 },
  { minWidth: 170 },
  { width: 110 },
]

const router = useRouter()

interface ReviewFilterForm {
  status?: ExamReviewStatus
  courseId: string
  pageNo: number
  pageSize: number
}

const query = reactive<ReviewFilterForm>({
  status: EXAM_REVIEW_STATUS.PENDING,
  courseId: '',
  pageNo: 1,
  pageSize: 10,
})

const requestParams = computed<ExamReviewPageQuery>(() => {
  const trimmedCourse = query.courseId.trim()
  return {
    status: query.status,
    courseId: trimmedCourse || undefined,
    pageNo: query.pageNo,
    pageSize: query.pageSize,
  }
})

const { data, loading, refresh } = useRequest(() => queryExamReviewPage(requestParams.value), {
  formatResult: unwrapData<PageDTO<ExamReviewRecordVO>>,
})

const rows = computed<ExamReviewRecordVO[]>(() => data.value?.list ?? [])
const total = computed<number>(() => data.value?.total ?? 0)

function toReviewRow(row: Record<PropertyKey, unknown>): ExamReviewRecordVO {
  return row as unknown as ExamReviewRecordVO
}

function dateFormatter(row: Record<string, unknown>, column: { property?: string }): string {
  return formatTime(row, column) ?? '--'
}

function reload(): void {
  query.pageNo = 1
  void refresh()
}

function handleReset(): void {
  query.status = EXAM_REVIEW_STATUS.PENDING
  query.courseId = ''
  reload()
}

function handlePageChange(page: number): void {
  query.pageNo = page
  void refresh()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNo = 1
  void refresh()
}

function goDetail(row: ExamReviewRecordVO): void {
  void router.push({ path: '/review/detail', query: { id: String(row.id) } })
}

function examTypeLabel(type?: number): string {
  return type === 1 ? '练习' : '考试'
}

function isPending(row: ExamReviewRecordVO): boolean {
  return row.status === EXAM_REVIEW_STATUS.PENDING
}
</script>

<template>
  <div>
    <!-- 查询区 -->
    <div class="page-card query-form">
      <el-form :inline="true" :model="query">
        <el-form-item label="批阅状态">
          <el-select
            v-model="query.status"
            clearable
            placeholder="全部状态"
            style="width: 150px"
            @change="reload"
          >
            <el-option
              v-for="item in EXAM_REVIEW_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="课程 ID">
          <el-input
            v-model="query.courseId"
            placeholder="按课程 ID 筛选（可选）"
            clearable
            style="width: 220px"
            @keyup.enter="reload"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="reload">搜索</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </div>

    <!-- 表格区 -->
    <div class="page-card">
      <SkeletonBlock
        v-if="loading && rows.length === 0"
        variant="table"
        :columns="COLUMNS"
        :rows="query.pageSize"
      />

      <el-table v-else v-loading="loading" :data="rows" border stripe>
        <el-table-column type="index" label="序号" width="70" align="center" />
        <el-table-column label="课程名称" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ row.courseName || '--' }}</template>
        </el-table-column>
        <el-table-column label="考试 / 小节" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ row.examName || row.sectionName || '--' }}</template>
        </el-table-column>
        <el-table-column label="学员" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.userName || (row.userId ? `ID: ${row.userId}` : '--') }}
          </template>
        </el-table-column>
        <el-table-column label="类型" width="90" align="center">
          <template #default="{ row }">{{ examTypeLabel(row.examType) }}</template>
        </el-table-column>
        <el-table-column prop="subjectiveCount" label="主观题数" width="100" align="center" />
        <el-table-column label="得分 / 总分" width="130" align="center">
          <template #default="{ row }">
            <span>{{ row.score ?? 0 }} / {{ row.totalScore ?? 0 }}</span>
          </template>
        </el-table-column>
        <el-table-column label="批阅状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag v-if="isPending(toReviewRow(row))" type="warning" effect="light">待批阅</el-tag>
            <el-tag v-else type="success" effect="light">已批阅</el-tag>
          </template>
        </el-table-column>
        <el-table-column
          prop="commitTime"
          label="交卷时间"
          min-width="170"
          :formatter="dateFormatter"
        />
        <el-table-column
          prop="reviewTime"
          label="批阅时间"
          min-width="170"
          :formatter="dateFormatter"
        />
        <el-table-column label="操作" fixed="right" width="110" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click="goDetail(toReviewRow(row))">
              {{ isPending(toReviewRow(row)) ? '去批阅' : '查看详情' }}
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无待批阅或已批阅的试卷" />
        </template>
      </el-table>

      <el-pagination
        v-if="total > 0"
        class="marg-tp-15 fx-ct"
        layout="total, sizes, prev, pager, next, jumper"
        :total="total"
        :current-page="query.pageNo"
        :page-size="query.pageSize"
        :page-sizes="[10, 20, 30, 50]"
        @current-change="handlePageChange"
        @size-change="handleSizeChange"
      />
    </div>
  </div>
</template>
