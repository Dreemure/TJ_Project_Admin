<script setup lang="ts">
/**
 * 课程详情（只读）—— 迁移自 `tj-admin/src/pages/curriculum/course/details.vue`。
 *
 * 入口是课程列表的「查看」动作（老项目 `row.status === 2 || 4` 时才显示查看）。
 * 老项目的详情页把「基本信息 / 目录 / 视频 / 题目 / 老师」做成一排只读面板，
 * 这里保持同样的信息分组，但：
 *   - 数据全部来自真实接口（`baseInfo` / `catas` / `teachers` / `subjects`），
 *     老项目那一屏里混着写死的示例数据与演示老师块，不搬；
 *   - `coureScore` 是后端字段名里的拼写错误，照抄不要改（改了就拿不到值）。
 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'

import {
  getCourseBaseInfo,
  getCourseCatalogue,
  getCourseSubjectList,
  getCourseTeachers,
  type CataSimpleSubjectVO,
  type CataVO,
  type CourseBaseInfoVO,
  type CourseTeacherVO,
} from '@/api/course'
import { fenToYuan, sameId } from '@/api/types'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import { formatDateTime, formatSeconds } from '@/utils/datetime'
import { sanitizeHtml } from '@/utils/sanitizeHtml'

definePage({
  meta: {
    title: '课程详情',
  },
})

interface SectionRow {
  id?: string | number | null
  name?: string
  index?: number | null
  type?: number
  mediaName?: string
  mediaDuration?: number
  trailer?: boolean
}

const route = useRoute()
const router = useRouter()

/** 雪花 id：一律当字符串处理，禁止数值化 */
const courseId = computed<string>(() => String(route.query.id ?? ''))

const loading = ref(false)
const baseInfo = ref<CourseBaseInfoVO | null>(null)
const chapters = ref<CataVO[]>([])
const teachers = ref<CourseTeacherVO[]>([])
const subjectList = ref<CataSimpleSubjectVO[]>([])

/** 课程状态字典（与列表页保持一致：1 待上架 / 2 已上架 / 3 已下架 / 4 已完结） */
const STATUS_LABEL: Record<number, string> = {
  1: '待上架',
  2: '已上架',
  3: '已下架',
  4: '已完结',
}

/**
 * 把目录摊平成「章 → 小节」两层，便于用 el-table 展示。
 *
 * 后端 `CataVO` 是任意深度嵌套（章下面才挂小节），表格需要一个稳定的层级标识，
 * 所以这里显式拍平成带 `parentIndex` 的行，而不是在模板里递归。
 */
const catalogueRows = computed(() => {
  const rows: Array<SectionRow & { parentIndex?: number; isChapter: boolean }> = []
  chapters.value.forEach((chapter, chapterIndex) => {
    rows.push({
      id: chapter.id,
      name: chapter.name,
      index: chapter.index,
      type: chapter.type,
      isChapter: true,
      parentIndex: chapterIndex + 1,
    })
    for (const section of chapter.sections ?? []) {
      rows.push({
        id: section.id,
        name: section.name,
        index: section.index,
        type: section.type,
        mediaName: section.mediaName,
        mediaDuration: section.mediaDuration,
        trailer: section.trailer,
        isChapter: false,
        parentIndex: chapterIndex + 1,
      })
    }
  })
  return rows
})

/** 小节对应的题目数量（后端按 cata 聚合，`subjects` / `subjectIds` 二者取其一，查不到即 0） */
function findSubjectNum(sectionId: string | number | null | undefined): number {
  const hit = subjectList.value.find((item) => sameId(item.cataId, sectionId))
  return hit?.subjects?.length ?? hit?.subjectIds?.length ?? 0
}

