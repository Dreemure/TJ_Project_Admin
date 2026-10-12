/**
 * 页签（tabs）store 单元测试。
 *
 * 页签栏是该后台最容易被改坏的地方（关闭当前页之后该跳到哪一页、工作台能不能被关掉），
 * 这些规则写在 `stores/tabs-router.ts` 里，用单测锁住比靠手点靠谱。
 */
import { beforeEach, describe, expect, it } from 'vite-plus/test'
import { createPinia, setActivePinia } from 'pinia'

import { HOME_TAB, useTabsStore } from '../stores/tabs-router'

describe('tabs store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('初始只有工作台，且工作台是当前页', () => {
    const store = useTabsStore()
    expect(store.tabs).toHaveLength(1)
    expect(store.tabs[0]?.path).toBe(HOME_TAB.path)
    expect(store.activePath).toBe(HOME_TAB.path)
  })

  it('打开新页面会追加页签并激活', () => {
    const store = useTabsStore()
    store.append({ path: '/order', title: '订单管理' })
    expect(store.tabs.map((t) => t.path)).toEqual(['/main', '/order'])
    expect(store.activePath).toBe('/order')
  })

  it('同一个路径重复进入不会产生重复页签', () => {
    const store = useTabsStore()
    store.append({ path: '/order', title: '订单管理' })
    store.append({ path: '/order', title: '订单管理' })
    expect(store.tabs).toHaveLength(2)
  })

  it('关闭非当前页时不动激活项', () => {
    const store = useTabsStore()
    store.append({ path: '/order', title: '订单管理' })
    store.append({ path: '/refund', title: '退款管理' })
    expect(store.remove('/order')).toBeUndefined()
    expect(store.activePath).toBe('/refund')
  })

  it('关闭当前页后回到左边的页签', () => {
    const store = useTabsStore()
    store.append({ path: '/order', title: '订单管理' })
    store.append({ path: '/refund', title: '退款管理' })
    expect(store.remove('/refund')).toBe('/order')
  })

  it('工作台不允许关闭', () => {
    const store = useTabsStore()
    expect(store.remove(HOME_TAB.path)).toBeUndefined()
    expect(store.tabs).toHaveLength(1)
  })

  it('关闭其它会保留工作台与当前页', () => {
    const store = useTabsStore()
    store.append({ path: '/order', title: '订单管理' })
    store.append({ path: '/refund', title: '退款管理' })
    store.removeOthers('/order')
    expect(store.tabs.map((t) => t.path)).toEqual(['/main', '/order'])
  })
})
