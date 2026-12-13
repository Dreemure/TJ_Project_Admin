/**
 * 权限判定单元测试。
 *
 * 权限来源是 access token 的 JWT payload（`roleId` / `perm`），这里锁住：
 *   1. 正常 token 能解出角色与去重后的权限码；
 *   2. 非法 token（段数不对 / base64 坏 / JSON 坏）一律退化成「没有任何权限」，
 *      不能抛异常把路由守卫打断；
 *   3. 超管（roleId = 1）放行一切，普通角色只认 `perm` 里有的码；
 *   4. `menu.ts` 的 `filterMenuList` / `findMenuPermission` 按权限裁剪菜单与路由。
 */
import { describe, expect, it } from 'vite-plus/test'

import { PERMISSION } from '../config/permission-codes'
import { filterMenuList, findMenuPermission, menuList } from '../config/menu'
import {
  createPermissionChecker,
  decodeTokenClaims,
  SUPER_ADMIN_ROLE_ID,
} from '../utils/permission'

/** 构造一个只用于测试的 JWT（签名段不校验，前端也只读 payload） */
function createToken(payload: unknown): string {
  const encode = (value: unknown): string =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`
}

describe('decodeTokenClaims', () => {
  it('解析 roleId 与 perm（去重、忽略非字符串）', () => {
    const token = createToken({
      userId: 1001,
      roleId: 5,
      perm: [PERMISSION.EXAM_MANAGE, PERMISSION.LEARNING_MANAGE, PERMISSION.EXAM_MANAGE, 42],
    })

    expect(decodeTokenClaims(token)).toEqual({
      roleId: 5,
      permissions: [PERMISSION.EXAM_MANAGE, PERMISSION.LEARNING_MANAGE],
    })
  })

  it('兼容字符串形式的 roleId 与单个 perm', () => {
    expect(decodeTokenClaims(createToken({ roleId: '3', perm: PERMISSION.EXAM_MANAGE }))).toEqual({
      roleId: 3,
      permissions: [PERMISSION.EXAM_MANAGE],
    })
  })

  it('没有 perm 声明的老 token 视为空权限', () => {
    expect(decodeTokenClaims(createToken({ roleId: 5 }))).toEqual({
      roleId: 5,
      permissions: [],
    })
  })

  it('空 token / 段数不对 / base64 坏 / JSON 坏都退化成空权限', () => {
    const empty = { roleId: null, permissions: [] }
    expect(decodeTokenClaims('')).toEqual(empty)
    expect(decodeTokenClaims(null)).toEqual(empty)
    expect(decodeTokenClaims('not-a-jwt')).toEqual(empty)
    expect(decodeTokenClaims('a.%%%%.c')).toEqual(empty)

    const invalidJson = btoa('not-json').replace(/=+$/, '')
    expect(decodeTokenClaims(`a.${invalidJson}.c`)).toEqual(empty)
  })
})

describe('createPermissionChecker', () => {
  it('超管（roleId = 1）无视权限码直接放行', () => {
    const checker = createPermissionChecker({ roleId: SUPER_ADMIN_ROLE_ID, permissions: [] })
    expect(checker.isSuperAdmin).toBe(true)
    expect(checker.has(PERMISSION.ORDER_VIEW)).toBe(true)
    expect(checker.has(PERMISSION.MENU_MANAGE)).toBe(true)
  })

  it('普通角色只认自己 perm 里的码', () => {
    const checker = createPermissionChecker({
      roleId: 5,
      permissions: [PERMISSION.EXAM_MANAGE],
    })
    expect(checker.isSuperAdmin).toBe(false)
    expect(checker.has(PERMISSION.EXAM_MANAGE)).toBe(true)
    expect(checker.has(PERMISSION.LEARNING_MANAGE)).toBe(false)
    // 没有 code 的公开资源放行
    expect(checker.has()).toBe(true)
    expect(checker.hasAny([PERMISSION.LEARNING_MANAGE, PERMISSION.EXAM_MANAGE])).toBe(true)
    expect(checker.hasAny([PERMISSION.LEARNING_MANAGE])).toBe(false)
  })

  it('未登录 / token 解析失败时拒绝一切带 code 的资源', () => {
    const checker = createPermissionChecker(null)
    expect(checker.has(PERMISSION.EXAM_MANAGE)).toBe(false)
    expect(checker.has()).toBe(true)
  })
})

describe('filterMenuList', () => {
  it('超管看到完整菜单', () => {
    const checker = createPermissionChecker({ roleId: SUPER_ADMIN_ROLE_ID, permissions: [] })
    expect(filterMenuList(menuList, checker.has)).toEqual(menuList)
  })

  it('普通角色只看到有权限的菜单（父级随可见子项保留）', () => {
    const checker = createPermissionChecker({
      roleId: 5,
      permissions: [PERMISSION.LEARNING_MANAGE],
    })
    const visible = filterMenuList(menuList, checker.has)

    // 媒资管理是登录即可访问，所以「课程管理」只剩这一个子项
    expect(visible.map((node) => node.path)).toEqual([
      '/knowledge',
      '/main',
      '/curriculum/course',
      '/interactive',
    ])
    expect(visible.find((node) => node.path === '/curriculum/course')?.children).toEqual([
      { path: '/curriculum/media', title: '媒资管理' },
    ])
    expect(
      visible.find((node) => node.path === '/interactive')?.children?.map((c) => c.path),
    ).toEqual(['/interactive', '/interactive/note'])
  })

  it('没有任何权限时只剩公开菜单', () => {
    const checker = createPermissionChecker({ roleId: 2, permissions: [] })
    expect(filterMenuList(menuList, checker.has).map((node) => node.path)).toEqual([
      '/knowledge',
      '/main',
      '/curriculum/course',
    ])
  })
})

describe('findMenuPermission', () => {
  it('子页面按最长前缀命中父级权限码', () => {
    expect(findMenuPermission('/curriculum/course/add')).toBe(PERMISSION.COURSE_VIEW)
    expect(findMenuPermission('/curriculum/type')).toBe(PERMISSION.COURSE_VIEW)
    expect(findMenuPermission('/interactive/note/details')).toBe(PERMISSION.LEARNING_MANAGE)
    expect(findMenuPermission('/userlist/user/edit')).toBe(PERMISSION.USER_VIEW)
    expect(findMenuPermission('/refund/details')).toBe(PERMISSION.REFUND_MANAGE)
    expect(findMenuPermission('/order/details')).toBe(PERMISSION.ORDER_VIEW)
  })

  it('公开路由没有权限码（守卫直接放行）', () => {
    expect(findMenuPermission('/main')).toBeUndefined()
    expect(findMenuPermission('/knowledge')).toBeUndefined()
    expect(findMenuPermission('/curriculum/media')).toBeUndefined()
    expect(findMenuPermission('/result/403')).toBeUndefined()
  })
})