async function loadDetail(): Promise<void> {
  if (!courseId.value) return

  loading.value = true
  try {
    // 四个接口互不依赖，失败一个不影响其余信息的展示（后端不可用时页面仍可打开）
    const [baseRes, cataRes, teacherRes, subjectRes] = await Promise.allSettled([
      getCourseBaseInfo(courseId.value, true),
      getCourseCatalogue({ id: courseId.value, see: true, withPractice: true }),
      getCourseTeachers(courseId.value, true),
      getCourseSubjectList(courseId.value),
    ])

    baseInfo.value = baseRes.status === 'fulfilled' ? (baseRes.value?.data ?? null) : null
    chapters.value = cataRes.status === 'fulfilled' ? (cataRes.value?.data ?? []) : []
    teachers.value = teacherRes.status === 'fulfilled' ? (teacherRes.value?.data ?? []) : []
    subjectList.value = subjectRes.status === 'fulfilled' ? (subjectRes.value?.data ?? []) : []
  } finally {
    loading.value = false
  }
}

/** 查看态也能跳去编辑（接口不支持修改时按钮禁用） */
function handleEdit(): void {
  void router.push({ path: '/curriculum/course/add', query: { id: courseId.value } })
}

function handleBack(): void {
  void router.push('/curriculum/course')
}

if (!courseId.value) {
  // 没有 id 就不发请求：直接提示并给个回列表的出口
  ElMessage.warning('缺少课程 id，无法查看详情')
} else {
  void loadDetail()
}
</script>

