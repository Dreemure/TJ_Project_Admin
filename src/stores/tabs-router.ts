/**
 * 多页签（tabs）状态：布局头部那排可关闭的标签页。
 *
 * 迁移自 `tj-admin/src/store/modules/tabs-router.js`（那里是 Options API + 一个死掉的
 * `homeRoute = /dashboard/base`——老项目根本没有这个路由，所以重启后标签页始终是空的）。
 * 这里换成 setup 语法，并且只维护「已打开的页面列表 + 当前激活项」。
 */
import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface TabItem {
  /** 路由 path（唯一键） */
  path: string
  /** 标签显示的标题 */
  title: string
  /** 路由 name，`keep-alive` 的 include 用 */
  name?: string
}

/** 常驻标签：工作台不允许关闭（否则用户可能把整个标签栏关空） */
export const HOME_TAB: TabItem = { path: '/main', title: '工作台', name: 'main' }

export const useTabsStore = defineStore('tabs-router', () => {
  const tabs = ref<TabItem[]>([{ ...HOME_TAB }])
  const activePath = ref<string>(HOME_TAB.path)

  /** 打开（或激活）一个标签 */
  const append = (tab: TabItem): void => {
    activePath.value = tab.path
    if (tabs.value.some((it) => it.path === tab.path)) return
    tabs.value.push({ ...tab })
  }

  /** 关闭一个标签，返回关闭后应该激活的 path（关的不是当前页时返回 undefined） */
  const remove = (path: string): string | undefined => {
    if (path === HOME_TAB.path) return undefined

    const index = tabs.value.findIndex((it) => it.path === path)
    if (index === -1) return undefined

    tabs.value.splice(index, 1)

    if (activePath.value !== path) return undefined

    // 关掉当前页后激活它左边的那个；已经是最左就回到工作台
    const next = tabs.value[index - 1] ?? tabs.value[0]
    return next?.path
  }

  /** 关闭其它（保留工作台与当前页） */
  const removeOthers = (path: string): void => {
    tabs.value = tabs.value.filter((it) => it.path === HOME_TAB.path || it.path === path)
  }

  /** 关闭右侧 */
  const removeRight = (path: string): void => {
    const index = tabs.value.findIndex((it) => it.path === path)
    if (index === -1) return
    tabs.value = tabs.value.slice(0, index + 1)
  }

  /** 关闭全部（回到工作台） */
  const removeAll = (): void => {
    tabs.value = [{ ...HOME_TAB }]
    activePath.value = HOME_TAB.path
  }

  return { tabs, activePath, append, remove, removeOthers, removeRight, removeAll }
})
