<script setup lang="ts">
/**
 * 后台主布局（迁移自 `tj-admin/src/pages/layouts/index.vue` + `components/{Header,LeftSide}.vue`）。
 *
 * 结构：左侧菜单（可折叠） + 顶栏（面包屑 / 用户菜单） + 页签栏 + 内容区。
 *
 * 与老项目的差异（都是"减少"而不是"新增"）：
 *   - 去掉 iconfont 字体依赖，菜单图标改成内联 SVG（`src/config/menu.ts`）；
 *   - 去掉老项目里那段从未生效的 `initRoutes(roles)` 权限路由，菜单只由 `menu.ts` 驱动；
 *   - 消息中心和待办已放到工作台，并由真实接口提供数据；顶栏只保留用户和退出操作。
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'

import defaultAvatar from '@/assets/icon.jpeg'
import newLogo from '@/assets/newlogo.png'
import { logout as logoutSession } from '@/api/auth'
import { findTopMenu, filterMenuList, menuList } from '@/config/menu'
import { HOME_TAB, useTabsStore } from '@/stores/tabs-router'
import { usePermissionStore } from '@/stores/permission'
import { useUserStore } from '@/stores/user'
import { cancelTokenRefresh } from '@/utils/refreshToken'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const tabsStore = useTabsStore()
const permissionStore = usePermissionStore()

/**
 * 侧边栏只渲染当前账号有权限的菜单（无权限的项直接不出现）。
 *
 * 权限来自 access token 的 `perm` 声明，见 `src/stores/permission.ts`；
 * 路由级拦截在 `src/permission.ts`，两边共用 `menu.ts` 的同一份 code。
 */
const visibleMenu = computed(() => filterMenuList(menuList, permissionStore.has))

/** 侧边栏是否折叠 */
const collapsed = ref(false)

const activeMenu = computed<string>(() => findTopMenu(route.path))

