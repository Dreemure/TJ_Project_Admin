<script setup lang="ts">
/**
 * 后台主布局（迁移自 `tj-admin/src/pages/layouts/index.vue` + `components/{Header,LeftSide}.vue`）。
 *
 * 结构：左侧菜单（可折叠） + 顶栏（面包屑 / 用户菜单） + 页签栏 + 内容区。
 *
 * 与老项目的差异（都是"减少"而不是"新增"）：
 *   - 去掉 iconfont 字体依赖，菜单图标改成内联 SVG（`src/config/menu.ts`）；
 *   - 去掉老项目里那段从未生效的 `initRoutes(roles)` 权限路由，菜单只由 `menu.ts` 驱动；
 *   - 老项目顶栏的"消息中心 / 待办"是写死的假数据，这里不搬。
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'

import { findTopMenu, menuList } from '@/config/menu'
import { HOME_TAB, useTabsStore } from '@/stores/tabs-router'
import { useUserStore } from '@/stores/user'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const tabsStore = useTabsStore()

/** 侧边栏是否折叠 */
const collapsed = ref(false)

const activeMenu = computed<string>(() => findTopMenu(route.path))

/** 面包屑：一级 = 菜单名，二级 = 当前页 `meta.title`（与老项目 `fmeta` 的效果一致） */
const breadcrumbs = computed<string[]>(() => {
  const title = typeof route.meta.title === 'string' ? route.meta.title : ''
  const top = menuList.find((node) => node.path === activeMenu.value)
  const topTitle = top?.title ?? ''
  return title && title !== topTitle ? [topTitle, title] : [topTitle || title]
})

/** 当前用户名（后端 `UserDetailVO.name`；老项目取的是 `adminUserInfo.name`） */
const userName = computed<string>(() => userStore.userInfo.name ?? '管理员')

/**
 * 进入页面时把当前路由登记成页签。
 *
 * 放在布局里而不是 `permission.ts` 里：布局只在**登录后**才存在，
 * 登录页/404 不会污染页签；而且这里能直接拿到 `route.meta.title`。
 * `immediate: true` 让首屏就有一条记录。
 */
watch(
  () => route.fullPath,
  () => {
    const title = typeof route.meta.title === 'string' ? route.meta.title : ''
    if (!title) return
    tabsStore.append({
      path: route.path,
      title,
      name: typeof route.name === 'string' ? route.name : undefined,
    })
  },
  { immediate: true },
)

/** 头部展示的首字母头像 */
const avatarText = computed<string>(() => userName.value.slice(0, 1).toUpperCase())

const handleMenuSelect = (path: string): void => {
  if (path !== route.path) void router.push(path)
}

/** 页签跳转 */
const handleTabClick = (path: string): void => {
  if (path !== route.path) void router.push(path)
}

/** 关闭页签；关的是当前页时跳到下一个可用页签 */
const handleTabRemove = (path: string): void => {
  const next = tabsStore.remove(path)
  if (next) void router.push(next)
}

const handleRemoveOthers = (): void => {
  tabsStore.removeOthers(route.path)
}

const handleRemoveAll = (): void => {
  tabsStore.removeAll()
  void router.push(HOME_TAB.path)
}

/** 退出登录：清本地状态 → 回登录页（老项目 `logout()` 语义） */
const handleLogout = (): void => {
  ElMessageBox.confirm('确定要退出登录吗？', '提示', {
    confirmButtonText: '退出',
    cancelButtonText: '取消',
    type: 'warning',
  })
    .then(() => {
      userStore.logout()
      tabsStore.removeAll()
      void router.push('/login')
    })
    .catch(() => {
      // 取消退出
    })
}
</script>

