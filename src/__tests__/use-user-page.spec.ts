/**
 * `useUserPage`（学员 / 教师 / 后台用户三个列表页共用的取数骨架）单元测试。
 *
 * 为什么值得写：这个组合式函数被三个**入口页面**共用，一旦 `useRequest` 的自动执行、
 * 参数收敛或分页回写的口径变了，坏的是整整三个页面 —— 而这三个页面都要后端在跑才能手点，
 * 本地 e2e 覆盖不到。所以这里用一个假接口把"取数 / 翻页 / 搜索 / 重置 / 失败兜底"钉住。
 *
 * ⚠️ 断言的是**发给接口的参数**，不是内部状态：`buildUserPageParams` 那套
 * "空值不传、条件只在有值时带"的规则是老项目踩过坑的地方（见 `query.ts` 注释）。
 */
import { describe, expect, it, vi } from 'vite-plus/test'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'

import type { ApiResponse, PageDTO } from '@/api/types'
import type { UserPageQuery } from '@/api/user'

import { useUserPage, type UserPage } from '../pages/userlist/components/use-user-page'

interface Row {
  id: string
  name?: string
}

type RowService = (params: UserPageQuery) => Promise<ApiResponse<PageDTO<Row>>>

/** 构造一个假的用户分页接口：记录每次收到的参数，固定返回 12 条（两页） */
function createService(): { service: RowService; calls: UserPageQuery[] } {
  const calls: UserPageQuery[] = []
  const service: RowService = (params) => {
    calls.push(params)
    return Promise.resolve({
      code: 200,
      data: { total: 12, pages: 2, list: [{ id: `${params.pageNo}-1`, name: 'a' }] },
    })
  }
  return { service, calls }
}

/**
 * 把组合式函数挂到一个空组件上再跑 —— **必须在 `setup()` 里调用**：
 * `useRequest` 内部要 `inject` 与 `onScopeDispose`，在组件外调用会拿不到
 * effect scope（控制台报警告，`onScopeDispose` 的清理也不生效），测出来的行为不可信。
 */
function mountPage(service: RowService): { page: UserPage<Row>; unmount: () => void } {
  const holder: { page?: UserPage<Row> } = {}
  const wrapper = mount(
    defineComponent({
      setup() {
        holder.page = useUserPage(service)
        return () => h('div')
      },
    }),
  )
  if (!holder.page) throw new Error('setup 没有执行，拿不到 useUserPage 的返回值')
  return { page: holder.page, unmount: () => wrapper.unmount() }
}

/** 等 `useRequest` 内部那串 Promise 微任务跑完 */
async function flush(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await nextTick()
}

describe('useUserPage', () => {
  it('挂载后自动取第一页，并把 list / total 落到 ref 上', async () => {
    const { service, calls } = createService()
    const { page, unmount } = mountPage(service)
    await flush()

    expect(calls).toEqual([{ pageNo: 1, pageSize: 10 }])
    expect(page.rows.value).toEqual([{ id: '1-1', name: 'a' }])
    expect(page.total.value).toBe(12)
    expect(page.loading.value).toBe(false)
    unmount()
  })

  it('翻页 / 改每页条数：条数一变必须回到第一页', async () => {
    const { service, calls } = createService()
    const { page, unmount } = mountPage(service)
    await flush()

    page.changePage(2)
    await flush()
    expect(calls[calls.length - 1]).toEqual({ pageNo: 2, pageSize: 10 })

    // 停在原页码会请求到"不存在的第 2 页"，所以条数一变就回第一页
    page.changeSize(20)
    await flush()
    expect(calls[calls.length - 1]).toEqual({ pageNo: 1, pageSize: 20 })
    unmount()
  })

  it('搜索回到第一页，重置清空条件但保留每页条数', async () => {
    const { service, calls } = createService()
    const { page, unmount } = mountPage(service)
    await flush()

    page.changeSize(30)
    await flush()
    page.query.value.name = '张三'
    page.query.value.phone = '13800000000'
    page.changePage(3)
    await flush()

    // 搜索：保留条件、只重置页码
    page.search()
    await flush()
    expect(calls[calls.length - 1]).toEqual({
      pageNo: 1,
      pageSize: 30,
      name: '张三',
      phone: '13800000000',
    })

    // 重置：条件全部丢掉（空串由 `buildUserPageParams` 拦掉，不会发 `name=`），每页条数保留
    page.reset()
    await flush()
    expect(calls[calls.length - 1]).toEqual({ pageNo: 1, pageSize: 30 })
    unmount()
  })

  it('接口失败时给出空表 + 0 条，页面不白屏（也不抛异常）', async () => {
    // `useRequest` 在没有 `onError` 时会把错误 `console.error` 出来，测试里静音掉
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const failing: RowService = () => Promise.reject(new Error('后端未启动'))
    const { page, unmount } = mountPage(failing)
    await flush()

    expect(page.rows.value).toEqual([])
    expect(page.total.value).toBe(0)
    expect(page.loading.value).toBe(false)
    unmount()
    spy.mockRestore()
  })
})
