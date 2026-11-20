# 迁移规范（tj-admin → TJ_Project_Admin）

本文件是**把老后台 `tj-admin/` 的功能搬到本项目时必须遵守的约定**。所有新增/改写的页面与组件都按这里的规则写。

参考资料（**先读这两份，它们是本次迁移的事实来源**）：

- `docs/tj-admin-inventory.md` —— 老后台的完整功能清单（路由树、每个页面的表格列/筛选项/动作/接口、枚举字典、跨切面行为）
- `docs/api-controllers.md` —— `TJ_Project_Api` 的真实接口清单（网关前缀、请求/响应字段、审计结论）

---

## 1. 技术栈与总原则

| 维度     | 本项目做法                                                                 |
| :------- | :------------------------------------------------------------------------- |
| 框架     | Vue 3 + `<script setup lang="ts">` + TypeScript（`typescript` 已换成 TNB）  |
| UI       | Element Plus（`app.use(ElementPlus)` 全局注册，模板里直接写 `<el-*>`）      |
| 路由     | **文件式路由**（`src/pages/**` → 路径），插件 `vue-router/vite`             |
| 布局     | `vite-plugin-vue-layouts`，主布局 `src/layouts/index.vue`，登录/404 用 `blank` |
| 样式     | UnoCSS 原子类 + `uno.config.ts` 里的 shortcuts；只有复杂选择器才写 SCSS     |
| 状态     | pinia setup 语法（`src/stores/*.ts`）                                       |
| 请求     | `@/utils/request`（axios 实例）+ `vue-hooks-plus` 的 `useRequest`           |
| 图标     | **内联 SVG**（菜单见 `src/config/menu.ts`）；不引入图标字体/图标包          |
| 日期金额 | `@/utils/format`（dayjs）；金额单位是**分**，用 `decimalsReplenish`/`fenToYuan` |

总原则：

1. **功能对齐老项目，代码风格对齐本项目。** 老代码的 Options API、`this.$refs`、`el-*` 之外的写法、手写原子类、`moment`、CDN 全局变量一律不照抄。
2. **不做无谓创新，也不"顺手修 bug"。** 老项目里那些写死的假数据（工作台统计卡、待办事项）不要搬；老项目里跑不通的分支（`addTeacher` 未定义等）不要复刻，按接口清单写对即可。
3. **后端当前不一定在跑。** 每个列表页都必须有 loading / 空状态 / 请求失败兜底，**不能白屏或报错**。
4. **不新增 npm 依赖。** 只能用 `package.json` 里已有的库（element-plus / echarts / dayjs / vue-hooks-plus 等）。「已有的库」以 `package.json` 的实际内容为准 —— 本文档早先还列了 `qs` / `@wangeditor`，它们全仓 0 引用、已按死依赖清掉。
5. **不动别人的文件。** 每个模块只改自己 `write scope` 内的文件（见任务卡）。共享文件（`utils/request.ts`、`api/types.ts`、`api/prefix.ts`、`config/menu.ts`、`layouts/*`）如需改动，**先说清楚再改**。

---

## 2. 代码风格（硬性要求）

- **SFC 块顺序**：`<script setup lang="ts">` → `<template>` → `<style>`（需要才写）。文件级说明注释写在 script 块内部。
- **显式 import**：项目**没有**开启 Vue API 的 auto-import。`ref` / `computed` / `onMounted` / `watch` 必须从 `vue` 显式导入，`useRoute` / `useRouter` 从 `vue-router` 导入。
- **禁止 `any`**（`typescript/no-explicit-any` 是 error）。用 `unknown` + 收窄，或定义 interface。
- 类型化 props / emits：`defineProps<{ list: CourseRow[] }>()` / `defineEmits<{ (e: 'refresh'): void }>()`。
- 注释用中文，写「**为什么**」而不是「做了什么」；对外导出的函数写 JSDoc。
- 格式化：单引号、无分号（`vp fmt` 统一）。
- TypeScript 用有含义的命名和普通控制流表达复杂条件。每行一个语句，较长的对象、参数和条件分行写。Vue 模板里的复杂计算移到脚本中，由具名变量或计算属性承接。
- 模板的通用布局、间距和字号优先使用 UnoCSS。全局设计变量、基础样式和组件库主题在 SCSS 维护。组件的 SCSS 主要处理选择器、动画和兼容规则，每行一条声明。
- 页面级 `definePage` 只写 `meta.title`（菜单/页签/文档标题都用它）；详情页额外写 `meta.hidden: true`（不从菜单进入的页面加不加都不影响菜单，因为菜单是显式表）。

```vue
<script setup lang="ts">
/** 页面说明：对应老项目哪个文件、对齐了哪些行为 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

definePage({ meta: { title: '课程管理' } })
</script>

<template>
  <div class="page-card">…</div>
</template>
```

---

## 3. 路由与页面组织

- **新增页面 = 在 `src/pages/**` 建文件**，路径由文件位置决定：

