<script setup lang="ts">
/**
 * 选择题目弹窗（向导第 4 步用）。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/topic/SetTopic.vue`：
 * 标题「选择题目」，`el-transfer` 左右穿梭（题目库 / 已选题目），题目名称与题目分类两个筛选条件，
 * 已选条数上限 40，保存时把「题目 id 列表 + 总分」交回父组件。
 *
 * ⚠️ 题目列表接口（`GET /exam/v2/questions/page`）**内联调用**，不新建 `src/api/exam.ts`：
 * 题库模块（`/title`）由另一个任务负责，本模块只借用它的只读列表接口。
 * 参数口径以 `docs/api-controllers.md` §2.0 的 `QuestionPageQuery{cateIds,keyword,...}` 为准 ——
 * 老项目传的 `thirdCateIds` / `name` 字段后端并不存在（那是旧版接口的写法）。
 *
 * 与老项目的差异：
 *   1. 老项目靠"鼠标悬停某一行 → 调详情接口 → 弹 popover 显示答案解析"来展示题目信息，
 *      这里直接显示后端在列表里就返回的 `score`（总分需要它），不做逐行详情请求；
 *   2. 老项目题目分类是多选级联再拼成 `thirdCateIds`，这里改成单选（后端 `cateIds` 本来就是列表，
 *      单选足够，且不会让人误以为"多选是并集还是交集"）。
 */
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useRequest } from 'vue-hooks-plus'

import { getSimpleCategoryTree, type SimpleCategoryVO } from '@/api/category'
import { EXAM_API_PREFIX } from '@/api/prefix'
import { unwrapData, type ApiResponse, type Id, type PageDTO } from '@/api/types'
import request from '@/utils/request'

import { toCascaderOptions, type CategoryCascaderOption } from '../types'

/** `QuestionPageVO`：题目列表行（tj-exam） */
interface QuestionVO {
  id: Id
  name?: string
  type?: number
  categories?: string[]
  difficulty?: number
  score?: number
  useTimes?: number
  answerTimes?: number
  updater?: string
  updateTime?: string
}

/** 单次最多选 40 题（老项目硬上限，后端也会校验） */
const MAX_SUBJECTS = 40

const visible = defineModel<boolean>('visible', { required: true })

const props = defineProps<{
  /** 已绑定的题目 id（打开弹窗时回显到右侧） */
  selectedIds: Id[]
}>()

const emit = defineEmits<{
  (e: 'confirm', payload: { ids: Id[]; totalScore: number }): void
}>()

const keyword = ref('')
const cateId = ref<Id | undefined>(undefined)
/** 右侧已选题目 */
const selected = ref<Id[]>([])
/** 题目 id → 分值：换关键词/翻页后仍能算总分 */
const scoreMap = ref(new Map<string, number>())

/** 题目分类（三级级联，单选） */
const { data: categoryData } = useRequest(() => getSimpleCategoryTree(true), {
  // 只用 formatResult（该库 formatResult + initialData 的重载不成立，见 course/index.vue 注释）
  formatResult: unwrapData<SimpleCategoryVO[]>,
})
const categoryOptions = computed<CategoryCascaderOption[]>(() =>
  toCascaderOptions(categoryData.value ?? []),
)

function fetchQuestions(): Promise<ApiResponse<PageDTO<QuestionVO>>> {
  return request.get(`${EXAM_API_PREFIX}/v2/questions/page`, {
    params: {
      pageNo: 1,
      pageSize: 200,
      sortBy: 'update_time',
      isAsc: false,
      keyword: keyword.value.trim() || undefined,
      // 后端是 `List<Long> cateIds`：传逗号分隔的字符串最稳（axios 默认会把数组序列化成 `cateIds[]=`，
      // Spring 不认这种带方括号的键名）
      cateIds: cateId.value === undefined ? undefined : String(cateId.value),
    },
  })
}

