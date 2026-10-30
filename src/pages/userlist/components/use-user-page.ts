/**
 * 用户列表页的取数骨架（学员 / 教师 / 后台用户三个页面共用）。
 *
 * ── 为什么抽这个组合式函数 ───────────────────────────────────────────────────
 * 这三个页面迁移完后，"列表怎么取数"这段代码是**逐字重复**的：一行 `query`、
 * 一个 `useRequest(formatResult: unwrapData<PageDTO<T>>)`、两个 computed 兜底、
 * 五个分页 / 搜索回调。三份加起来约 120 行，改一处（比如"重置时要不要保留每页条数"）
 * 得记得改三遍 —— 这种重复不是"风格问题"，是**改漏的入口**。
 *
 * 与 `../components/query.ts`（参数收敛）和 `../components/use-user-status.ts`（启停用）
 * 是同一类东西：这一段逻辑只跟"列表页"有关，跟"学员/教师/员工"无关，所以放在
 * `userlist/components` 下给三个页面共用。
 *
 * ── 为什么仍然用 `useRequest` 而不是手写 ─────────────────────────────────────
 * 三个接口（`GET /user/v2/{students,teachers,staffs}/page`）只有行类型不同，请求形状完全一致，
 * 正是 `useRequest` 最划算的场景：loading 的起落、并发覆盖（快速连点翻页时只认最后一次）
 * 都由它保证，不需要每个页面各写一遍 `loading.value = true / finally = false`。
 *
 * ⚠️ 这里**不能**加 `initialData`：vue-hooks-plus 2.4.3 的 `formatResult + initialData`
 * 组合重载把 `initialData` 声明成**服务端原始返回**（`ApiResponse<PageDTO<T>>`）而不是格式化
 * 之后的类型，两者同时写必然 `TS2769 No overload matches this call`。
 * 首屏兜底改在下面的 `rows` / `total` 里做：后端不可用时就是空表 + 0 条，页面不白屏。
 *
 * ⚠️ 泛型 `T` 是**行类型**：调用方写 `useUserPage(getStudentPage)` 时由服务函数的返回类型反推，
 * 不需要（也不应该）手写 `<StudentPageVO>` —— 手写就会和接口的真实行类型脱钩。
 */
import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { useRequest } from 'vue-hooks-plus'

import type { ApiResponse, PageDTO } from '@/api/types'
import { unwrapData } from '@/api/types'
import type { UserPageQuery } from '@/api/user'

import { buildUserPageParams } from './query'

/** 三个分页接口的返回形状完全一致，只有行类型不同 */
type UserPageService<T> = (params: UserPageQuery) => Promise<ApiResponse<PageDTO<T>>>

export interface UserPage<T> {
  /** 查询条件（`v-model` 给 `Search` 子组件；分页参数名必须是 `pageNo` / `pageSize`） */
  query: Ref<UserPageQuery>
  /** 表格行（接口失败时是空数组，页面不白屏） */
  rows: ComputedRef<T[]>
  /** 总条数（接口失败时是 0，分页器随之隐藏） */
  total: ComputedRef<number>
  /** 取数中（直接透给 `Search` / `TableList` 的 `loading`） */
  loading: Readonly<Ref<boolean>>
  /** 原样重取当前页（行内动作成功后刷新用） */
  refresh: () => void
  /** 搜索：回到第一页再取数 */
  search: () => void
  /** 重置：清空筛选条件并回到第一页（保留每页条数，与老项目 `resetFields` 效果一致） */
  reset: () => void
  /** 翻页 */
  changePage: (page: number) => void
  /** 改每页条数：条数变了就必须回第一页，否则会停在一个不存在的页上 */
  changeSize: (size: number) => void
}

/**
 * @param service 该页面对应的分页接口（`getStudentPage` / `getTeacherPage` / `getStaffPage`）
 */
export function useUserPage<T>(service: UserPageService<T>): UserPage<T> {
  const query = ref<UserPageQuery>({ pageNo: 1, pageSize: 10 })

  const { data, loading, run } = useRequest(() => service(buildUserPageParams(query.value)), {
    formatResult: unwrapData<PageDTO<T>>,
  })

  const rows = computed<T[]>(() => data.value?.list ?? [])
  const total = computed<number>(() => data.value?.total ?? 0)

  /** `run()` 返回 Promise，这里不做等待（模板事件处理器不该是 async），失败提示由拦截器负责 */
  function refresh(): void {
    run()
  }

  function search(): void {
    query.value.pageNo = 1
    refresh()
  }

  function reset(): void {
    query.value = { pageNo: 1, pageSize: query.value.pageSize ?? 10 }
    refresh()
  }

  function changePage(page: number): void {
    query.value.pageNo = page
    refresh()
  }

  function changeSize(size: number): void {
    query.value.pageSize = size
    query.value.pageNo = 1
    refresh()
  }

  return { query, rows, total, loading, refresh, search, reset, changePage, changeSize }
}
