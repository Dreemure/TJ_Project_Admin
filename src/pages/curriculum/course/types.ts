/**
 * 课程模块的 **UI 层**共享类型 / 常量。
 *
 * 为什么不放 `src/api/course.ts`：这些是页面之间的通信结构与展示常量（筛选区 → 列表页、
 * 向导父页 → 子步骤），不是后端 DTO；混进 api 层会让"接口契约"和"页面契约"分不清。
 */
import type { SimpleCategoryVO } from '@/api/category'
import type { Id } from '@/api/types'

/** 课程筛选区向上透传的条件（`components/Search.vue` → `index.vue`） */
export interface CourseSearchPayload {
  /**
   * 级联选择器选中的分类路径：可能只选到一级 / 二级，后端三个参数都收。
   *
   * 用 `Id`（number | string）而不是 `number`：分类 id 也是雪花号，
   * 后端序列化成字符串，`Number()` 会精度丢失。
   */
  categoryPath?: Id[]
  /** 售卖模式：0 免费 / 1 付费；不传表示全部 */
  freeMode?: number
  /** 课程名称关键字 */
  keyword?: string
  /** 更新时间区间（`YYYY-MM-DD HH:mm:ss`） */
  dateRange?: [string, string] | null
}

/** 向导保存动作：`next` 保存并下一步 / `getback` 保存并返回列表 */
export type WizardSaveMode = 'next' | 'getback'

/** 向导步骤下标（0 基），与 `WIZARD_STEPS` 一一对应 */
export type WizardStep = 0 | 1 | 2 | 3 | 4

/** 向导 5 步的标题（与老项目 `stepData` 的中文一致），**下标就是 `active`** */
export const WIZARD_STEPS = ['基本信息', '课程目录', '课程视频', '课程题目', '课程老师'] as const

/** 取步骤标题：下标越界时给空串，避免页面上出现 undefined */
export function wizardStepTitle(step: number): string {
  return WIZARD_STEPS[step] ?? ''
}

/** 把任意数字收敛成合法的步骤下标（越界就贴到 0 或 4） */
export function toWizardStep(step: number): WizardStep {
  const clamped = Math.min(Math.max(Math.trunc(step), 0), WIZARD_STEPS.length - 1)
  return clamped as WizardStep
}

/**
 * 向导子步骤通过 `defineExpose` 暴露给父页的能力。
 *
 * 父页只用到"保存"这一个方法，所以显式声明这个窄接口，
 * 不依赖 `ComponentExposed`（vue 3.5 的 `vue` 包并没有导出它）。
 */
export interface StepSubmitter {
  submit: (mode: WizardSaveMode) => Promise<void>
}

/**
 * 级联选择器选项结构。
 *
 * 用 **type alias 而不是 interface**：`el-cascader` 的 `options` 是
 * `CascaderOption[]`（`interface CascaderOption extends Record<string, unknown>`），
 * 而 interface 没有隐式索引签名，直接把自己的树结构传进去会报"不可赋值"。
 */
export type CategoryCascaderOption = {
  value: Id
  label: string
  children?: CategoryCascaderOption[]
}

/** 分类树 → 级联选择器选项（顺带把后端的 `id/name/children` 换成 cascader 认的 `value/label/children`） */
export function toCascaderOptions(list: SimpleCategoryVO[]): CategoryCascaderOption[] {
  return list.map((item) => ({
    value: item.id,
    label: item.name ?? '',
    children: item.children ? toCascaderOptions(item.children) : undefined,
  }))
}