/** 面包屑：一级 = 菜单名，二级 = 当前页 `meta.title`（与老项目 `fmeta` 的效果一致） */
const breadcrumbs = computed<string[]>(() => {
  const title = typeof route.meta.title === 'string' ? route.meta.title : ''
  const top = visibleMenu.value.find((node) => node.path === activeMenu.value)
  const topTitle = top?.title ?? ''
  return topTitle && title && title !== topTitle ? [topTitle, title] : [topTitle || title]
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

/** 头部展示的头像：后端 `UserDetailVO.icon`；为空或加载失败时退化成默认图 */
const avatarUrl = ref<string>(defaultAvatar)

const onAvatarError = (): void => {
  avatarUrl.value = defaultAvatar
}

// 用户信息是异步拿到的，拿到后同步头像（老项目用 watchEffect 做同一件事）
watch(
  () => userStore.userInfo.icon,
  (icon) => {
    if (icon) avatarUrl.value = icon
  },
  { immediate: true },
)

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
    .then(async () => {
      cancelTokenRefresh()
      try {
        // 必须先通知服务端撤销 Redis 会话，再清本地 token；网络失败也要完成本地退出。
        await logoutSession()
      } catch {
        // 请求拦截器已经给出提示，本地退出不能被服务端异常阻塞
      } finally {
        userStore.logout()
        tabsStore.removeAll()
        await router.push('/login')
      }
    })
    .catch(() => {
      // 取消退出
    })
}
</script>

<template>
  <el-container class="h-screen w-full">
    <!-- 侧边栏：宽度 226px 对齐老项目 -->
    <el-aside :width="collapsed ? '64px' : '226px'" class="layout-aside">
      <div class="layout-logo" @click="router.push('/main')">
        <!--
          用真实 logo（老项目用的就是 newlogo.png），而不是自造的圆点 + 文字。
          折叠时只留 logo 图标（宽度放不下 98px 的图，所以缩到 40px）。
        -->
        <img :src="newLogo" :style="collapsed ? 'width:40px;height:40px' : ''" alt="天机学堂" />
      </div>

      <el-menu
        :default-active="activeMenu"
        :collapse="collapsed"
        :collapse-transition="false"
        :unique-opened="true"
        @select="handleMenuSelect"
      >
        <template v-for="node in visibleMenu" :key="node.path">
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

      <!-- 橙色光晕装饰（老项目 .decorate） -->
      <span class="aside-decorate" />
    </el-aside>

    <el-container>
      <!-- 顶栏 -->
      <el-header class="layout-header">
        <div class="fx-al-ct">
          <svg class="collapse-btn" viewBox="0 0 24 24" @click="collapsed = !collapsed">
            <path d="M3 6h18v2H3V6Zm0 5h18v2H3v-2Zm0 5h18v2H3v-2Z" />
          </svg>
          <!--
            面包屑：老项目一级/二级是**可点的蓝色链接**，最后一级才是灰色说明文字。
            新布局早前把整条都渲染成同样的普通文字，既丢了层级感也丢了跳转能力。
          -->
          <div class="fx-al-ct ft-14">
            <template v-for="(item, i) in breadcrumbs" :key="i">
              <span v-if="i > 0" class="crumb-sep">/</span>
              <span
                :class="i < breadcrumbs.length - 1 ? 'crumb-link' : 'ft-cl-des'"
                @click="i === 0 && router.push(activeMenu)"
              >
                {{ item }}
              </span>
            </template>
          </div>
        </div>

        <div class="fx-al-ct">
          <router-link to="/my" class="user-profile fx-al-ct ft-14" title="个人中心">
            <img class="user-avatar" :src="avatarUrl" alt="" @error="onAvatarError" />
            <span>{{ userName }}</span>
          </router-link>
          <span class="header-vline" />
          <button
            type="button"
            class="logout-btn"
            title="退出登录"
            aria-label="退出登录"
            @click="handleLogout"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5v-2H5V5h5V3Zm6.2 3.4-1.4 1.4L17.2 11H9v2h8.2l-2.4 3.2 1.4 1.4L21 12l-4.8-5.6Z"
              />
            </svg>
          </button>
        </div>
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
   属于「复杂选择器」场景，正是项目规范允许写样式块的情况。

   ⚠️ 侧栏的整套外观**对齐老项目 `layouts/components/LeftSide.vue`**：
   老后台是**暖色系**（暖白渐变底 + 棕色药丸激活态 + 橙色 hover + 橙色光晕），
   而不是 Element Plus 默认的深色侧栏。这几个色值是老后台最显眼的视觉标志，
   不要为了「统一到主题色」把它们换成蓝/深灰。 */
.layout-aside {
  position: relative;
  overflow-x: hidden;
  /* 老项目宽 226px（不是 210）—— 菜单项左内边距 46px + 文本，210 会挤 */
  background-image: linear-gradient(130deg, #faf8f4 0%, #f4eee6 53%);
  transition: width 0.2s;
}

/*
  角标装饰图：老项目用 ::before/::after 各贴一张 leftbackground.png。
  这里保留同一手法，但只用一个（::before）—— 老项目里 ::after 的定位被注释掉了，
  两个元素叠在同一个位置，实际只有一个可见，多出来的那个纯属浪费。
*/
.layout-aside::before {
  content: '';
  position: absolute;
  z-index: 0;
  width: 183px;
  height: 168px;
  background-image: url('@/assets/leftbackground.png');
  background-size: 183px 168px;
}

/* 橙色光晕：老项目 .decorate */
.aside-decorate {
  position: absolute;
  top: 50vh;
  display: inline-block;
  width: 63px;
  height: 195px;
  background: #ff6b3d;
  border-radius: 97px;
  opacity: 0.29;
  filter: blur(50px);
}

.layout-logo {
  position: relative;
  z-index: 9;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 88px;
  margin-top: 30px;
  margin-bottom: 47px;
  cursor: pointer;

  img {
    width: 98px;
    height: 88px;
    object-fit: contain;
  }
}

.menu-icon {
  width: 18px;
  height: 18px;
  margin-right: 10px;
  fill: currentColor;
  flex-shrink: 0;
}

/* ---- 菜单：透明底 + 药丸激活态（对齐老项目）---- */
:deep(.el-menu) {
  position: relative;
  z-index: 9;
  margin-right: 20px;
  font-size: 14px;
  background-color: transparent;
  border: none;
}

/* 一级菜单项与子菜单标题：左侧缩进 + 右侧圆角药丸 */
:deep(.el-menu-item),
:deep(.el-sub-menu__title) {
  padding-left: 46px !important;
  border-radius: 0 100px 100px 0;
  height: 46px;
  line-height: 46px;
}

/* 二级菜单项缩进更深 */
:deep(.el-menu-item) {
  padding-left: 77px !important;
}

/* 激活态：棕色药丸 + 白字（老项目 #765A58） */
:deep(.el-menu-item.is-active),
:deep(.el-sub-menu.is-active > .el-sub-menu__title) {
  height: 46px;
  color: #fff;
  background: #765a58;
  border-radius: 0 100px 100px 0;
}

:deep(.el-menu-item.is-active:hover),
:deep(.el-sub-menu.is-active > .el-sub-menu__title:hover) {
  color: #e4dede;
  background: #765a58;
}

/* hover：透明底 + 橙色文字（老项目 #FF6B3D） */
:deep(.el-menu-item:hover),
:deep(.el-sub-menu__title:hover) {
  color: #ff6b3d;
  background: transparent;
}

:deep(.el-sub-menu__icon-arrow) {
  font-size: 15px;
}

:deep(.el-sub-menu.is-active .el-sub-menu__icon-arrow) {
  font-weight: 600;
}

/* 折叠态：只留图标，去掉圆角药丸与缩进（宽度不够，药丸会变成怪形状） */
:deep(.el-menu--collapse) {
  .el-menu-item,
  .el-sub-menu__title {
    padding-left: 20px !important;
    border-radius: 0;
  }

  .el-menu-item.is-active,
  .el-sub-menu.is-active > .el-sub-menu__title {
    border-radius: 0 100px 100px 0;
  }
}

/* ---- 顶栏 ---- */
.layout-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 60px;
  padding: 0 40px 0 20px;
  background-color: #fff;
  border-bottom: 1px solid var(--color-background2);
}

.collapse-btn {
  width: 18px;
  height: 18px;
  margin-right: 16px;
  fill: var(--color-font9);
  cursor: pointer;
}

/* 面包屑：老项目一级是**可点的链接**（蓝色），最后一级才是灰色说明文字 */
.crumb-link {
  color: var(--color-main);
  cursor: pointer;

  &:hover {
    color: var(--color-hover);
  }
}

.crumb-sep {
  padding: 0 5px;
  color: var(--color-font9);
}

/* 用户区：真实头像（老项目用 30px 圆头像）+ 竖分隔线 + 退出图标 */
.user-profile {
  color: inherit;

  &:hover {
    color: var(--color-hover);
  }
}

.user-avatar {
  width: 30px;
  height: 30px;
  margin-right: 13px;
  border-radius: 100%;
  object-fit: cover;
  transition: opacity 0.2s;

  &:hover {
    opacity: 0.8;
  }
}

.header-vline {
  width: 1px;
  height: 17px;
  margin: 0 16px;
  background: #b5abab;
}

.logout-btn {
  display: flex;
  align-items: center;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;

  svg {
    width: 19px;
    height: 15px;
    fill: var(--color-font9);
  }

  &:hover svg {
    fill: var(--color-fonttip);
  }
}

/* ---- 页签栏（本项目新增，老项目没有）---- */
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
