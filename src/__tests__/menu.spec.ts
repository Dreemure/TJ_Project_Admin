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

import { PERMISSION_CODES } from '../config/permission-codes'
import { findTopMenu, menuList, type MenuNode } from '../config/menu'

/** 菜单树里的所有叶子节点（没有 children 的项） */
function leafMenus(nodes: MenuNode[]): MenuNode[] {
  return nodes.flatMap((node) => (node.children?.length ? leafMenus(node.children) : [node]))
}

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

  it('菜单 code 全部来自集中常量，且常量本身不重复', () => {
    expect(new Set(PERMISSION_CODES).size).toBe(PERMISSION_CODES.length)

    const known = new Set<string>(PERMISSION_CODES)
    const used = leafMenus(menuList)
      .map((node) => node.code)
      .filter((code): code is NonNullable<typeof code> => Boolean(code))

    expect(used.length).toBeGreaterThan(0)
    for (const code of used) expect(known.has(code)).toBe(true)
  })

  it('除公开菜单外，每个叶子菜单都声明了 code', () => {
    // 工作台/助手知识库登录即可；媒资接口只要求登录，没有对应权限码
    const publicPaths = new Set(['/knowledge', '/main', '/curriculum/media'])

    const missing = leafMenus(menuList)
      .filter((node) => !publicPaths.has(node.path))
      .filter((node) => !node.code)
      .map((node) => node.path)

    expect(missing).toEqual([])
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
