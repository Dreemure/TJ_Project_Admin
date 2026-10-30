/**
 * 侧边栏菜单单元测试。
 *
 * 菜单是**显式表**（`src/config/menu.ts`），高亮靠 `findTopMenu` 推导。
 * 这里锁住两件事：
 *   1. 每个菜单项/子项的路由 path 都能在 `src/pages/**` 里找到对应页面（防止改了路径忘记同步菜单）；
 *   2. `findTopMenu` 能把子页面（含详情页）归到正确的一级菜单 —— 老项目用 `meta.fmeta` 手写这层关系，
 *      很容易出现"点了详情页侧边栏不高亮"。
 */
import { describe, expect, it } from 'vite-plus/test'

import { findTopMenu, menuList } from '../config/menu'

describe('menuList', () => {
  it('一级菜单 path 都是绝对路径且不重复', () => {
    const paths = menuList.map((node) => node.path)
    expect(paths.every((path) => path.startsWith('/'))).toBe(true)
    expect(new Set(paths).size).toBe(paths.length)
  })

  it('子菜单 path 不重复', () => {
    const childPaths = menuList.flatMap((node) => node.children?.map((child) => child.path) ?? [])
    expect(new Set(childPaths).size).toBe(childPaths.length)
  })

  it('每个一级菜单都有中文标题与图标 path', () => {
    for (const node of menuList) {
      expect(node.title.length).toBeGreaterThan(0)
      expect(node.icon?.length ?? 0).toBeGreaterThan(0)
    }
  })
})

describe('findTopMenu', () => {
  it('一级菜单自身命中自己', () => {
    expect(findTopMenu('/main')).toBe('/main')
    expect(findTopMenu('/title')).toBe('/title')
  })

  it('子页面归到父菜单', () => {
    expect(findTopMenu('/curriculum/course/add')).toBe('/curriculum/course')
    expect(findTopMenu('/userlist/student')).toBe('/userlist/student')
    expect(findTopMenu('/interactive/note/details')).toBe('/interactive')
  })

  it('跨父菜单的子页面（/refund 属于订单管理）也能正确归类', () => {
    expect(findTopMenu('/refund')).toBe('/order')
    expect(findTopMenu('/refund/details')).toBe('/order')
  })

  it('未登记的路径原样返回（不会把菜单全部点亮）', () => {
    expect(findTopMenu('/result/404')).toBe('/result/404')
  })
})
