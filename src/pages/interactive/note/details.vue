<script setup lang="ts">
/**
 * 笔记详情（迁移自 `tj-admin/src/pages/note/details.vue` + `components/{BaseInfo,Result}.vue`）。
 *
 * 与老项目的差异（都是去 bug / 去臆造调用）：
 *   - 老项目拿到详情后调用 `getCourseOrderData(fromData.orderDetailId)` —— 该函数只存在于
 *     `order/details.vue` 与 `refund/details.vue`，本页面既没定义也没 import，笔记一加载成功就
 *     `ReferenceError`（见 docs/tj-admin-inventory.md §2.5.2）。这里**不复刻**这个跳订单的分支：
 *     后端 `NoteAdminDetailVO` 也不返回 `orderDetailId`，想做也做不了；
 *   - 老项目保存成功时引用了未声明的 `msg`（又一个 `ReferenceError`），这里直接用固定成功文案；
 *   - 老项目"所属章节"渲染成 `chapterName/chapterName`（章名写了两遍，应为 `sectionName`），这里修正；
 *   - 老项目表单校验的字段名（`folded`）与绑定字段（`hidden`）不一致，校验其实永远不通过，
 *     这里保留"必须选一个展示状态"的语义 —— 单选框用 Boolean，默认值来自接口，不存在未选中的情况。
 *
 * id 走 `?id=` 且**原样当字符串**用（雪花号转 Number 会丢精度）；缺失时整页空状态、不发请求。
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import { getNoteDetail, hideNote, type NoteAdminDetailVO } from '@/api/note'
import { unwrapData } from '@/api/types'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import { formatSeconds, formatTimeOrdinary } from '@/utils/datetime'
import { joinChapterSection } from '../components/table-helpers'

// 详情页不从菜单进入（菜单是 `src/config/menu.ts` 里的显式表，这里标记只为表明意图）
definePage({ meta: { title: '笔记详情', hidden: true } })

const route = useRoute()
const router = useRouter()

/** 笔记 id：字符串原样使用，缺失时走空状态 */
const id = computed<string>(() => (typeof route.query.id === 'string' ? route.query.id : ''))
const hasId = computed<boolean>(() => id.value !== '')

const {
  data: detail,
  loading,
  run: loadDetail,
} = useRequest(() => getNoteDetail(id.value), {
  manual: true,
  formatResult: unwrapData<NoteAdminDetailVO>,
})

/** 审批单选框绑定值：接口字段是 Boolean，这里用本地 ref 存，提交时直接用它 */
const hidden = ref(false)
const saving = ref(false)

/** 引用人信息（后端给的是用户名数组，空数组时显示"暂无"） */
const gathersText = computed<string>(() =>
  detail.value?.gathers?.length ? detail.value.gathers.join('、') : '暂无',
)

/** 详情到达后同步一次单选框（只跟着接口数据走，用户手动切换不会被覆盖） */
watch(
  () => detail.value?.hidden,
  (value) => {
    hidden.value = value === true
  },
)

/** id 有值（含首屏）就取数；为空时一个请求都不发 */
watch(
  id,
  (value) => {
    if (value) loadDetail()
  },
  { immediate: true },
)

/** 保存并返回：按单选框调用隐藏/显示，成功后回列表页 */
async function handleSubmit(): Promise<void> {
  if (saving.value) return
  saving.value = true
  try {
    await hideNote(id.value, hidden.value)
    ElMessage.success('恭喜你，操作成功！')
    handleBack()
  } catch {
    // 失败提示由 axios 响应拦截器统一处理
  } finally {
    saving.value = false
  }
}

function handleBack(): void {
  void router.push('/interactive/note')
}
</script>

<template>
  <div v-if="!hasId" class="page-card">
    <el-empty description="缺少笔记 id，请从笔记管理列表进入" />
  </div>

  <div v-else>
    <!-- 首次请求用详情骨架；已有内容再次刷新时保留内容，不替换成空白遮罩。 -->
    <SkeletonBlock v-if="loading && !detail" variant="descriptions" :rows="6" :column-count="2" />
    <div v-else class="page-card min-h-140px">
      <template v-if="detail">
        <div class="ft-16 ft-wt-600 marg-bt-15">笔记课程信息</div>
        <el-descriptions :column="3" border>
          <el-descriptions-item label="ID编号">{{ detail.id }}</el-descriptions-item>
          <el-descriptions-item label="课程分类">
            {{ detail.categoryNames ?? '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="所属章节">
            {{ joinChapterSection(detail.chapterName, detail.sectionName) || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="所选时间">
            {{ formatSeconds(detail.noteMoment) }}
          </el-descriptions-item>
          <el-descriptions-item label="被引用次数">{{
            detail.usedTimes ?? 0
          }}</el-descriptions-item>
          <el-descriptions-item label="是否展示">
            {{ detail.hidden ? '隐藏' : '显示' }}
          </el-descriptions-item>
        </el-descriptions>

        <div class="ft-16 ft-wt-600 marg-bt-15 mt-20px">笔记内容</div>
        <el-descriptions :column="3" border>
          <el-descriptions-item label="笔记作者">{{
            detail.authorName ?? '-'
          }}</el-descriptions-item>
          <el-descriptions-item label="作者手机号">
            {{ detail.authorPhone ?? '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="笔记发布时间">
            {{ formatTimeOrdinary(detail.createTime) ?? '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="引用人信息" :span="3">{{
            gathersText
          }}</el-descriptions-item>
          <el-descriptions-item label="笔记内容" :span="3">
            {{ detail.content ?? '-' }}
          </el-descriptions-item>
        </el-descriptions>
      </template>
      <el-empty v-else description="未获取到笔记信息" />
    </div>

    <!-- 审批操作 -->
    <div class="page-card">
      <div class="ft-16 ft-wt-600 marg-bt-15">审批操作</div>
      <el-form label-width="150px">
        <el-form-item label="用户端是否展示：">
          <el-radio-group v-model="hidden">
            <el-radio :value="false">显示</el-radio>
            <el-radio :value="true">隐藏</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
    </div>

    <div class="page-card fx-ct">
      <el-button @click="handleBack">返回</el-button>
      <el-button type="primary" :loading="saving" @click="handleSubmit">保存并返回</el-button>
    </div>
  </div>
</template>