<template>
  <div>
    <el-empty v-if="!courseId" description="缺少课程 id，无法查看详情">
      <el-button type="primary" @click="handleBack">返回课程列表</el-button>
    </el-empty>

    <template v-else>
      <!-- 基本信息：首次请求用骨架，已有详情刷新时保留当前内容。 -->
      <SkeletonBlock
        v-if="loading && !baseInfo"
        variant="descriptions"
        :rows="10"
        :column-count="3"
      />
      <div v-else class="page-card">
        <div class="fx-sb marg-bt-15">
          <span class="ft-16 ft-wt-600">基本信息</span>
          <div>
            <el-button type="primary" :disabled="baseInfo?.canUpdate === false" @click="handleEdit">
              编辑课程
            </el-button>
            <el-button @click="handleBack">返回列表</el-button>
          </div>
        </div>

        <el-descriptions v-if="baseInfo" :column="3" border>
          <el-descriptions-item label="课程名称">{{ baseInfo.name ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="所属分类">{{
            baseInfo.cateNames ?? '-'
          }}</el-descriptions-item>
          <el-descriptions-item label="课程状态">
            {{ baseInfo.status != null ? (STATUS_LABEL[baseInfo.status] ?? baseInfo.status) : '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="售卖模式">
            {{ baseInfo.free ? '免费' : '付费' }}
          </el-descriptions-item>
          <el-descriptions-item label="课程价格">
            {{
              baseInfo.free
                ? '免费'
                : baseInfo.price != null
                  ? `￥${fenToYuan(baseInfo.price)}`
                  : '-'
            }}
          </el-descriptions-item>
          <el-descriptions-item label="有效期">
            {{
              baseInfo.validDuration === 9999 ? '永久有效' : `${baseInfo.validDuration ?? '-'} 天`
            }}
          </el-descriptions-item>
          <el-descriptions-item label="课时总数">{{
            baseInfo.cataTotalNum ?? 0
          }}</el-descriptions-item>
          <el-descriptions-item label="报名人数">{{
            baseInfo.enrollNum ?? 0
          }}</el-descriptions-item>
          <el-descriptions-item label="学习人数">{{ baseInfo.studyNum ?? 0 }}</el-descriptions-item>
          <el-descriptions-item label="退款人数">{{
            baseInfo.refundNum ?? 0
          }}</el-descriptions-item>
          <el-descriptions-item label="课程评分">
            {{ baseInfo.coureScore != null ? `${(baseInfo.coureScore / 10).toFixed(1)} 分` : '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="实付金额">
            {{ baseInfo.realPayAmount != null ? `￥${fenToYuan(baseInfo.realPayAmount)}` : '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="售卖开始">
            {{ formatDateTime(baseInfo.purchaseStartTime) ?? '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="售卖结束">
            {{ formatDateTime(baseInfo.purchaseEndTime) ?? '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="更新人">
            {{ baseInfo.updaterName ?? '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="更新时间">
            {{ formatDateTime(baseInfo.updateTime) ?? '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(baseInfo.createTime) ?? '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="已完成步骤">
            第 {{ baseInfo.step ?? 0 }} / 5 步
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!loading" description="课程信息获取失败（后端可能未启动）" />

        <div v-if="baseInfo" class="marg-tp-15">
          <el-image
            v-if="baseInfo.coverUrl"
            :src="baseInfo.coverUrl"
            :preview-src-list="[baseInfo.coverUrl]"
            fit="cover"
            class="course-cover"
          />
          <p class="ft-14 ft-cl-2 marg-tp-15">课程介绍：{{ baseInfo.introduce || '-' }}</p>
          <p class="ft-14 ft-cl-2 marg-tp-10">适用人群：{{ baseInfo.usePeople || '-' }}</p>
          <!-- 详情是富文本：后端返回 HTML 片段，渲染前先过白名单净化，防止内容注入 -->
          <div
            v-if="baseInfo.detail"
            class="course-detail marg-tp-15"
            v-html="sanitizeHtml(baseInfo.detail)"
          />
        </div>
      </div>

      <!-- 课程目录 -->
      <div class="page-card marg-tp-15">
        <span class="ft-16 ft-wt-600">课程目录</span>
        <el-table :data="catalogueRows" class="marg-tp-15" border stripe>
          <el-table-column label="序号" width="80">
            <template #default="{ row }">{{ row.index }}</template>
          </el-table-column>
          <el-table-column label="名称" min-width="260">
            <template #default="{ row }">
              <span :class="row.isChapter ? 'ft-wt-600' : ''">{{ row.name }}</span>
              <el-tag v-if="row.isChapter" class="marg-lf-10" size="small" type="info">章</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="类型" width="120">
            <template #default="{ row }">
              {{ row.isChapter ? '章节' : row.type === 3 ? '阶段考试' : '小节' }}
            </template>
          </el-table-column>
          <el-table-column label="视频" min-width="200">
            <template #default="{ row }">{{ row.mediaName ?? '-' }}</template>
          </el-table-column>
          <el-table-column label="时长" width="120">
            <template #default="{ row }">
              {{ row.mediaDuration ? formatSeconds(row.mediaDuration) : '-' }}
            </template>
          </el-table-column>
          <el-table-column label="题目数" width="100">
            <template #default="{ row }">{{
              row.isChapter ? '-' : findSubjectNum(row.id)
            }}</template>
          </el-table-column>
          <el-table-column label="可试看" width="100">
            <template #default="{ row }">{{ row.trailer ? '是' : '否' }}</template>
          </el-table-column>
          <template #empty>
            <el-empty description="暂无课程目录" />
          </template>
        </el-table>
      </div>

      <!-- 授课老师 -->
      <div class="page-card marg-tp-15">
        <span class="ft-16 ft-wt-600">授课老师</span>
        <el-table :data="teachers" class="marg-tp-15" border stripe>
          <el-table-column label="姓名" prop="name" min-width="160" />
          <el-table-column label="职称" prop="job" min-width="160" />
          <el-table-column label="是否展示" width="120">
            <template #default="{ row }">{{ row.isShow ? '展示' : '隐藏' }}</template>
          </el-table-column>
          <el-table-column label="简介" prop="intro" min-width="260" show-overflow-tooltip />
          <template #empty>
            <el-empty description="暂无授课老师" />
          </template>
        </el-table>
      </div>
    </template>
  </div>
</template>

<style lang="scss" scoped>
.course-cover {
  width: 220px;
  height: 124px;
  border-radius: 4px;
}

/* 富文本详情：后端返回的 HTML 里常带自己的字号，这里收敛一下，避免撑破布局 */
.course-detail {
  line-height: 1.7;

  :deep(img) {
    max-width: 100%;
  }
}
</style>