| 文件                                | URL                    |
| :---------------------------------- | :--------------------- |
| `pages/main/index.vue`              | `/main`                |
| `pages/curriculum/course/index.vue` | `/curriculum/course`   |
| `pages/curriculum/course/add.vue`   | `/curriculum/course/add` |
| `pages/curriculum/type/index.vue`   | `/curriculum/type`     |
| `pages/curriculum/media/index.vue`  | `/curriculum/media`    |
| `pages/title/index.vue`             | `/title`               |
| `pages/marketing/details.vue`       | `/marketing/details`   |
| `pages/interactive/note/index.vue`  | `/interactive/note`    |
| `pages/userlist/student/index.vue`  | `/userlist/student`    |
| `pages/order/index.vue`             | `/order`               |
| `pages/refund/index.vue`            | `/refund`              |
| `pages/my/index.vue`                | `/my`                  |
| `pages/login/index.vue`             | `/login`（blank 布局）  |
| `pages/result/404.vue`              | `/result/404`（blank）  |

- **`src/pages/**/components/**` 不会被当成路由**（`vite.config.ts` 里已把 `**/components/**` 排除），页面级子组件放这里。
- 老项目路径到新路径的对照：`/curriculum/index` → `/curriculum/course`，`/curriculum/add/:id` → `/curriculum/course/add?id=`，
  `/curriculum/details/:id` → `/curriculum/course/details?id=`，`/title/add/:id` → `/title/add?id=`，
  `/interactive/details/:id` → `/interactive/details?id=`，`/order/details/:id` → `/order/details?id=`，
  `/order/refund` → `/refund`，`/user/index` → `/userlist/student`，`/user/teacher` → `/userlist/teacher`，`/user/users` → `/userlist/user`。
  **参数一律走 query（`?id=`），不要用 `:id` 路径参数** —— id 是雪花号，走路径反而要额外编码。老项目那些 `/xx/add/null` 表示"新增"，本项目用**不带 `id`** 表示新增。
- 详情/编辑页需要"返回"时，用 `router.back()` 或跳到列表页，不要复刻老项目 `fmeta`。

---

## 4. 接口层（`src/api/**`）

- 每个模块**一个 api 文件**（例如 `src/api/course.ts`），只写函数 + 类型，不写业务逻辑。
- 路径前缀**必须**用 `@/api/prefix` 里的常量。**老项目的前缀（`/as /us /cs /ts /ps /prs /ds /es`）已废弃**，照抄必定 404；真实前缀见 `docs/api-controllers.md`。
- `request` 的响应拦截器返回的是**整个 `ApiResponse`**（`{ code, msg, data }`），所以：

```ts
import { useRequest } from 'vue-hooks-plus'
import { unwrapData } from '@/api/types'
import { getCoursePage } from '@/api/course'

// 渲染用数据：用 useRequest（自动 loading / 重取 / 分页）
const { data, loading, run } = useRequest(() => getCoursePage(params), {
  formatResult: unwrapData<PageDTO<CourseRow>>, // ⚠️ 见下方两条硬性说明
})

// 兜底写在 computed 里，**不要**用 initialData
const rows = computed(() => data.value?.list ?? [])
const total = computed(() => data.value?.total ?? 0)
```

> ⚠️ **两条实测结论（照抄示例才不会踩坑）**
>
> 1. **`formatResult` 必须显式实例化泛型**（`unwrapData<PageDTO<Xxx>>`）。
>    如果 `formatResult` 写成裸的 `unwrapData`，而 `onError` 里又引用了同一次解构出来的 `mutate`，
>    会形成循环类型推断，tsgo（TNB）会把 `data` 推成 `{}`。
> 2. **`initialData` 不能和 `formatResult` 一起用**（vue-hooks-plus 2.x 的类型把 `initialData`
>    声明成**未经 formatResult 的原始响应** `ApiResponse<T>`，并且赋值时不过格式化函数）：
>    写了必定 `TS2769 No overload matches this call`，**即使编过也是运行期 bug**。
>    首屏兜底一律放 `computed`（`?? []` / `?? 0`）或模板里 `??`。
- **动作类请求**（提交/保存/删除/上下架/审批/重置密码）**不要**套 `useRequest`，直接 `await` + try/catch/finally；错误提示已由拦截器统一处理，**页面不要再弹错误**。
- **分页参数是 `pageNo` / `pageSize`**（不是 `page`）；分页返回 `PageDTO<T> = { total, pages, list }`。
- **id 一律当字符串**：`route.query.id` 原样传给接口，**不要** `Number(id)`（雪花号会精度丢失）；比较用 `sameId(a, b)`。
- **金额单位是分**：展示用 `decimalsReplenish(price)`（÷100 保留两位）或 `fenToYuan`。
- 后端缺口见 `docs/tj-admin-inventory.md` §6 与 `docs/api-controllers.md` 末尾：没有接口的能力**不要臆造 URL**，用空状态/禁用态兜住，并在注释里写清楚原因。

---

## 5. 页面骨架（列表页统一形态）

老后台 90% 的页面是「查询卡片 + 表格卡片 + 分页 + 弹窗」。本项目统一用：