const { data, loading, run } = useRequest(fetchQuestions, {
  // 弹窗没打开就别拉题目：`manual` + 打开时 `run()`（下面 watch visible 里）
  manual: true,
  // 显式泛型：TNB/tsgo 下省掉泛型会把 data 推成 {}（见 conventions §4）。
  // 不用 initialData：该库 formatResult + initialData 的重载不成立（见 course/index.vue 注释）
  formatResult: unwrapData<PageDTO<QuestionVO>>,
})

const rows = computed<QuestionVO[]>(() => data.value?.list ?? [])

/** 穿梭框数据：key / label 直接用题目 id 与名称 */
const transferData = computed(() =>
  rows.value.map((row) => ({ key: row.id, label: row.name ?? '' })),
)

/** 已选总分：优先用已加载列表里的分值 */
const totalScore = computed(() =>
  selected.value.reduce<number>((sum, id) => sum + (scoreMap.value.get(String(id)) ?? 0), 0),
)

watch(
  data,
  (page) => {
    for (const row of page?.list ?? []) {
      scoreMap.value.set(String(row.id), row.score ?? 0)
    }
  },
  { immediate: true },
)

/** 每次打开：回显已选、清空筛选、重新拉题目 */
watch(visible, (opened) => {
  if (!opened) return
  selected.value = [...props.selectedIds]
  keyword.value = ''
  cateId.value = undefined
  run()
})

function handleCateChange(value: unknown): void {
  // 级联回传的是路径数组，题目只认三级分类 → 取路径最后一项
  if (Array.isArray(value) && value.length > 0) {
    const last = value[value.length - 1]
    cateId.value = typeof last === 'string' || typeof last === 'number' ? last : undefined
    return
  }
  cateId.value = undefined
}

/** 超过 40 条时拒绝这次变更（`model-value` 是受控的，UI 会退回原状态） */
function handleTransferChange(value: unknown): void {
  const next = Array.isArray(value)
    ? value.filter((item): item is Id => typeof item === 'string' || typeof item === 'number')
    : []

  if (next.length > MAX_SUBJECTS) {
    ElMessage.error(`最多选择${MAX_SUBJECTS}条数据！`)
    return
  }
  selected.value = next
}

function handleSubmit(): void {
  if (selected.value.length === 0) {
    ElMessage.error('已选题目为空，请设置测试题目！')
    return
  }
  emit('confirm', { ids: [...selected.value], totalScore: totalScore.value })
  visible.value = false
}
</script>

<template>
  <el-dialog v-model="visible" title="选择题目" width="1094px">
    <el-form :inline="true" @submit.prevent>
      <el-form-item label="题目分类">
        <el-cascader
          :model-value="cateId"
          :options="categoryOptions"
          placeholder="请选择"
          clearable
          @update:model-value="handleCateChange"
        />
      </el-form-item>
      <el-form-item label="题目名称">
        <el-input v-model="keyword" placeholder="请输入" clearable />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="loading" @click="run()">搜索</el-button>
      </el-form-item>
    </el-form>

    <div class="fx-sb marg-bt-10 ft-14">
      <span>已选题目：{{ selected.length }}/{{ MAX_SUBJECTS }}</span>
      <span>总分：{{ totalScore }}分</span>
    </div>

    <div v-loading="loading" class="subject-transfer">
      <el-transfer
        :model-value="selected"
        :data="transferData"
        :titles="['题目库', '已选题目']"
        filterable
        filter-placeholder="请输入题目名称"
        @update:model-value="handleTransferChange"
      />
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="handleSubmit">保存</el-button>
    </template>
  </el-dialog>
</template>

<style lang="scss" scoped>
/* 穿梭框面板高度：el-transfer 没有 height 属性（老项目写的 `height="500"` 是个无效属性），
   只能通过内部面板元素控制 */
.subject-transfer {
  :deep(.el-transfer-panel__body) {
    height: 420px;
  }

  :deep(.el-transfer-panel__list) {
    height: 100%;
  }
}
</style>