<template>
  <el-container class="h-screen w-full">
    <!-- 侧边栏 -->
    <el-aside :width="collapsed ? '64px' : '210px'" class="layout-aside">
      <div class="layout-logo">
        <span class="logo-dot" />
        <span v-show="!collapsed" class="logo-text">天机学堂</span>
      </div>
      <el-menu
        :default-active="activeMenu"
        :collapse="collapsed"
        :collapse-transition="false"
        background-color="#1f2d3d"
        text-color="#c0c4cc"
        active-text-color="#ffffff"
        @select="handleMenuSelect"
      >
        <template v-for="node in menuList" :key="node.path">
          <el-sub-menu v-if="node.children?.length" :index="node.path">
            <template #title>
              <svg class="menu-icon" viewBox="0 0 24 24"><path :d="node.icon" /></svg>
              <span>{{ node.title }}</span>
            </template>
            <el-menu-item v-for="child in node.children" :key="child.path" :index="child.path">
              {{ child.title }}
            </el-menu-item>
          </el-sub-menu>
          <el-menu-item v-else :index="node.path">
            <svg class="menu-icon" viewBox="0 0 24 24"><path :d="node.icon" /></svg>
            <template #title>{{ node.title }}</template>
          </el-menu-item>
        </template>
      </el-menu>
    </el-aside>

    <el-container>
      <!-- 顶栏 -->
      <el-header class="layout-header">
        <div class="fx-al-ct">
          <svg class="collapse-btn" viewBox="0 0 24 24" @click="collapsed = !collapsed">
            <path d="M3 6h18v2H3V6Zm0 5h18v2H3v-2Zm0 5h18v2H3v-2Z" />
          </svg>
          <el-breadcrumb separator="/">
            <el-breadcrumb-item v-for="(item, i) in breadcrumbs" :key="i">{{
              item
            }}</el-breadcrumb-item>
          </el-breadcrumb>
        </div>

        <el-dropdown>
          <span class="fx-al-ct cur-pt">
            <span class="avatar">{{ avatarText }}</span>
            <span class="ft-14">{{ userName }}</span>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item @click="router.push('/my')">个人中心</el-dropdown-item>
              <el-dropdown-item divided @click="handleLogout">退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </el-header>

      <!-- 页签栏 -->
      <div class="layout-tabs">
        <el-tag
          v-for="tab in tabsStore.tabs"
          :key="tab.path"
          :closable="tab.path !== HOME_TAB.path"
          :effect="tab.path === route.path ? 'dark' : 'plain'"
          class="tab-item cur-pt"
          @click="handleTabClick(tab.path)"
          @close="handleTabRemove(tab.path)"
        >
          {{ tab.title }}
        </el-tag>
        <el-dropdown class="marg-lf-10">
          <span class="ft-14 cur-pt">页签操作</span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item @click="handleRemoveOthers">关闭其它</el-dropdown-item>
              <el-dropdown-item @click="handleRemoveAll">关闭全部</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>

      <!-- 内容区 -->
      <el-main class="layout-main">
        <router-view v-slot="{ Component }">
          <component :is="Component" />
        </router-view>
      </el-main>
    </el-container>
  </el-container>
</template>

<style lang="scss" scoped>
/* 布局骨架用 SCSS 而不是 UnoCSS：这些选择器要作用到 Element Plus 内部结构（.el-menu 等），
   属于「复杂选择器」场景，正是项目规范允许写样式块的情况。 */
.layout-aside {
  background-color: #1f2d3d;
  overflow-x: hidden;
  transition: width 0.2s;
}

.layout-logo {
  height: 60px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding-left: 20px;
  color: #fff;
  font-size: 16px;
  font-weight: 600;
  background-color: #17232f;
}

.logo-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background-color: var(--color-main);
}

.logo-text {
  white-space: nowrap;
}

.menu-icon {
  width: 16px;
  height: 16px;
  margin-right: 10px;
  fill: currentColor;
  flex-shrink: 0;
}

:deep(.el-menu) {
  border-right: none;
}

.layout-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 60px;
  padding: 0 20px;
  background-color: #fff;
  border-bottom: 1px solid var(--color-background2);
}

.collapse-btn {
  width: 18px;
  height: 18px;
  margin-right: 16px;
  fill: var(--color-font3);
  cursor: pointer;
}

.avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  margin-right: 8px;
  border-radius: 50%;
  background-color: var(--color-main);
  color: #fff;
  font-size: 13px;
}

.layout-tabs {
  display: flex;
  align-items: center;
  height: 40px;
  padding: 0 16px;
  background-color: #fff;
  border-bottom: 1px solid var(--color-background2);
  overflow-x: auto;
}

.tab-item {
  margin-right: 8px;

  &:last-of-type {
    margin-right: 0;
  }
}

.layout-main {
  padding: 16px;
  background-color: var(--color-background1);
  overflow-y: auto;
}
</style>
