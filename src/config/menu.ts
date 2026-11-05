/**
 * 侧边栏菜单。
 *
 * 老项目把菜单写死在 `src/router/modules/*.js` 的路由表里，靠 `meta.title` / `meta.icon` 渲染，
 * 而它的图标是 iconfont 码点（`&#xe60c;`），依赖一份没进版本库的字体文件。
 * 本项目改成**显式菜单表 + 内联 SVG 图标**：
 *   - 菜单与路由解耦 —— 详情页（`meta.hidden`）天然不会出现在菜单里；
 *   - 不引入图标字体/图标包依赖，`icon` 是 24×24 视口下的 SVG path；
 *   - 顶栏、菜单、标签页共用同一份 `title`，改文案只改一处。
 */
export interface MenuNode {
  /** 路由 path（与 `src/pages/**` 文件式路由一一对应） */
  path: string
  /** 菜单名称（中文，与老项目一致） */
  title: string
  /** 24×24 视口下的 SVG path 数据（`d` 属性） */
  icon?: string
  children?: MenuNode[]
}

export const menuList: MenuNode[] = [
  { path: '/knowledge', title: '助手知识库', icon: 'M4 4h16v16H4z' },
  {
    path: '/main',
    title: '工作台',
    icon: 'M3 13h8V3H3v10Zm0 8h8v-6H3v6Zm10 0h8V11h-8v10Zm0-18v6h8V3h-8Z',
  },
  {
    path: '/curriculum/course',
    title: '课程管理',
    icon: 'M4 5h16v2H4V5Zm0 5h16v2H4v-2Zm0 5h10v2H4v-2Zm12 1.5 4 2.5-4 2.5v-5Z',
    children: [
      { path: '/curriculum/course', title: '课程列表' },
      { path: '/curriculum/type', title: '课程分类' },
      { path: '/curriculum/media', title: '媒资管理' },
    ],
  },
  {
    path: '/title',
    title: '题目管理',
    icon: 'M6 3h9l5 5v13H6V3Zm8 1.5V9h4.5L14 4.5ZM8 12h8v1.5H8V12Zm0 4h8v1.5H8V16Z',
  },
  {
    path: '/marketing',
    title: '营销中心',
    icon: 'M3 8V5h18v3a2.5 2.5 0 0 0 0 5v3H3v-3a2.5 2.5 0 0 0 0-5Zm12.5-1.6-1.1-1.1L5.6 15.7l1.1 1.1 8.8-10.4Z',
  },
  {
    path: '/interactive',
    title: '互动问答',
    icon: 'M4 4h16v11H8l-4 4V4Zm4 3h8v1.5H8V7Zm0 4h5v1.5H8V11Z',
    children: [
      { path: '/interactive', title: '问答管理' },
      { path: '/interactive/note', title: '笔记管理' },
    ],
  },
  {
    path: '/userlist/student',
    title: '用户管理',
    icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-4 0-8 2-8 4.5V20h16v-1.5C20 16 16 14 12 14Z',
    children: [
      { path: '/userlist/student', title: '学员管理' },
      { path: '/userlist/teacher', title: '教师管理' },
      { path: '/userlist/user', title: '后台用户管理' },
    ],
  },
  {
    path: '/order',
    title: '订单管理',
    icon: 'M6 2h12v20l-3-2-3 2-3-2-3 2V2Zm2 4v2h8V6H8Zm0 4v2h8v-2H8Zm0 4v2h5v-2H8Z',
    children: [
      { path: '/order', title: '订单列表' },
      { path: '/refund', title: '退款管理' },
    ],
  },
]

/**
 * 根据当前路由 path 找出菜单里对应的「一级菜单」path，用于侧边栏高亮。
 *
 * 不能直接用 `path` 前缀比较：`/order` 是 `/order/details` 的前缀没错，
 * 但 `/title` 与 `/title/add` 之外还有 `/interactive` 这种自身就是一级菜单的路径，
 * 而且 `/refund` 属于「订单管理」却不能靠前缀推出来 —— 所以走显式子项匹配。
 */
export function findTopMenu(path: string): string {
  for (const node of menuList) {
    if (node.path === path) return node.path
    if (node.children?.some((child) => path === child.path || path.startsWith(`${child.path}/`))) {
      return node.path
    }
  }
  return path
}