```vue
<template>
  <div>
    <!-- 查询区 -->
    <div class="page-card query-form">
      <el-form :inline="true" :model="query">
        <el-form-item label="课程名称">
          <el-input v-model="query.keyword" placeholder="请输入" clearable />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleSearch">搜索</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </div>

    <!-- 表格区 -->
    <div class="page-card">
      <div class="fx-sb marg-bt-15">
        <span class="ft-16 ft-wt-600">课程管理</span>
        <el-button type="primary" @click="handleAdd">新增课程</el-button>
      </div>

      <el-table v-loading="loading" :data="rows" border stripe>
        <el-table-column type="index" label="序号" width="80" />
        <!-- …业务列… -->
        <el-table-column label="操作" fixed="right" width="180">
          <template #default="{ row }">
            <el-button link type="primary" @click="handleEdit(row)">编辑</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <!-- 空状态：老项目用 el-table 默认空文案，这里明确一点 -->
          <el-empty description="暂无数据" />
        </template>
      </el-table>

      <el-pagination
        v-if="total > 0"
        class="marg-tp-15 fx-ct"
        layout="total, sizes, prev, pager, next, jumper"
        :total="total"
        :current-page="query.pageNo"
        :page-size="query.pageSize"
        :page-sizes="[10, 20, 30, 40]"
        @current-change="handlePageChange"
        @size-change="handleSizeChange"
      />
    </div>
  </div>
</template>
```

**列表页检查清单**

- [ ] 表格列、筛选项、动作、文案与老项目一致（见 `docs/tj-admin-inventory.md` 对应小节）
- [ ] `v-loading` + `#empty` 空状态，请求失败时列表回 `[]`、不白屏
- [ ] 分页用 `pageNo` / `pageSize`，切页/切条数都重新取数
- [ ] 危险操作（删除/下架/停用/审批驳回）弹 `ElMessageBox.confirm`，成功后 `ElMessage.success` + 刷新列表
- [ ] 详情页：`route.query.id` 缺失时直接显示空状态，不要发请求
- [ ] 样式优先 UnoCSS；`page-card` / `query-form` 是 `src/assets/base.scss` 里的语义类，直接复用

### ⚠️ `el-table` 插槽的 `row` 是 `DefaultRow`，不能直接当业务类型用

Element Plus 的列插槽签名是 `{ row: DefaultRow; column: TableColumnCtx<DefaultRow>; $index: number }`，
其中 `DefaultRow = Record<PropertyKey, any>`。**两种写法都会报错**：

```vue
<!-- ❌ TS2345：`{ row: CoursePageVO }` 不能赋给 `{ row: DefaultRow }` -->
<template #default="{ row }: { row: CoursePageVO }">

<!-- ❌ TS2741：DefaultRow 缺少 CoursePageVO 的必填字段 id -->
<template #default="{ row }">
  <el-button @click="handleEdit(row)">编辑</el-button>
</template>
```

标准写法是**保持插槽不标注类型，用一个转换函数收口**：

```ts
import type { CoursePageVO } from '@/api/course'

/** el-table 插槽的 row 是无类型的 DefaultRow，进业务逻辑前统一转换 */
const asRow = (row: unknown): CoursePageVO => row as CoursePageVO
```

```vue
<template #default="{ row }">
  <el-button @click="handleEdit(asRow(row))">编辑</el-button>
  <!-- 只用到 id 时更简单：用 sameId 比较字符串，不要把整行传出去 -->
  <el-button @click="handleView(String(row.id))">查看</el-button>
</template>
```

---

## 6. 布局与菜单

- 主布局 `src/layouts/index.vue`：左侧菜单（`src/config/menu.ts`）+ 顶栏（面包屑 + 用户菜单）+ 页签栏 + 内容区。
- **菜单不来自路由**：要调整菜单项，改 `src/config/menu.ts`（`title` / `path` / `icon` 的 SVG path）。路由 `meta.title` 只影响页签与文档标题。
- 需要新菜单项时先确认目标页面已在 `menu.ts` 里；本项目的菜单项已按老项目顶层模块配好。

---

## 7. 已知环境限制

- **后端 `TJ_Project_Api` 未启动**（本地网关 10010 连不通）：所有请求都会失败，页面必须优雅降级（空表 + toast 由拦截器负责）。
- **构建 / e2e 需要放宽沙箱**：DSH 沙箱禁止子进程管道，Vite 启动时会 `exec('net use')` 探测网络盘 → `spawn EPERM`。
  **类型检查（`pnpm run type-check`）在沙箱内可用**，这是日常自检手段：

  ```bash
  pnpm --config.verify-deps-before-run=false run type-check
  ```

- **不要提交生成物之外的临时文件**：`typecheck.log`、`dist/` 等在 `.gitignore` 内。

---

## 8. 提交前自检

```bash
pnpm --config.verify-deps-before-run=false run type-check   # 必须 0 error
pnpm --config.verify-deps-before-run=false exec vp lint .    # 目标目录无 error
```

- [ ] 没有 `any`、没有未使用变量、没有 `console.log` 残留
- [ ] 所有 Vue API / 组件都是显式 import
- [ ] 新写的接口函数有中文 JSDoc，写明后端路径与字段口径
- [ ] 页面在"后端不可用"时仍能渲染（表格空、loading 关闭）
