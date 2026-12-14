# tj-admin 功能清单（旧版功能盘点）

对 `tj-admin/` 下旧版后台管理面板的调研（Vue 3.2 + Element Plus 2.2 + Vite 2，纯 JS，
Options/Composition API 混用）。目的：作为 `TJ_Project_Admin/` 重建的规格说明
（Vue 3 + TypeScript + Element Plus + Vite+ + 基于文件的路由）。

方法：直接阅读了每个路由模块、全部 14 个 `src/api/*.js`、`src/pages/**` 下的所有页面、共享的 `src/components/*`、
`src/utils/*`、`src/config/*`、`src/store/modules/*`。标记为 `UNKNOWN` 的值无法从源码中确定。中文标签均逐字保留。

| 事实 | 值 |
|---|---|
| 路由模式 | `createWebHashHistory()`（hash URL，例如 `/#/curriculum/index`） |
| 布局路由 | `/` → `pages/layouts/index.vue`；所有业务模块都嵌套在其下 |
| 通配路由 | `/:w+` → 名称 `404Page` → 重定向 `/result/404` |
| 开发服务器 | 端口 `18081`，host `0.0.0.0`，代理 `/img-tx` → `https://tjxt-dev.itheima.net` |
| 构建 base | `base: './'`；别名 `@` → `src` |
| 插件 | `@vitejs/plugin-vue`、`@vitejs/plugin-vue-jsx`、`vite-svg-loader` |
| 重要依赖 | `axios@0.27`、`echarts@5.4`、`element-plus@2.2.9`、`pinia@2` + `pinia-plugin-persistedstate`、`tinymce@5.10` + `@tinymce/tinymce-vue@5`、`vod-js-sdk-v6`（腾讯 VOD）、`swiper@8`、`moment`、`nprogress` |
| store 插件 | `app.use(preventReClick)` —— `utils/preventRepeatClick.js` 中的全局防重复点击指令 |

---

## 1. 路由 / 模块树

`src/router/index.js` 将 `defaultRouterList`（登录、布局根、`/video/:id`、通配）与
`asyncRouterList = [...baseRouters, ...componentsRouters, ...othersRouters]` 合并。

`others.js` **整文件被注释掉** → 导出 `[]`。

整个应用实际使用的 meta 标记：`title`、`icon`（iconfont 码点字符串，例如 `'&#xe60f;'`）、
`hidden`（布尔）、`fmeta: { path, title }`（隐藏详情页的父级面包屑/返回目标）。
**`single`、`keepAlive`、`roleCode`、`requiresAuth` 在任何路由上都从未设置** —— `single` 仅出现在
`router/index.js` 的一处注释中，`roleCode` 仅作为 `permission.js` 中回退到 `route.name` 的兜底。

| # | 旧版路径 | 名称 | 页面文件 | 中文 title | 用途 | meta 标记 |
|---|---|---|---|---|---|---|
| 1 | `/login` | `login` | `pages/login/index.vue` | 登录 | 后台登录页（账号 + 手机号两个标签页） | 无 |
| 2 | `/` | — | `pages/layouts/index.vue` | — | 布局外壳；重定向到 `/main/index` | 无 |
| 3 | `/video/:id` | `video` | `pages/curriculum/media/video.vue` | 媒资管理 | 独立（非布局）视频路由 | `title` —— **文件为 0 字节 / EMPTY → 该路由不渲染任何内容，BROKEN** |
| 4 | `/:w+` | `404Page` | — | — | 通配 → `redirect: /result/404` | 无 |
| 5 | `/main` | `main` | 布局 | 工作台 | 工作台父级 | `icon:'&#xe60c;'`、`hidden:true`、redirect `/main/index` |
| 5.1 | `/main/index` | `index` | `pages/main/index.vue` | 首页 | 工作台 | `hidden:false` |
| 6 | `/curriculum` | `curriculum` | 布局 | 课程管理 | 课程管理父级 | `icon:'&#xe60f;'`、redirect `/curriculum/index` |
| 6.1 | `/curriculum/index` | `curriculum` | `pages/curriculum/course/index.vue` | 课程管理 | 课程列表 + CRUD + 上架/下架切换 | — |
| 6.2 | `/curriculum/add/:id` | `curriculumAdd` | `pages/curriculum/course/add.vue` | 添加编辑 | 5 步课程创建/编辑向导宿主 | `hidden:true`、`fmeta{/curriculum/index,课程管理}` |
| 6.3 | `/curriculum/details/:id` | `curriculumDetail` | `pages/curriculum/course/details.vue` | 课程详情 | 只读课程详情 | `hidden:true`、`fmeta{/curriculum/index,课程管理}` |
| 6.4 | `/curriculum/type` | `type` | `pages/curriculum/type/index.vue` | 课程分类 | 课程分类树 CRUD | — |
| 6.5 | `/curriculum/media` | `media` | `pages/curriculum/media/index.vue` | 媒资管理 | 媒资/视频资源库 + 上传 | — |
| 7 | `/title` | `title` | 布局 | 题目管理 | 题库父级 | `icon:'&#xe60b;'`、redirect `/title/index` |
| 7.1 | `/title/index` | `title` | `pages/title/index.vue` | 题目管理 | 题目列表 + CRUD | — |
| 7.2 | `/title/add/:id` | `titleAdd` | `pages/title/add.vue` | 添加编辑 | 题目创建/编辑表单（1070 行） | `hidden:true`、`fmeta{/title/index,题目管理}` |
| 7.3 | `/title/details/:id` | `titleDetails` | `pages/title/details.vue` | 题目编辑 | **8 行占位** —— 废弃路由 | `hidden:true`、`fmeta{/title/index,题目管理}` |
| 7.4 | `/title/detail/:id` | `titleDetail` | `pages/title/detail.vue` | 题目详情 | 只读题目详情 | `hidden:true`、`fmeta{/title/index,题目管理}` |
| 8 | `/marketing` | `marketing` | 布局 | 营销中心 | 营销父级 | `icon:'&#xe60d;'`、redirect `/marketing/index` |
| 8.1 | `/marketing/index` | `marketing` | `pages/marketing/index.vue` | 优惠券管理 | 优惠券列表 + 发放/暂停/删除 | — |
| 8.2 | `/marketing/add/:id` | `add` | `pages/marketing/add.vue` | 添加编辑 | 优惠券创建/编辑宿主 | `hidden:true`、`fmeta{/marketing/index,优惠券管理}` |
| 8.3 | `/marketing/details/:id` | `details` | `pages/marketing/details.vue` | 详情 | 优惠券详情 + 兑换码 | `hidden:true`、`fmeta{/marketing/index,优惠券管理}` |
| 9 | `/interactive` | `interactive` | 布局 | 互动问答 | 互动父级 | `icon:'&#xe60e;'`、redirect `/interactive/index` |
| 9.1 | `/interactive/index` | `interactive` | `pages/interactive/index.vue` | 问答管理 | 问答列表 + 隐藏/显示 | — |
| 9.2 | `/interactive/details/:id` | `answersDetails` | `pages/interactive/details.vue` | 问题详情 | 问题详情 + 回答串 | `hidden:true`、`fmeta{/interactive/index,问答管理}` |
| 9.3 | `/interactive/replies` | `repliesDetails` | `pages/interactive/commentDetails.vue` | 回答详情 | 回答详情（路径中没有 `:id` —— id 通过 query/params 传入） | `hidden:true`、`fmeta{/interactive/index,问答管理}` |
| 9.4 | `/interactive/note` | `note` | `pages/note/index.vue` | 笔记管理 | 笔记列表 + 隐藏/显示 | — |
| 9.5 | `/interactive/noteDetails/:id` | `noteDetails` | `pages/note/details.vue` | 笔记详情 | 笔记详情 | `hidden:true`、**`fmeta.path = '/note/index'` 并不存在 → 返回链接已损坏（旧版缺陷）** |
| 10 | `/user` | `user` | 布局 | 用户管理 | 用户管理父级 | `icon:'&#xe610;'`、redirect `/user/index` |
| 10.1 | `/user/index` | `student` | `pages/userlist/student/index.vue` | 学员管理 | 学员列表、编辑、重置密码、状态 | — |
| 10.2 | `/user/teacher` | `teacher` | `pages/userlist/teacher/index.vue` | 教师管理 | 教师列表 + 新增 | — |
| 10.3 | `/user/users` | `users` | `pages/userlist/user/index.vue` | 后台用户管理 | 后台用户列表 + 新增 | — |
| 11 | `/order` | `order` | 布局 | 订单管理 | 订单父级 | `icon:'&#xe611;'`、redirect `/order/index` |
| 11.1 | `/order/index` | `order` | `pages/order/index.vue` | 订单管理 | 订单列表 + 详情链接 | — |
| 11.2 | `/order/refund` | `refund` | `pages/refund/index.vue` | 退款管理 | 退款列表 + 审批 | — |
| 11.3 | `/order/details/:id` | `orderDetails` | `pages/order/details.vue` | 订单详情 | 订单详情 | `hidden:true`、`fmeta{/order/index,订单管理}` |
| 11.4 | `/order/refundDetails/:id` | `refundDetails` | `pages/refund/details.vue` | 退款详情 | 退款详情 + 审批面板 | `hidden:true`、`fmeta{/order/refund,退款管理}` |
| 12 | `/my` | `my` | 布局 | 个人中心 | 个人中心父级 | `icon:'&#xe611;'`、`hidden:true`、redirect `/my/index` |
| 12.1 | `/my/index` | `my` | `pages/my/index.vue` | 个人中心 | 当前用户个人资料 | `hidden:true` |
| 13 | `/result` | `result` | 布局 | 结果页 | 结果页父级 | `icon:` **导入的 SVG `icon_order.svg`，不是码点**、`hidden:true`、`redirect:'/result/success'` |
| 13.1 | `/result/404` | `Result404` | `pages/result/404/index.vue` | 访问页面不存在页 | 404 页面 | — |

被注释掉的路由（文件中存在，已禁用）：`/result/success` 成功页、`/result/fail` 失败页、
`/result/network-error` 网络异常、`/result/403` 无权限、`/result/500` 服务器出错页、
`/result/browser-incompatible` 浏览器不兼容页、`/result/maintenance` 系统维护页。
由于 `/result` 仍声明 `redirect: '/result/success'`，而该子路由已被注释掉，
重定向目标并不存在 → **旧版缺陷**。

### 1.1 布局 / 菜单图标清单

图标是来自 `src/style/font-style/iconfont.css` 的 iconfont 码点，设置在路由 meta 中，并由
`pages/layouts/components/LeftSide.vue` 渲染：工作台 `&#xe60c;`、题目管理 `&#xe60b;`、营销中心 `&#xe60d;`、
互动问答 `&#xe60e;`、课程管理 `&#xe60f;`、用户管理 `&#xe610;`、订单管理 & 个人中心 `&#xe611;`（**重复**）。
`components.js` 中的 SVG 导入（`ClassIcon`、`HDIcon`、`orderIcon`、`UserIcon`、`YXIcon`、`OurseIcon`）
**虽被导入但未使用**，只有 `/result` 上的 `orderIcon` 例外。

---

## 2. 各模块详情

### 2.1 curriculum/course —— 课程管理

#### 2.1.1 `/curriculum/index` → `course/index.vue`（列表）

**统计卡片（顶部）：** 5 个硬编码卡片 —— `课程总数量（个）`=81、`上架课程（个）`=27、`下架课程（个）`=11、
`待上架课程（个）`=12、`完结课程（个）`=31。**数值是模板中的字面量，不来自任何接口。**

**搜索/筛选（`components/Search.vue`）：**

| 字段（prop） | 中文 label | 控件 | 选项 |
|---|---|---|---|
| `searchData.categoryIdLv3` | 课程分类 | `el-cascader`（可清空，props `{label:'name',value:'id',children:'children'}`） | `getTypeAll({admin:true})` |
| `searchData.free` | 售卖模式 | `el-select`（可清空，placeholder 请选择） | `sellingModelData`：0 免费，1 付费 |
| `searchData.status` | 课程状态 | `el-select` —— **整块被注释掉** | `courseStatusData` |
| `searchData.keyword` | 课程名称 | `el-input` placeholder 请输入，可清空 | — |
| `datePicker` | 更新时间 | `el-date-picker` type `daterange`，`format`/`value-format` `YYYY-MM-DD HH:mm:ss`，`range-separator` 至，placeholders 开始日期 / 结束日期 | — |

按钮：搜索、重置（`ruleForm.resetFields()` + 清除分类/日期 + 触发 `handleReset`、`getList`）。

**状态标签页：** `el-tabs` 遍历 `courseStatusData`，`:label="item.label"`，`:name="index"`（从 0 开始的索引，**不是**
状态值）。激活的标签页持久化在 store `tabNumber` → `localStorage.tabNumber`。

| 标签页索引 | 中文 | 发送的 `status` | 发送的 `sortBy` |
|---|---|---|---|
| 0 | 待上架 | 1 | — |
| 1 | 已上架 | 2 | `publishTime` |
| 2 | 已下架 | 3 | `publishTime` |
| 3 | 已完结 | 4 | `publishTime` |

**列表请求** `getCoursesPage` —— `GET /cs/courses/page`：

```
{ pageSize: 10, pageNo, isAsc: false, status, free, keyword,
  // 以下两个分支取其一（互斥 —— 源码中为 if/else）：
  firstCateId, secondCateId, thirdCateId          // 选择分类时
  beginTime, endTime                              // 选择日期范围时
}
```
消费的响应：`res.data.list`、`res.data.total`。每行的 `price` 在客户端重新格式化为
`decimalsReplenish(Number(price)/100)`。

**表格列**（`components/TableList.vue`，`border stripe`，`row-key="id"`）：

| prop | 中文表头 | 说明 |
|---|---|---|
| — | 序号 | `type="index"`，width 100 |
| `name` | 课程名称 | min-width 250，两行省略 |
| `price` | 课程价格 | 可排序（自定义 `sort-method` 作用于 `price`），width 150；当 `price === "0"` 时渲染 `免费`，否则 `￥{price}` |
| `sections` | 课时 | min-width 150 |
| `categories` | 所属分类 | width 290 |
| `sold` | 报名人数 | min-width 150，`v-if props.status !== 1` |
| `score` | 课程评分 | min-width 150，可排序；渲染 `{score/10}分`，`v-if props.status !== 1` |
| `updaterName` | 更新人 | min-width 150 |
| `updateTime` | 更新时间 | 可排序，min-width 200，`formatter=formatTime`，无 `v-if` |
| `publishTime` | 上架时间 | 可排序，min-width 200，`formatter=formatTime`，`v-if props.status !== 1` |
| — | 操作 | `fixed="right"`，width 170 |

**行操作**（文本 span，不是按钮）：

| 中文 | 条件 | 效果 |
|---|---|---|
| 查看 | `row.status === 2 \|\| 4` | `router.push('/curriculum/details/' + row.id)` |
| 编辑 | `row.status === 1 \|\| 3` | `store.setStepNum(row.step)`，然后 `/curriculum/add/' + row.id` |
| 上架 | `props.status === 1 \|\| 3`；当 `row.step !== 5` 时置灰（`textForbidden`） | 打开上架/下架确认对话框 |
| 下架 | 在 `v-else` 中渲染；当 `row.status === 4` 时置灰 | 打开确认对话框 |
| 删除 | 仅当 `row.status === 1` 时启用 | 删除对话框：`此操作将永久删除该课程，是否继续？` |

工具栏：`AddButton` 文本 `新增课程` → `store.setStepActive(0)` + `/curriculum/add/null`。

**上下架切换的校验逻辑（`handleOpenDescend`）：** 若 `new Date(row.purchaseEndTime) < now` →
报错 `下架时间需要晚于当前时间`；若 `props.status === 3` → 先调用 `baseBeforeUpShelf(row.id)`，之后才
打开标题为 `确认上架` 的对话框；否则（若 `row.purchaseEndTime` 为真）打开标题为 `确认上架`
（status 1）或 `确认下架`（附带 `statusText = 此操作将下架该课程，是否继续？`）的对话框。
确认 → `baseUpShelf({id})`（status 为 1 或 3 时），否则 `baseDownShelf({id})`；提示消息 `上架成功!` / `下架成功!`。

**分页：** 当 `total > 10` 时渲染；`page-sizes="[10,20,30,40]"`，
`layout="total, sizes, prev, pager, next, jumper"`。参数 `pageNo` / `pageSize`。
切换标签页时通过 `pageShow` 标志重新挂载分页器；点击标签页时会调用 `tableItem.clearSort()`。

**废弃代码：** `handleEdit` 调用本地 `getDetailData(id)` → `getDetails(id)`，即
`GET /cs/categorys/{id}`（一个*分类*接口）—— 其结果（`fromData.value`）从未被使用。意图 UNKNOWN；将
列表的编辑路径视为直接进入向导。

接口：`getCoursesPage`、`getDetails`（误用）、`deleteCourses`、`baseUpShelf`、`baseDownShelf`、`baseBeforeUpShelf`。

#### 2.1.2 `/curriculum/add/:id` → `course/add.vue`（5 步向导宿主）

轻量编排组件。渲染 `Steps` + `Title` + 恰好一个步骤子组件（`v-if="active === n"`），外加一个页脚。

| 步骤 `active` | 中文（来自 `stepData`） | 子组件 | 子组件 `handleSubmit(str)` 接口 |
|---|---|---|---|
| 0 | 基本信息 | `course/base/index.vue` | `baseInfoSave` |
| 1 | 课程目录 | `course/catalogue/index.vue` | `baseCatalogueSave`（步骤 2） |
| 2 | 课程视频 | `course/video/index.vue` | `baseVideoSave` |
| 3 | 课程题目 | `course/topic/index.vue` | `baseCatalogueSave`（步骤 4）+ `baseSubjectSave` |
| 4 | 课程老师 | `course/tearch/index.vue` | `baseTeachersSave` |

- `active` 通过 store `setStepActive` 持久化到 `localStorage.active`；在 `onUnmounted` 时把 active 与 stepNum 重置为 0。
- `courseId = route.params.id`（创建时为字符串 `"null"`）；子组件在首次保存后触发 `getCourseId(newId)`。
- `Title.vue` 打印当前步骤的中文名 + 固定提示
  `请您遵守国家相关规定，切勿上传低俗色情、暴力恐怖、谣言诈骗、侵权盗版等相关内容！`
- 页脚按钮：取消（打开 `Cancel` 对话框 `此操作将不会保存您所做的更改，是否继续？` → `/curriculum/index`）、
  上一步（`active !== 0`）、保存并返回（传入 `'getback'`）、保存并下一步（`active !== 4`）。
  两个保存按钮都使用 `v-preventReClick`。
- `Steps.vue` 基于 `stepData` 渲染 `el-steps simple finish-status="success"`；只有步骤 `< store.getStepNum`
  可点击（`stepSuc`），并且挂载时会自动触发 `getActive(stepNum - 1)`。

#### 2.1.3 步骤 1 —— `course/base/index.vue`（基本信息）

| 字段（prop） | 中文 label | 控件 | 校验 / 说明 |
|---|---|---|---|
| `thirdCateId` | 课程分类： | `el-cascader`（可清空、可筛选、collapse-tags，`{label:'name',value:'id',children:'children'}`），选项 `getTypeAll({admin:true})` | 必填，`trigger:'change'`，提示 `课程分类为空，请选择课程分类`。当 `!canUpdate` 时，一个绑定 `cateNames` 的普通 `el-input` 替换它 |
| `name` | 课程名称： | `el-input` + `{n}/30` 计数器 | 必填；异步 `validateName` → `setCoursesName({name,id})` → `res.data.existed` → 报错 `课程名称重复，请重新输入`；为空 → `课程名称为空，请填写课程名称`。通过 `validateTextLength` 限制最多 30 字符 |
| `coverUrl` | 课程封面： | `UploadImage`（`isCourse=true`）；触发 `getFlag`、`getCoverUrl`、`setUplad` | 必填；`validateUpload` → `课程封面为空，请上传课程封面` |
| `free` | 售卖模式： | `el-radio-group` 遍历 `sellingModelData`，**`:label="index"`** 因此数组索引就是值（0 免费 / 1 付费） | 必填 → `售卖模式为空，请选择售卖模式`。注意：加载时会反转 `free`（`free = free ? 0 : 1`） |
| `price` | 课程价格： | `el-input type="number"` + `元`，仅当 `free === 1` 时显示 | 必填，`validatorPrice`；限制 `< 100000`；失焦时通过 `decimalsReplenish` 格式化 |
| `purchaseEndTime` | 下架时间： | `el-date-picker type="datetime"`，`value-format="YYYY-MM-DD HH:mm:ss"`，`disabledDate` = 早于当前时间，`default-time` 23:59:59 | 必填 → `下架时间为空，请设置下架时间` |
| `radio` | 学习有效期： | `el-radio-group` —— `1` 限时 / `2` 永久 | 必填 → `学习有效期为空，请设置学习有效期` |
| `validDuration` | （空标签） | `el-input type="number"` + `月`，限时（学习有效期为限时）时显示 | 必填，`validatorValidDuration`；限制在 1–99 |
| `introduce` | 课程介绍： | `el-input type="textarea"`，placeholder `请输入，最多可添加200个字`，`{n}/200` | 必填 → `课程介绍为空，请输入课程介绍` |
| `usePeople` | 适用人群： | textarea，最多 200，`{n}/200` | 必填 → `适用人群为空，请输入适用人群` |
| — | 教师介绍： | **静态硬编码演示块** —— 头像 `img_touxiang_small@2x.png`，姓名 `武大庆`，头衔 `大厂高级前端开发工程师`，固定段落，tooltip `用户端将自动展示教师信息，无需手动设置` | 不是表单字段 |
| `detail` | 课程详情： | textarea，placeholder `请输入，最多可添加500个字`，`{n}/500` | 必填 → `课程详情为空，请输入课程详情` |

- `rules` 中还定义了一个未使用的 `valid` 键（`free` 的重复）。
- 长度计数器：`watch(fromData)` 重新计算 `nameNumVal`(30)、`introNumVal`(200)、`usePeopleNumVal`(200)、
  `detailNumVal`(**200**)，而输入处理器把 `detail` 截断在 **500** —— 不一致（旧版缺陷）。
- `watchEffect` 读取 `route.params.id`；仅当其不是字符串 `"null"` 时才加载详情 → `getCoursesDetail(id)`
  （`see=0`）。加载时会做映射转换：`free = free ? 0 : 1`、`radio = validDuration > 99 ? '2' : '1'`、
  `price = price / 100`；还会 `store.setStepNum(fromData.step)`。
- **提交载荷** `baseInfoSave`（POST `/cs/courses/baseInfo/save`）：
  `{ id, name, coverUrl, detail, thirdCateId (三级 id；当 cascader 数组有 3 项时取 `[2]`),
  introduce, price: free === 0 ? 0 : Number(price) * 100, purchaseEndTime, usePeople,
  free: free === 0, validDuration: isTimeLimit ? validDuration : '9999' }`
  → `9999` 表示永久。成功：`恭喜你，操作成功！`，触发 id、`getActive(1)`，然后 `'getback'` → `/curriculum/index`，
  否则 `/curriculum/add/{id}`。

#### 2.1.4 步骤 2 —— `course/catalogue/index.vue`（课程目录）

可折叠的章列表（`el-collapse accordion`）。加载 `getCoursesCatalogue({id, see:false, withPractice:0})`。
若响应为空，则压入一个空白章：`{id:null, subId:'0101', index:1, name:'章名称', courseId:1, type:1, sections:[], canUpdate:true}`。

| 元素 | 中文 | 行为 |
|---|---|---|
| 工具栏 | 新增章 | 压入 `{id:null, subId:'010'+n, index:n, name:'章名称', courseId:1, type:1, sections:[], canUpdate:true}` |
| 章行 | （名称内联编辑） | 点击名称 → `el-input`；placeholder 默认 `章名称`；30 字符限制 |
| 章行 | 章排序 | 打开 `catalogue/sort.vue` 对话框 —— 标题 `章排序`，字段 `将本章移动至序号：`（`el-input-number`，最小 `maxIndexOnShelf+1`，最大为章数量）；未变更时报错：`序号错误，请重新输入!` |
| 章行 | 添加小节 | 压入 `{id:null, subId:len+1, index:null, name:'小节名称', isEdit:false, type:2, canUpdate:true}` |
| 章行 | 删除本章 | 若该章含小节 → 对话框 `该章节下包含{n}个小节，是否继续删除？`；否则直接删除 |
| 小节列 | 序号 / 小节名称 / 排序 / 操作 | 序号零填充（`01`…），名称可内联编辑 |
| 小节行 | 排序 | `up` / `down` 箭头图标；在 `maxSectionIndexOnShelf` 之上被阻止；两端使用 `upforbid`/`downforbid` 类 |
| 小节行 | 删除本节 | 对话框 `若删除该小节，阶段三、四中的小节将一同删除，是否继续删除？` |
| 空名称错误 | — | `章名称为空，请输入章名称` / `小节名称为空,请输入小节名称` |

提交 → `baseCatalogueSave({ datas: itemData, id: courseId, step: 2 })`（POST `/cs/courses/catas/save/{id}/{step}`，
请求体 = 原始章数组）。成功 → `getActive(2)`。

#### 2.1.5 步骤 3 —— `course/video/index.vue`（课程视频）

| 列 | 中文 | 说明 |
|---|---|---|
| 序号 | 序号 | 零填充 |
| （名称） | 小节名称 | 纯文本 |
| （媒体） | 视频名称 | 点击文件名 → `Preview` 视频对话框；删除图标清除绑定。为空时提供 选择视频（打开 `addVideo.vue`）和 本地上传（`el-upload`） |
| （时长） | 视频时长 | `formatSeconds(mediaDuration)` |
| （预告） | 免费试看 | `el-switch` `active-text="试看3分钟"`，课程免费时禁用 |

**本地上传流程（腾讯 VOD）：** `el-upload` 使用 `action="#"` 与自定义 `:http-request`
→ 拒绝非 `video/mp4` / `video/quicktime` 的文件，提示 `仅支持上传mp4格式的文件!`
→ `ElLoading.service({text:'视频上传中…'})` → `new TcVod({ getSignature })`，其中 `getSignature` 返回
`getMediaUpload()` 的 `res.data` → `tcVod.upload({mediaFile, fileParallelLimit:1, chunkParallelLimit:1})`
（事件 `media_progress`、`media_upload`）→ 在 `done()` 时 POST `mediaUpload({ fileId })` → 成功后填充
`mediaName = data.filename`、`mediaId = data.id`、`mediaDuration = data.duration`，toast `上传成功`。
`getVodSignature()` 存在但已废弃（then/catch 为空）。`handleChange`/`handleRemove`/`handleProgress` 都是空操作。

提交 → `baseVideoSave({ datas: [{ cataId, mediaId, trailer, videoName: mediaName, mediaDuration }], id: courseId })`。
另外仅为了读取 `free` 而加载 `getCoursesDetail(courseId)`。

`video/addVideo.vue` —— 对话框 `选择媒资视频`：搜索 `请选择视频名称关键字`（`searchData.name`）；
表格 `选择`(radio) / 序号 / 视频名称 `filename` / 大小（MB）`size`（÷1024÷1024，两位小数）/ 视频时长 `duration`
（`formatSeconds`）/ 上传人 `creater` / 当前引用次数 `useTimes` / 上传时间 `createTime`（`moment` `YYYY.MM.DD HH:mm:ss`）；
请求 `getMedia({pageSize:10000, pageNo:1, sortBy:'id', isAsc:false})`；已被该课程引用的视频标记为
`disabled`；页脚 取消 / 提交；点击行选中。

#### 2.1.6 步骤 4 —— `course/topic/index.vue`（课程题目）

章头部新增 添加阶段考试（已有阶段考试的章禁用：`item.isCheck`）。
小节列：序号 / 小节名称 / 题目 / 题目数目 / 题目分数 / 操作。

| 操作 | 中文 | 效果 |
|---|---|---|
| 章 | 添加阶段考试 | `addTopic()` → GET `/cs/courses/generator` → 追加 `{id: res.data.id, name:'阶段考试', type:3}` |
| 小节 | 设置题目 / 查看题目 | 文本取决于 `subjectNum > 0`；打开 `topic/SetTopic.vue` |
| 小节 | 删除阶段考试 | 仅当 `val.type === 3`；对话框 `此操作将永久删除阶段测试，是否继续？` |

提交 → `baseCatalogueSave({datas: itemData, id: courseId, step: 4})`，然后 `saveSubject()` →
把 `jectData`（来自 `getSubjects({id})`，GET `/cs/courses/subjects/get/{id}?see=0`，并剥掉 `subjects`）
合并为 `[{cataId, subjectIds}]` 并 POST `baseSubjectSave({datas, id})`。成功 → `getActive(4)`。

`topic/SetTopic.vue` —— 对话框 `选择题目`（width 1094）：
- 搜索：题目分类（`el-cascader` **multiple**，选项 `getTypeAll({admin:true})`，label 显示子项数量；
  触发 `thirdCateIds` = 三级 id 用 `,` 连接）与 题目名称（`name`）。
- `el-transfer` `:titles="['题目库','已选题目']"` `:props="{key:'id',label:'name'}"`，`height="500"`，
  数据来自 `getSubjectPage({pageSize:1000, pageNo:1, sortBy:'update_time', isAsc:false, thirdCateIds, name})`。
- 头部：`已选题目：{n}/40 总分：{score}分`。硬上限 40（`最多选择40条数据！`），总分由所选 id 的
  `baseData.score` 求和得到。
- 悬停选项时调用 `getDetails(id)` 并显示 popover：正确答案（通过 `numLetter` 得到字母）、答案解析
  （为空时显示 `无`）、题目难度（`1` 简单 / `2` 中等 / 其他 困难）、题目分数（`score`）。
- 页脚 取消 / 保存；保存时触发 `{value, totalScore}`；未选择 → `已选题目为空，请设置测试题目！`。
- `formatSeconds` 在此处被导入但未使用。

#### 2.1.7 步骤 5 —— `course/tearch/index.vue`（课程老师）

列表列：序号 / 教师名称 / 教师介绍 / 排序 / 用户端是否显示 / 操作。
- 通过 `getTeachers({id: courseId, see:false})` 加载已选教师。
- 教师名称单元格：头像 `val.photo`（点击 → `ImageMagnify` 对话框）、`val.name`。
- 教师介绍：3 行省略；当 `introduce.length > 50` 时使用 `el-popover`（placement `bottom-start`）。
- 排序：上/下箭头（首行 `upforbid`，末行 `downforbid`）。
- 用户端是否显示：图标 `normalIcon`/`forbidIcon` + `显示` / `隐藏`；操作列可内联切换
  （按钮文本相反：`隐藏`/`显示`）。
- 操作：隐藏/显示 切换、删除（对话框 `此操作将该老师移除本课程，是否继续？`）。
- 工具栏：`AddButton` 文本 `选择教师` → 打开 `tearch/add.vue`。
- 选择器对话框 `选择老师`：搜索 请输入教师名称 → `getTeacherser`（GET `/us/teachers/page`）；
  `el-table` 带 `type="selection"` `reserve-selection`，`row-key` = `row.id`；列 教师名称 / 教师手机号 `cellPhone` /
  负责课程数量 `courseAmount`；已选行在打开时和数据变化时会被重新勾选。
  **最多 5 名教师**（`最多可设置5名课程老师!`）。选中时复制 `obj.introduce = obj.intro`。
- 提交 → `baseTeachersSave({ teachers: [{id, isShow}], id: courseId })`。
  一个都没选 → `请至少设置一名教师`；没有可见的 → `请至少选择一名在用户端展示的教师`；
  成功 → toast `恭喜你，操作成功！` + `router.push('/curriculum/index')`（总是返回列表）。

#### 2.1.8 `/curriculum/details/:id` → `course/details.vue`（课程详情，只读）

头部：封面 `courseData.data.coverUrl`（382×215）；标题 `cateNames` + 状态标签
（`1` 待上架 / `2` 已上架 / `3` 已下架 / `4` 已完结）；4 个统计卡片 —— 报名人数 `enrollNum人`、学习人数 `studyNum人`、
退款人数 `refundNum人`、课程实付金额 `(price/100).toFixed(2)元`；页脚行 —— 课时数量 `cataTotalNum`、
课程创建人 `createrName`、创建时间 `createTime`、课程评分 `coureScore`（原文如此，sic）、课程更新人 `updaterName`、更新时间 `updateTime`
（日期经 `formatTimeOrdinary`）。底部按钮 返回 → `/curriculum`。

标签页（`TableSwitch.vue`，静态 `[{id:1,name:'课程介绍'},{id:2,name:'课程目录'},{id:3,name:'课程视频'},{id:4,name:'课程题目'}]`）：

| 标签页 | 组件 | 内容 |
|---|---|---|
| 课程介绍 | `components/CourseAbout.vue` | 课程分类 `cateNames` / 课程名称 `name` / 售卖模式 `free ? 免费 : 收费` / 课程价格 `price/100元` / 课程下架时间 `purchaseEndTime` / 课程有效期 `validDuration > 99 ? 永久 : {n}月` / 课程介绍 `introduce` / 适学人群 `usePeople` / 授课老师（swiper，每屏 2 个，字段 `icon`、`name`、`job`、`introduce`）/ 课程详情 `detail` |
| 课程目录 | `components/courseCatalogue.vue` | 与步骤 2 相同的章/小节布局，但所有操作都渲染为禁用文本（`章排序`、`添加小节`、`删除本章`、`删除本节` 带 `textForbidden`） |
| 课程视频 | `components/CourseVideo.vue` | 序号 / 小节名称 / 视频名称 / 视频时长 / 免费试看（switch 禁用）；点击文件名 → `Preview` |
| 课程题目 | `components/detailTopic.vue` | 序号 / 小节名称 / 题目 / 题目数目 / 题目分数 / 操作；查看题目（`subjectNum === 0` 时置灰）→ `detailwatchTopic.vue` 对话框（SetTopic 的只读变体）；删除阶段考试 渲染为禁用 |

接口：`getCourseDetail(id)`（`see=1`）、`getcourseTeacher(id)`（`see=1`）、`getcoursesListData(id)`
（`?see=1&withPractice=0`）。`detailTopic.vue` 仍导入 `baseCatalogueSave` 并定义了一个 `handleSubmit`，
但该页面从不调用它（废弃代码）。

### 2.2 curriculum/type — 课程分类

#### `/curriculum/type` → `type/index.vue`

树形表格（`row-key="id"`、`:tree-props="{children:'children', hasChildren:'hasChildren'}"`、
`:default-expand-all="isExpandAll"`，由搜索/重置切换）。

**搜索：** 分类状态（`searchData.status`、`el-select`、`statusData`：1 正常 / 0 禁用）、分类名称（`searchData.name`），
按钮 搜索 / 重置。

**请求** `getCurriculumType({pageSize:10, pageNo:1, ...searchData})` — `GET /cs/categorys/list`。
响应 `res.data` 直接作为树使用（不解包 `list`/`total`，无分页 UI）。

| prop | 中文表头 | 备注 |
|---|---|---|
| `name` | 分类名称 | min-width 340；渲染为 `name (n)`，其中 n = `children.length` |
| `courseNum` | 课程数量 | min-width 160 |
| `index` | 排序 | min-width 150 |
| `updateTime` | 更新时间 | min-width 220，`formatter=formatTime` |
| `status` | 状态 | min-width 120；`0` → `禁用` + `forbidIcon`，否则 `正常` + `normalIcon` |
| — | 操作 | `fixed="right"`，min-width 265 |

**行操作：**

| 中文 | 条件 | 效果 |
|---|---|---|
| 添加二级分类 (`level===1`) / 添加三级分类 (`level===2`) | 依据 `row.level` | 触发 `handleAdd(row)` → 以该行为父级打开对话框 |
| 添加三级分类（禁用） | `row.level === 3` | 渲染为 `textForbidden` |
| 编辑 | 始终 | `getDetails(row.id)` → `GET /cs/categorys/{id}` → 填充表单 |
| 禁用 / 启用 | 文案随 `row.status` 翻转 | 禁用（`status===1`）→ 确认对话框，`statusText = row.name`；启用 → 直接调用 |
| 删除 | 仅当 `status === 0` 时启用；`status === 1` 时使用 `textForbidden` | `courseNum === 0` → 确认 `此操作将永久删除该分类，是否继续？`；否则报错 `该分类下含有课程，无法删除!` |

状态切换 → `editCurriculumStatus({ id, status: row.status == 1 ? 0 : 1 })`
（PUT `/cs/categorys/disableOrEnable`）；提示 `禁用成功!` / `启用成功!`。删除 → `deleteType(id)`。

**新增/编辑对话框**（`components/add.vue`，标题 新增课程分类 / 编辑课程分类）：

| 字段 | 中文标签 | 控件 | 校验 |
|---|---|---|---|
| （只读） | 所属一级分类： | 静态文本，当 `firstLevelData.level === 1` 时显示 | — |
| （只读） | 所属二级分类： | 静态文本，当 `twoLevelData.level === 2` 时显示 | — |
| `name` | 分类名称： | `el-input` + `{n}/15` 计数器（最多 15） | 必填 `分类名称不能为空！`；`min: 2` → `请输入2-15个字符！` |
| `index` | 排序： | `el-input-number` `:min="1" :max="15"`，提示 `请输入数字，数字越小排名越靠前` | 必填，`indexValidate` |

提交：`fromData.id === undefined` 时为新增 → `addCurriculumType({name, index: index.toString(), parentId})`
（POST `/cs/categorys/add`；顶级分类的 `parentId` 为 `"0"`）→ toast `新增成功!`；
编辑 → `editCurriculumType({id, name, index: index.toString()})`（PUT `/cs/categorys/update`）→ toast `编辑成功!`。
底部 取消 / 保存。

接口：`getCurriculumType`、`getDetails`、`addCurriculumType`、`editCurriculumType`、`editCurriculumStatus`、`deleteType`。

### 2.3 curriculum/media — 媒资管理

#### `/curriculum/media` → `media/index.vue`

两个标签页：`已上传`（`name="first"`）/ `上传中`（`name="second"`）。工具栏包含一个 `el-upload`
（`action="#"`、`:multiple="true"`、`:limit="100"`、`:show-file-list="false"`、自定义 `:http-request`），其
触发按钮文案为 `上传视频`。存在被注释掉的 `批量暂停` / `批量删除` 按钮，但已禁用。

**搜索（`components/Search.vue`）：** 仅 `视频名称` → `searchData.name`（`el-input`，可清空，前缀图标
`Search` 被 CSS 隐藏）+ 单个 搜索 按钮（**无重置**）。

`searchData = { pageSize: 10, pageNo: 1, sortBy: 'id', isAsc: false }`；`getMedia(searchData)` → `res.data.list` / `res.data.total`。

**已上传表格（`components/TableList.vue`）：**

| prop | 中文表头 | 备注 |
|---|---|---|
| — | 序号 | `type="index"`，width 100 |
| （无） | 视频名称 | 渲染 `ellipsis(filename, 10) + ' .mp4'` |
| `size` | 大小（MB） | `(size/1024/1024).toFixed(2)` |
| `duration` | 视频时长 | `formatSeconds(duration)` |
| `creater` | 上传人 | — |
| `useTimes` | 当前引用次数 | `sortable="custom"`（处理函数仅 `console.log` — **排序未接线**） |
| `createTime` | 上传时间 | `sortable="custom"`，`formatter=formatTime` |
| — | 操作 | `fixed="right"`；预览、删除 |

- 预览 → `Preview` 组件 `getId(id)` + 对话框。
- 删除 → 当 `useTimes > 0` 时禁用（`textForbidden`）；确认 `此操作将删除该视频，是否继续？` →
  `deleteMedia(id)` → toast `删除成功!`。
- `deleteMediaAll`（批量 DELETE `/ms/medias`）在 API 层已定义，但**从未被调用**。

**上传中表格（`components/UploadCenter.vue`）：** 列 选择（`type="selection"`，处理函数声明在列上但 Vue 会忽略）/
序号 / 视频名称（`name`）/ 大小（MB）（`size`）/ 状态（`el-progress :percentage="videoUploadPercent"`，
仅当 `videoFlag` 时显示）/ 操作（`isStop` 时为 `上传`，否则为 `暂停`；`status > 0` 时 `删除` 置灰）。
删除确认：`此操作将取消上传视频，是否继续？` → 触发 `deleteUpload`。
分页为**客户端分页**：`itemData = props.baseData.slice(0, 10)`，`total = props.baseData.length`
（在 `onUpdated` 中重新计算）。**BUG：`handleSizeChange` / `handleCurrentChange` 引用了本组件中未定义的裸
`baseData` → 使用分页器时会抛 `ReferenceError`。**

**上传流程（腾讯 VOD `vod-js-sdk-v6`）：** 挂载时用
`getSignature = () => getMediaUpload().then(res => res.data)` 构建单个 `TcVod` 实例。
`httpRequest(file)` → 扩展名检查（`mp4` / `mpg` / `vob`，否则 toast `仅支持上传mp4格式的文件!`）与大小
检查 `< 2048 MB`（toast `上传视频大小不能超过2G!` — **但类型为 `type:'success'`，是个 bug**）→ `tcVod.upload({mediaFile, fileParallelLimit:1, chunkParallelLimit:1})`
推入 `uploaderG` → `media_progress` 将 `info.total === val.size` 映射为 `videoUploadPercent = parseInt(percent*100)`
→ `done()` → POST `mediaUpload({ fileId, filename, mediaUrl })` → `getList()`。
已完成的行会被移出；列表清空时，打开 `components/Video/index.vue` 对话框并传入
`videoNumber`。`handleChange` 还会按 MIME 类型（`video/mp4`、`video/quicktime`）过滤。
`continueUpload(row)` 重启被取消的上传器并把暂停前的百分比加上；`suspendUpload(row)` 调用
`uploader.cancel()` 并设置 `isStop`。

**`/video/:id` → `curriculum/media/video.vue` 是 0 字节文件** — 该独立路由不渲染任何内容。
`handleProgress` / `handleRemove` / `uploadVideoFileCancel` 是空占位。

### 2.4 interactive — 互动问答

#### 2.4.1 `/interactive/index` → `interactive/index.vue`（问答管理）

**搜索：** 问题状态（`searchData.status`、`questionsData` 1 已查看 / 0 未查看）、课程名称（`searchData.courseName`）、
提问时间（`el-date-picker` `datetimerange`，`YYYY-MM-DD HH:mm:ss`，至）→ `beginTime` / `endTime`。
按钮 搜索 / 重置。重置还会清空 `thirdCateId`、`beginTime`、`endTime` 和 `isSearch`。
请求：`getQuestionPage(searchData)`，参数 `{pageSize:10, pageNo:1, status, courseName, beginTime, endTime}`
→ `res.data.list` / `res.data.total`。

**表格列（`components/TableList.vue`）：**

| prop | 中文表头 | 备注 |
|---|---|---|
| — | 序号 | width 100 |
| `title` | 问题标题 | min-width 300；存在 `description` 时用 `el-popover`（hover，宽度 300px）显示 `问题描述：{description}` |
| — | 课程所属章节 | width 350，渲染 `chapterName-sectionName` |
| `courseName` | 课程名称 | width 350 |
| `categoryName` | 课程分类 | width 350 |
| `userName` | 提问学员昵称 | min-width 150 |
| `answerAmount` | 回答数量 | sortable，min-width 150 |
| `createTime` | 提问时间 | min-width 220，`formatter=formatTime` |
| — | 用户端状态 | `!row.folded ? 显示 : 隐藏` |
| — | 问题状态 | `row.status === 0 ? 未查看 : 已查看` |
| — | 操作 | `fixed="right"`；查看 / 隐藏 / 显示 |

行操作：查看 → `/interactive/details/{id}`；隐藏（当 `!row.hidden` 时渲染）→ 确认对话框
`此操作将隐藏该条提问及所属的回答和评价，是否继续隐藏？` → `setQuestionsFolded({id, hidden:true})` → toast `该条问答已隐藏`；
显示（当 `row.hidden` 时渲染）→ 立即 `setQuestionsFolded({id, hidden:false})` → toast `该条问答已显示`。
**不一致：** 显隐切换依据 `row.hidden`，而 用户端状态 列渲染的是 `row.folded`。

#### 2.4.2 `/interactive/details/:id` → `interactive/details.vue`（问题详情）

`questionId = route.params.id`。加载 `getQuestionsDetails(id)` → 问题对象，以及
`getReplies({ questionId })` → `res.data.list` / `res.data.total`（分页状态 `{pageSize:10, pageNo:1, isAsc:false, sortBy:'id'}`）。

**`components/BaseInfo.vue`（问题头部）：** 头像 `userIcon` + `userName`；`title`；按钮
`我来回复` 与 `显示`/`隐藏`（文案取自 `baseData.hidden`）；`提问时间：{createTime}`；`description`。
底部清单：`课程分类：{categoryName}`、`课程名称：{courseName}`、`课程负责老师：{teacherName}`、
`所属章节：{chapterName}/{sectionName}`、`回答数量：{answerAmount}`（为 0 时显示 `暂无`）、`用户端状态：{hidden ? 隐藏 : 显示}`。
隐藏 → 确认 `此操作将隐藏该条提问及所属的回答和评价，是否继续隐藏？` → `setQuestionsFolded({id, hidden:!hidden})`
→ toast `恭喜你，操作成功！` + 刷新详情与列表。

**`components/AnswerItem.vue`（回答列表，标题 `回答列表`）：**

| prop | 中文表头 | 备注 |
|---|---|---|
| — | 序号 | width 100 |
| — | 学员昵称 | `userIcon` 图片 + `userName` |
| — | 回答内容 | width 350，两行省略号 + 当 `content.length > 50` 时 `el-popover`（top-start） |
| `replyTimes` | 回答数量 | width 150 |
| — | 点赞数量 | width 150；点赞图标（`row.liked` 时加 `active` 类）+ `likedTimes` |
| `createTime` | 回答时间 | min-width 200，`formatter=formatTime` |
| — | 操作 | `fixed="right"`；回复 / 隐藏 / 显示 / 查看更多 |

- 回复 → `Reply` 对话框 → `saveQuestionsReply({ content, answerId: targetReplyId, anonymity:false, questionId: baseData.id, isStudent:false })`；内容为空 → `回复内容不能为空，请输入`。
- 隐藏/显示 → `setAnswersFolded({id, hidden})`；当父级问题为隐藏状态时以 `上一级回复为隐藏状态，无法显示` 阻止；toast `该条回答已隐藏` / `该条回答已显示`。
- 点赞 → 乐观更新 `liked` 翻转 + `likedTimes ± 1`，随后 `setLiked({id, liked})`。
- 查看更多 → `/interactive/replies?id={answerId}&qId={questionId}`。
- 返回 → `/interactive/index`。

**`components/Reply.vue`（对话框 `我来回复`）：** 单字段 `content` — `el-input type="textarea"`、
placeholder `请输入您的回复，学员很期待您的回复哦！`、`resize="none"`、`{n}/200` 计数器，最多 200 字符；
底部 取消 / 保存。对外暴露 `fromData`。

#### 2.4.3 `/interactive/replies` → `interactive/commentDetails.vue`（回答详情）

**该路由未声明 `:id` 参数。** 页面从 `route.query.id`（回答 id）和
`route.query.qId`（问题 id）初始化 — 因此只能通过这两个查询参数进入，而最初的
`route.params.id` / `route.params.qId` 读取结果始终为 `undefined`。
加载 `getAnswersDetails(repliesId)`（`GET /ls/admin/replies/{id}`）→ `baseData`，以及
`getReplies({ ...searchData, answerId: repliesId })`，其中 `searchData = {pageSize:10, pageNo:1, admin:true}` →
评论列表。

**`components/BaseInfoReplie.vue`（回答头部）：** 头像 `userIcon` + `userName`；按钮
`我来评论` 与 `显示`/`隐藏`（取自 `baseData.hidden`）；`回答时间：{createTime}`；`content`；
点赞图标（`baseData.liked` / `likedTimes`）→ `setLiked({id, liked})`；`回答数量：{replyTimes}`。
隐藏 → `setAnswersFolded({id, hidden: !hidden})`，受父级 `replyFolded` 保护（`上一级回复为隐藏状态，无法显示`）。
回复/评论提交意图为 `{content, answerId, anonymity:false, questionId, isStudent:false}` —
**BUG：它调用了 `getQuestionsReply(parent)`，该函数既未导入（导入项为
`saveQuestionsReply, setAnswersFolded, setLiked`）也未定义 → 提交时抛 `ReferenceError`。**

**`components/CommentItem.vue`（评论列表）：**

| prop | 中文表头 | 备注 |
|---|---|---|
| — | 学员昵称 | min-width 280；`userIcon` + `userName` + 存在时 `' 回复 ' + targetUserName` |
| — | 评论内容 | width 350，省略号 + 当 `content.length > 50` 时 `el-popover` |
| — | 点赞数量 | min-width 120，点赞图标 + `likedTimes` → `setLiked` |
| `createTime` | 评论时间 | min-width 200，`formatter=formatTime` |
| — | 操作 | `fixed="right"` width 150；回复 / 隐藏 / 显示 |

回复载荷：`{ content, answerId: baseData.id, targetReplyId, targetUserId, anonymity:false, questionId, isStudent:false }`
→ `saveQuestionsReply`。隐藏/显示 → `setAnswersFolded({id, hidden})`，同样有父级隐藏保护。
返回 → `/interactive/details/{questionId}`。

### 2.5 note — 笔记管理

#### 2.5.1 `/interactive/note` → `note/index.vue`

**搜索（`components/Search.vue`）：** 状态（`searchData.hidden`、`showStautsData` 0 显示 / 1 隐藏）、
课程名称（标签为 `课程名称` 但绑定 `searchData.name`；prop 名为 `noteName`）、
笔记发布时间（`datetimerange`，`YYYY-MM-DD HH:mm:ss`，至）→ `beginTime` / `endTime`。
按钮 搜索 / 重置。请求 `getNotesPage(searchData)` → `res.data.list` / `res.data.total`。

| prop | 中文表头 | 备注 |
|---|---|---|
| — | 序号 | width 100 |
| — | 课程名称 | min-width 350，渲染 `courseName` |
| — | 所属章节 | width 350，渲染 `chapterName-sectionName` |
| — | 笔记内容 | width 350，省略号 + 当 `content.length > 50` 时 `el-popover` |
| `authorName` | 笔记作者 | width 180 |
| `createTime` | 发布时间 | min-width 220，`formatter=formatTime` |
| `usedTimes` | 引用次数 | sortable，min-width 150 |
| — | 点赞次数 | sortable，min-width 150；**渲染的是 `answerAmount ?? '0'`，而非 `likedTimes` — 字段不匹配** |
| — | 状态 | `!hidden ? 显示 : 隐藏` |
| — | 操作 | `fixed="right"`；查看 / 隐藏 / 显示 |

隐藏 → 确认 `此操作将隐藏该条笔记，是否继续隐藏？` → `setNotesFolded(id)` → `该条笔记已隐藏`；
显示 → `setNotesShow(id)` → `该条笔记已显示`；查看 → `/interactive/noteDetails/{id}`。
`removeHTMLTag` 与 `statusData` 已导入但未使用。

#### 2.5.2 `/interactive/noteDetails/:id` → `note/details.vue`

`getNoteDetails(id)` → `fromData`；`hidden` 被归一化为 `1`/`0`。
**BUG：随后它调用 `getCourseOrderData(fromData.value.orderDetailId)` — 该函数在本文件中未定义也未
导入（仅存在于 `order/details.vue` 和 `refund/details.vue` 中）→ 一旦笔记加载成功即抛 `ReferenceError`。
该页面实际上已损坏。**

`components/BaseInfo.vue` — 区块 `笔记课程信息`：`ID编号`=`id`、`课程分类`=`categoryNames`、
`所属章节`=`chapterName/chapterName`（**`chapterName` 被渲染了两次 — 大概本应是 `sectionName`**）、
`所选时间`=`formatSeconds(noteMoment)`、`被引用次数`=`usedTimes`（默认 0）、`是否展示`=`!hidden ? 显示 : 隐藏`。
区块 `笔记内容`：`笔记作者`=`authorName`、`作者手机号`=`authorPhone`、`笔记发布时间`=`createTime`、
`引用人信息`=`gathers.toString()`、`笔记内容`=`content`。

`components/Result.vue` — 区块 `审批操作`：`用户端是否展示：` 单选组，基于 `showStautsData`
（0 显示 / 1 隐藏）绑定到 `baseData.hidden`；校验键为 `folded`（**与所绑定的 prop 不匹配**，
提示 `审批结果为空，请选择审批结果`）。提交 → `hidden === 1 ? setNotesShow(route.params.id) : setNotesFolded(route.params.id)`
然后 `router.push('/interactive/note')`。**BUG：两个成功回调中都引用了 `msg`，但从未声明
→ 成功时抛 `ReferenceError`。** 备注 textarea 已被注释掉。

底部：返回 → `/interactive/note`；保存并返回。`Cancel` 已导入、`dialogCancelVisible` 已声明但
从未渲染（死代码）。

### 2.6 order — 订单管理

#### 2.6.1 `/order/index` → `order/index.vue`

**5 个硬编码统计卡片（万元）** — `累计订单金额（万元）`=12.56、`待支付金额（万元）`=1.56、
`已关闭金额（万元）`=0.56、`已退款金额（万元）`=1.00、`实收金额（万元）`=9.44。**模板中的字面量，无接口。**

**搜索（`components/Search.vue`）：**

| 字段（prop） | 中文标签 | 控件 | 选项 |
|---|---|---|---|
| `searchData.id` | 子订单ID | `el-input type="number"` | — |
| `searchData.status` | 订单状态 | `el-select` | `orderStatusData` |
| `searchData.refundStatus` | 退款状态 | `el-select` | `refundStatusData` |
| `searchData.payChannel` | 支付方式 | `el-select` | `payChannelCodeData`（`weixinPay` 微信 / `aliPay` 支付宝） |
| `searchData.mobile` | 学员手机号 | `el-input type="number"` | — |
| `datePicker` | 下单时间 | `datetimerange`，`YYYY-MM-DD HH:mm:ss`，至 | → `orderStartTime` / `orderEndTime` |

按钮 搜索 / 重置。请求 `getOrderPage({pageSize, pageNo, ...})` → `res.data.list` / `res.data.total`；
`realPayAmount` 与 `orderAmount` 除以 100 并通过 `decimalsReplenish` 处理。
未使用的遗留项：`datePicker` 默认值 `[formatYear(), formatYear()]`、`defaultTime`、`dateReceiveTimeOption`、`store`。

**表格（`components/TableList.vue`，`:default-sort="{prop:'create_time', order:'descending'}"`）：**

| prop | 中文表头 | 备注 |
|---|---|---|
| — | 序号 | width 100 |
| `id` | 子订单ID | min-width 230 |
| `orderId` | 总订单ID | min-width 230 |
| `name` | 学员昵称 | width 150 |
| `mobile` | 学员手机号 | min-width 160 |
| — | 实付金额 | min-width 140；`realPayAmount === '0' ? '免费' : '￥' + realPayAmount` |
| — | 订单金额 | min-width 140；**渲染 `price === '0' ? '免费' : '￥' + price`，但 `order/index.vue` 格式化的是 `orderAmount` — 字段不匹配** |
| — | 订单状态 | min-width 120；按状态显示徽标（见下） |
| — | 退款状态 | min-width 150；空时 `--` |
| `payChannel` | 支付方式 | min-width 120；空时 `--` |
| `createTime` | 下单时间 | min-width 200，`formatter=formatTime` |
| — | 操作 | `fixed="right"`；查看 → `/order/details/{id}` |

订单状态 渲染：`1` 未支付（`forbidIcon`）、`2` 已支付（`normalIcon`）、`3` 已关闭（`accomplishIcon`）、
`4` 已完成（`accomplishIcon`）、`5` 已报名（`normalIcon`）、**`6` 已退款（`normalIcon`）— 尽管状态 6 已从 `orderStatusData`
中注释掉，视图中仍处理它**。
退款状态 渲染：`undefined`/falsy → `--`；`1` 待审批（`forbidIcon`）、`2` 取消退款（`accomplishIcon`）、
`3` 同意退款（`normalIcon`）、`4` 拒绝退款（`accomplishIcon`）、`5` 退款成功（`normalIcon`）、`6` 退款失败（`forbidIcon`）。

#### 2.6.2 `/order/details/:id` → `order/details.vue`

`getDetails(id)` → `orderInfo.data`；`provide('getList', getList)` 以便 `refund.vue` 刷新父级。

**`components/detailBaseInfo.vue` — 区块 `订单进度`：**
顶部状态行：状态图片取自 `statusImg(status)` = `statusArr[status-1].img`，其中 `statusArr` 指向
`/src/assets/icon-wzf.png`、`icon-yzf.png`、`icon-gb.png`、`icon-ywc.png`、`icon-ybm.png`
（**这些文件在 `src/assets/` 中不存在 → 图片已损坏**），然后是 `fromData.message`，当设置了
`refundStatus` 时为 `refundStatusArr[refundStatus-1].msg`
（`1` 待审批、`2` 取消退款、`3` 同意退款、`4` 拒绝退款、`5` 退款成功、`6` 退款失败 — 图片 `icon-dsp/qx/ty/jj/cg/sb.png`，同样缺失）。
`el-steps :active="nodes.length"` `align-center`，每个 `nodes` 条目一个 `el-step`（`title=name`、
`description=formatTimeOrdinary(time)`、`status = i === 6 ? 'process' : 'success'`）。

| 区块 | 字段（label = 源字段名） |
|---|---|
| ID编号 | 总订单 `orderId`、子订单ID `id`、支付流水号 `payOrderNo`、退款ID `refundApplyId`、退款流水号 `refundOrderNo` |
| 申请人信息 | 学员名称 `studentName`、手机号 `mobile`、退款申请人 `refundProposerName`（等于 `studentName` 时加 `（学员）`，否则 `（管理员）`） |
| 支付/退款方式 | 支付方式 `payChannel`、退款方式 `refundChannel`、退款失败原因 `failedReason`（仅当 `refundStatus == 6`） |
| 申请/审批意见 | 申请退款原因 `refundReason`、申请退款说明 `refundMessage`、审批意见 `remark` |

**`components/Result.vue` — 区块 `订单信息`：** `发起退款` 按钮，仅当 `baseData.canRefund` 时可用
（否则禁用并内联 `background:#ffb9ae`）。课程行表头 `课程名称` / `课程价格(元)` /
`学习有效期` → `name`、`(price/100).toFixed(2)`、`studyValidTime`（为空时显示 `无`；当 `refundStatus == 5` 时额外一行
`退款课程无法学习`）。价格区块：`子订单总价` `(price/100).toFixed(2)元`、`优惠券` `couponRule`（`无`）、
`优惠金额` `(discountAmount/100).toFixed(2)`（`无`）、`实付金额` `(realPayAmount/100).toFixed(2)元`。
**BUG：`getorderList()` 在 `<script setup>` 中调用 `$emit("getList")` 却没有 `defineEmits` → `ReferenceError`。**

**`components/refund.vue` — 对话框 `选择退款原因`：** 字段 `退款原因`（`refundReason`）为纵向
`el-radio-group`；选项为五个标签
`由于技术故障引发课程无法学习` / `未使用优惠券` / `个人原因（个人网络原因、计划有变、账号异常等）` /
`课程内容不感兴趣` / `其他`（各自有数值 `value` 1–5，但 `:label="item.label"` 绑定的是**中文字符串**，
所以提交的是字符串）。字段 `退款说明：`（`questionDesc`，textarea，placeholder 请输入，
`maxlength="100"`，`show-word-limit`）。规则：`退款原因为空，请选择退款原因` / `退款说明为空，请输入退款说明`。
载荷 `{ refundReason, questionDesc, applyerType: 2, orderDetailId }` → `refund()`（POST `/ts/refund-apply`）
→ toast `申请成功!`；失败 toast 使用 `res.msg`。底部 取消 / 保存。`getlist` 即注入的父级 `getList`。

返回 → `/order/index`。`getCourseOrderData`/`getCourseOrderDetail` 为死代码（调用点已注释掉，
`getCourseOrderDetail` 从未导入）。

### 2.7 refund — 退款管理

#### 2.7.1 `/order/refund` → `refund/index.vue`

`getRefundPage(searchData)` → `res.data.list` / `res.data.total`。

**搜索（`components/Search.vue`）：**

| 字段（prop） | 中文 label | 控件 | 选项 |
|---|---|---|---|
| `searchData.id` | 退款ID | `el-input type="number"` | — |
| `searchData.refundStatus` | 退款状态 | `el-select` | `refundStatusData` |
| `searchData.orderDetailId` | 子订单号 | `el-input type="number"` | — |
| `searchData.orderId` | 总订单号 | `el-input type="number"` | — |
| `searchData.mobile` | 学员手机号 | `el-input type="number"` | — |
| `datePicker` | 退款申请时间 | `datetimerange`，`YYYY-MM-DD HH:mm:ss`，至 | → `applyStartTime` / `applyEndTime` |

**表格（`components/TableList.vue`）：**

| prop | 中文表头 | 说明 |
|---|---|---|
| — | 序号 | 宽度 100 |
| `id` | 退款ID | 最小宽度 230 |
| `orderDetailId` | 子订单ID | 最小宽度 230 |
| `orderId` | 总订单ID | 最小宽度 230 |
| — | 退款金额 | 宽度 150；`(refundAmount/100).toFixed(2)` |
| `proposerName` | 申请人 | 宽度 150 |
| `proposerMobile` | 申请人手机号 | 最小宽度 160 |
| — | 状态 | 最小宽度 150；`1` 待审批（`forbidIcon`），`2` 取消退款（`accomplishIcon`），`3` 同意退款（`normalIcon`），`4` 拒绝退款（`accomplishIcon`），`5` 退款成功（`normalIcon`），`6` 退款失败（`forbidIcon`） |
| `createTime` | 申请时间 | 最小宽度 200，`moment` `YYYY.MM.DD HH:mm:ss` |
| — | 处理人 | 宽度 150；`approverName` 或 `--` |
| — | 处理时间 | 最小宽度 220；`approveTime` 或 `--` |
| — | 退款时间 | 最小宽度 220；`refundSuccessTime` 或 `--` |
| — | 操作 | `fixed="right"`；`status === 1` 时 label 为 `处理`，否则为 `查看` → `/order/refundDetails/{id}` |

#### 2.7.2 `/order/refundDetails/:id` → `refund/details.vue`

`getDetails(id)` → `fromData.value`。底部按钮：返回（始终显示）→ `/order/refund`；
`保存并返回` / `保存并继续`，二者仅在 `fromData.status === 1` 时渲染。

**`components/BaseInfo.vue` —— 区块 `订单信息`：** 头部为 `申请原因：{refundReason}` 和 `退款说明：{refundMessage}`。

| 区块 | 字段（label = 源字段） |
|---|---|
| ID编号 | 总订单 `orderId`，子订单ID `orderDetailId`，支付流水号 `payOrderNo`，退款ID `id`，退款流水号 `refundOrderNo` |
| 申请人信息 | 学员名称 `studentName`，手机号 `mobile`，退款申请人 `refundProposerName` |
| 支付/退款方式 | 支付方式 `payChannel`，退款方式 `refundChannel` |
| 操作时间 | 下单时间 `orderTime`，支付时间 `paySuccessTime`，退款申请时间 `createTime`，退款审批时间 `approveTime` |

区块 `课程信息`：表头 `课程名称` / `课程价格(元)` / `课程有效期` → `name`、`decimalsReplenish(price/100)`、
`studyValidDuration || '--'`，外加一条始终渲染的警告 `退款课程无法学习`。价格区块：
`子订单总价` `price/100元`，`优惠券` `couponRule` 否则 `未使用优惠券`，`优惠金额`（`0` → `0.00元`，否则 `discountAmount/100元`），
`实付金额`（`0` → `0.00元`，否则 `realPayAmount/100元`）。

**`components/Result.vue` —— 区块 `处理结果`。** 当 `baseData.status === 1` 时渲染审批表单：

| 字段 | 中文 label | 控件 | 校验 |
|---|---|---|---|
| `fromData.approveType` | 审批结果： | `el-radio-group`，选项来自 `resultData` —— `1` 同意 / `2` 拒绝 | 必填 → `审批结果为空，请选择审批结果` |
| `fromData.approveOpinion` | 审批意见： | textarea，最多 100 字 + 计数器；**仅在 `approveType === 2`（拒绝）时渲染** | 必填 → `审批意见为空，请输入审批意见` |
| `fromData.remark` | 备注： | textarea，最多 100 字 + 计数器 | — |

否则（只读）：`审批结果：` = `无`（`status === 2`）、`同意退款`（`status` 为 3/5/6）、`拒绝退款`
（`refundStatus === 4`）；`审批意见：` `approveOpinion` 否则 `无`（当 `approveResult !== 1` 时显示）；`备注：` `remark` 否则 `无`。

提交 → `refundApproval({ ...fromData, id: route.params.id })`（PUT `/ts/refund-apply/approval`）→
toast `恭喜你，操作成功！` → `getNextOrder()` → `getNextNoApproval()`：
若 `res.data.id` 存在 → `emit('getOrderId', id)`（父组件重新导航到该退款详情），否则 `emit('setDispose')`
（打开 `Dispose.vue`）。导航：`str === 'getback'` → `/order/refund`，否则 → `/order/refundDetails/{refundId}`。
**BUG：`refundId` 从未被赋值（始终为 `null`），且导航未等待审批链完成，
因此 保存并继续 可能落到 `/order/refundDetails/null`。**

**`components/Dispose.vue`** —— 弹窗：图标 `Check-Circle-Fill@2x.svg?component`，文案
`恭喜您，已经完成了所有待审批退款订单的审批！` / `请返回退款审批页面吧！`，单个按钮 `我知道了` → `/order/refund`。

`getCourseOrderData` 已定义，但其唯一的调用点已被注释掉。

### 2.8 marketing — 营销中心 / 优惠券管理

#### 2.8.1 `/marketing/index` → `marketing/index.vue`

工具栏：`AddButton` 文案 `新增优惠券` → `/marketing/add/null`。
调用 `getMarketPage(searchData)`，随后**渲染前在客户端为每一行附加 `rule = formatRule(row)`**。
响应 `res.data.list` / `res.data.total`。

**搜索（`components/Search.vue`）：** 优惠券类型（`searchData.type`，`couponsTypeData`）、优惠券状态
（`searchData.status`，`couponsStatusData`）、优惠券名称（`searchData.name`）。按钮 搜索 / 重置。

**表格（`components/TableList.vue`）：**

| prop | 中文表头 | 说明 |
|---|---|---|
| — | 序号 | 宽度 100 |
| `name` | 优惠券名称 | 最小宽度 200，两行省略 |
| `rule` | 优惠券规则 | 最小宽度 320 —— **由 `formatRule` 在本地计算，不是后端字段** |
| — | 使用范围 | 最小宽度 150；`specific ? 指定课程分类 : 全部课程分类` |
| `obtainWay` | 推广方式 | 最小宽度 150；`1` 手动领取，否则 指定发放 |
| `totalNum` | 使用/领取/发放 | 最小宽度 180；渲染 `usedNum / issueNum / totalNum` |
| `createTime` | 创建时间 | 最小宽度 220，`formatter=formatTime` |
| — | 领用期限 | 最小宽度 220；两行 `issueBeginTime` / `issueEndTime`，否则 `--` |
| — | 使用期限 | 最小宽度 220；`termDays` → `领券起{termDays}天有效`；否则 `termBeginTime` / `termEndTime`；否则 `--` |
| — | 状态 | 最小宽度 120；`1` 待发放，`2` 未开始，`3` 进行中，`4` 已结束，`5` 已暂停 |
| — | 操作 | `fixed="right"`，最小宽度 255 |

**行操作**（各自做守卫，状态不匹配时提前返回）：

| 中文 | 条件 | 效果 |
|---|---|---|
| 查看 | `status !== 1` | `/marketing/details/{id}` |
| 编辑 | `status === 1` | `/marketing/add/{id}` |
| 发放 | `status === 1 \|\| 5` | 打开 `Grant` 弹窗，并把该行作为 `grantData` |
| 暂停 | `v-else`，仅当 `status === 2 \|\| 3` 时启用 | `configStopGrant(id)`（PUT `/prs/coupons/{id}/pause`）→ `恭喜你，操作成功！`；出错 → `操作失败！` |
| 查看兑换码 | 仅当 `obtainWay === 2` 时启用 | 打开 `RedeemLook` 弹窗并调用其暴露的 `getList(couponId)` |
| 删除 | 仅当 `status === 1` 时启用 | 确认 `此操作将永久删除该优惠券，是否继续？` → `deleteMarket(id)` → `删除成功!` |

分页与其他模块相同（`total > 10`，每页条数 `[10,20,30,40]`）。
`handleLookOpen` 中被注释掉的代码块展示了一个已废弃的 Excel 下载功能（`codeDownload` → Blob →
`优惠券兑换码.xls`）。

#### 2.8.2 `/marketing/add/:id` → `marketing/add.vue` + `components/BaseInfo.vue`

宿主页面渲染 `BaseInfo` 以及按钮 取消（→ `/marketing/index`）、`保存并返回`（`'getback'`）、
`保存并继续`。当路径为 `/marketing/add/null` 时，`watchEffect` 会自增 `keyTime`，从而在 保存并继续
之后强制完整重渲染，丢弃过期的表单数据。
注意：`add.vue` 从 `@/api/curriculum` 导入了 `getDetails` —— 未使用的遗留代码。

**表单（`BaseInfo.vue`，label-width 130）：**

| 字段（prop） | 中文 label | 控件 | 说明 / 校验 |
|---|---|---|---|
| `name` | 优惠券名称： | `el-input`，`{n}/20` 计数器，禁止空格（`channelInputKeyCode`） | 必填 `优惠券名称为空，请输入优惠券名称`；`min: 2` → `请输入4-20个字符` |
| `rangeType` | 使用范围： | `el-radio-group`，选项来自 `couponsScopeData`（`0` 不限定 / `1` 指定课程分类） | 必填 `适用范围为空，请设置使用范围` |
| `cateIds` | （空 label） | `el-cascader` **multiple**，`collapse-tags`，`filterable`；仅当 `rangeType === 1` 时显示 | 必填 `请选择课程分类`。选项来自 `catchDataesStore.getCategoryTree`（localStorage `categoryTree`），**不是**来自 API |
| `type` | 优惠券类型： | `el-radio-group`，选项来自 `couponsTypeData`（`1` 每满减 / `4` 满减 / `2` 折扣 / `3` 无门槛） | 必填 `优惠券类型为空，请设置优惠券类型`；切换类型会清空所有金额字段 |
| `amountCondition` | （type 1 前缀为 `每满`，否则为 `满`） | 数字输入框 + `元`；当 `type !== 3` 时显示 | `validatorAmountCondition` → `满减金额为空，请输入满减金额` + `amountConditionValid` |
| `discountAmount` | （前缀 `减`） | 数字输入框 + `元`；当 `type` ∈ {1,3,4} 时显示 | `validatorAmountCon` → `无门槛金额为空，请输入无门槛金额`（type 3）/ `discountAmountValid` 对照阈值 |
| `discountRate` | （前缀 `打`） | 数字输入框 + `折`；当 `type === 2` 时显示 | `validatorDiscountRate` |
| `maxDiscountAmount` | （前缀 `最高减`） | 数字输入框 + `元`；当 `type` ∉ {3,4} 时显示 | `validatorMaxAmount`；type 2 使用 `discountRateValid(amountCondition - amountCondition * discountRate/10)` |
| `obtainWay` | 推广方式： | `el-radio-group`，选项来自 `couponsWayData`（`1` 手动领取 / `2` 指定发放） | 必填 `推广方式为空，请设置推广方式` |
| `totalNum` | 发放数量： | 输入框 + `张`，仅数字（`inputNum`） | `validatorTotalNum`：`发放数量为空，请设置发放数量`、`发放数量需大于限领数量`、`请输入1～5000的整数` |
| `perNum` | 每人限领： | 输入框 + `张`，仅数字 | `validatorPerNum`：`每人限领数量为空，请设置每人限领数量`、`请输入大于0，小于11的正整`、`限量数量不能大于发放数量` |

- 金额/折扣输入框通过 `watch(fromData)` 取整：`discountAmount < 10000` → `parseInt(v*100)/100`，
  `maxDiscountAmount` 同理，`discountRate` → `parseInt(v*10)/10`。
- `领用期限` / `使用期限` 日期选择器**在表单中被注释掉**，并注明
  `此功能放在了发放弹出层里` —— 它们改放在 Grant 弹窗中。
- `getTypeAll` 已导入但未使用；`typeData` 如上所述从 localStorage 填充。

**编辑态映射**（`getDetails(id)` —— PUT/POST 目标为 `/prs/coupons/{id}`）：
解构出 `{discountType, discountValue, maxDiscountAmount, termDays, thresholdAmount, userLimit, ...data}`，
设置 `perNum = userLimit`、`rangeType = scopes ? 1 : 0`，并通过遍历 `categoryMap`
（`c3 = map[s.id]`，`c2 = map[c3.parentId]`，`c1 = map[c2.parentId]`）把 `cateIds` 重建为 `[c1.id, c2.id, c3.id]` 三元组，
`type = discountType`，`amountCondition = thresholdAmount/100`，`maxDiscountAmount = maxDiscountAmount/100`，随后
`discountRate = discountValue/10`（type 2）或 `discountAmount = discountValue/100`。

**提交载荷**（无 `id` 时 `saveMarket`，否则 `updateCoupon`）：

```
{ id, name,
  specific: Number(rangeType) > 0,
  scopes: [third-level category ids picked from cateIds[i][2]],
  discountType: type,
  thresholdAmount: Number(amountCondition) * 100,
  discountValue: Number(discountAmount) * 100 || Number(discountRate) * 10,
  maxDiscountAmount: Number(maxDiscountAmount) * 100,
  obtainWay, totalNum: Number(totalNum), userLimit: Number(perNum) }
```
成功 → `恭喜你，操作成功！`；`'getback'` → `/marketing/index`，否则 → `/marketing/add/null`。
失败提示读取 `res.data.msg`。

#### 2.8.3 `/marketing/details/:id` → `marketing/details.vue`

只读。加载 `getDetails(id)`，随后 `res.data.rule = formatRule(res.data)`。
区块 `优惠券基本信息`：优惠券名称 `name`；使用范围 —— 当 `!scopes` 时为 `不限定范围`，否则每个 `scopes[].name` 显示为一个 chip；
优惠券类型 `rule`；领用期限 `issueBeginTime -- issueEndTime`；使用期限 `termBeginTime -- termEndTime`，否则
`{termDays}天`。区块 `优惠券推广方式`：推广方式 `obtainWay`（`1` 手动领取 / `2` 指定发放）；
发放数量 `{totalNum}张`；每人限领 `{userLimit}张`。按钮 返回 → `/marketing`。

#### 2.8.4 `components/Grant.vue` —— 弹窗 `设置领用/使用期限`（发放）

| 字段（prop） | 中文 label | 控件 | 校验 |
|---|---|---|---|
| `grantWay` | 发放方式： | radio，选项来自 `grantTypeData`（`1` 立刻发放 / `2` 定时发放） | 必填 `发放方式为空，请选择发放方式` |
| `endTime` | 领用期限： | `el-date-picker type="datetime"`，placeholder 请设置结束时间；当 `grantWay === 1` 时显示 | `validatorImmediatelyEndTime`：`领用期限为空，请设置领用期限`、`领用期限需晚于当前时间`、`领用结束时间需等于/早于使用结束时间` |
| `dateReceivePicker` | 领用期限： | `datetimerange`，placeholders 请设置开始日期 / 请设置结束日期；当 `grantWay === 2` 时显示 | 数组规则：`领用期限为空，请设置领用期限`、`请选择开始日期`、`validatorEndTime`（`领用期限需晚于当前时间`、`领用开始时间需等于/早于使用开始时间`、`领用结束时间需等于/早于使用结束时间`、`领用结束时间需晚于领用开始时间`） |
| `deadlineType` | 使用期限方式： | radio，选项来自 `grantDeadlineData`（`1` 固定天数 / `2` 固定时间段`），`:disabled="fromData.granted"` | 必填 `使用期限为空，请设置使用期限` |
| `termValidity` | 使用期限： | 数字输入框 + `天`；当 `deadlineType === 1` 时显示 | `validatorTermValidity`：`使用期限为空，请设置使用期限`、`请输入1-99的整数` |
| `dateUsePicker` | 使用期限： | `datetimerange`；当 `deadlineType === 2` 时显示；在领用期限设置之前禁用 | 数组规则 + `validatorTermEndTime` |

`watch("formData")` 按 `grantWay` / `deadlineType` 切换生效的规则集（`validateField` / `clearValidate`）。
当 `grantWay === 2` 且 `deadlineType === 1` 时引用了未定义的 `forms` 变量 → **该组合下会抛出
ReferenceError**。

**提交载荷** → `configGrant`（PUT `/prs/coupons/{id}/issue`）：
`{ id: grantData.id, issueEndTime }`（立刻发放）或 `{ id, issueBeginTime: dateReceivePicker[0], issueEndTime: dateReceivePicker[1] }`
（定时发放），另加 `termDays: Number(termValidity)`（固定天数）或 `termBeginTime` / `termEndTime`（固定时间段）。
成功 → `恭喜你，操作成功！`；`emit('getList')` 在**校验分支之外**触发（始终触发）。
底部按钮 取消 / 保存。

#### 2.8.5 `components/RedeemLook.vue` —— 弹窗 `查看优惠券兑换码`

Tabs 基于 `redeemTypeData`（`1` 未兑换 / `2` 已兑换），`:name="index"`（从 0 开始）；
`handleClick` 把索引 `'0'` 映射为 `status: 1`，否则为 `status: 2`。
兑换码列表为每个 `item.code` 渲染一个 `<li>`。`getCodePage({ pageSize: 20, pageNo: 1, status, couponId })`
→ `res.data.list` / `res.data.total`；分页 `page-sizes="[20, 40, 60, 80]"`。
空状态 → `EmptyPage`。底部 `我知道了`。暴露 `getList`。

### 2.9 title — 题目管理

#### 2.9.1 `/title/index` → `title/index.vue`

工具栏：`AddButton` 文案 `新增题目` → `/title/add/null`，另有一行筛选：
`全选` 复选框（`checkAll` / `isIndeterminate`）、基于 `titleTypeData` 标签的复选框组
（`单选题` / `多选题` / `不定向选择` / `判断题`）以及 `仅看我录入的`（`ownChecked`）。

**列表请求** `getSubjectPage`：`getList()` 从 `searchData` 中解构出 `subjectTypes`，并以 **`types`**
重新发送：

```
{ pageSize: 10, pageNo: 1, sortBy: 'update_time', isAsc: false,
  difficulty, keyword, cateIds, types, own }
```
- `types` 是把**中文标签**映射回数字 1–4，再用 `,` 连接生成的
  （`searchData.subjectTypes = types.join(",")`）。
- `cateIds`（`searchData.cateIds`）来自 `Search` 的 `getTypeData`：三级 id，当所选路径没有 `[2]` 时
  回退到一级 id，用 `,` 连接。
- `own` 即 `仅看我录入的` 布尔值。
响应 `res.data.list` / `res.data.total`。

**搜索（`components/Search.vue`）：** 题目分类（`el-cascader` multiple，`getTypeAll({admin:true})`）、
难易程度（`searchData.difficulty`，`difficultyData`）、题目名称（`searchData.keyword`）。按钮 搜索 / 重置。
`handleSearch` 会把 `difficulty` 强转为 Number。组件暴露 `typeData`，以便父组件清空它。

**表格（`components/TableList.vue`）：**

| prop | 中文表头 | 说明 |
|---|---|---|
| — | 序号 | 宽度 100 |
| `name` | 题目名称 | 最小宽度 300；以 **`v-html`** 渲染，两行省略，可点击 → 打开 `titledRawer`；当它是当前打开抽屉的 id 时获得 class `fouse` |
| `categories` | 所属分类 | 宽度 290；数组，每项一行（15 字符省略） |
| — | 类型 | 最小宽度 150；`1` 单选题，`2` 多选题，`3` **不定向选择题**，`4` 判断题 |
| — | 难易程度 | 最小宽度 150；`difficultArr[i-1]` = 简单 / 中等 / 困难 |
| `score` | 分值 | 最小宽度 120 |
| `useTimes` | 引用次数 | 可排序，最小宽度 150 |
| `answerTimes` | 作答次数 | 可排序，最小宽度 150 |
| `updater` | 更新人 | 最小宽度 150 |
| `updateTime` | 更新时间 | 可排序，最小宽度 220，`formatter=formatTime` |
| — | 操作 | `fixed="right"`；查看 / 编辑 / 删除 |

操作：查看 → `/title/detail/{id}`；编辑 → `/title/add/{id}`；删除 → 当 `useTimes > 0` 时以
`当前题目已被引用，无法删除!` 阻止，否则确认 `此操作将永久删除该题目，是否继续？` →
`deleteTitle(id)` → `删除成功!`。`handleChck`（→ `/title/details/{id}`）是**死代码**。
点击题目标题会打开 `components/titledRawer.vue`。

**`components/titledRawer.vue`** —— `el-drawer`，title 为 `题目信息`：题干 `name`（`v-html`）；选项列表带
`statusWord(index+1)`（A–J）；`正确答案：` —— 当 `type === 4` 时，若 `answers[0] === 1` 渲染 `正确`，否则渲染 `错误`，
其他类型渲染字母；`答案解析：`（`analysis === '' ? '暂无' : analysis`）；抽屉底部列出
`cates[].firstCateName/secondCateName/thirdCateName`。

#### 2.9.2 `/title/add/:id` → `title/add.vue`（1070 行） + `/title/details/:id` → `title/details.vue`（占位 STUB）

**`title/details.vue` 是一个 8 行的占位文件**（空的 `<template>`、空的 `<script setup>`）→ 路由 `titleDetails`
（题目编辑）为废弃路由。实际使用的编辑器是 `add.vue`；只读视图是 `detail.vue`。

**`title/add.vue` 表单：**

| 字段（prop） | 中文 label | 控件 | 校验 |
|---|---|---|---|
| `cateIds` | 所属题目分类： | `el-cascader`（clearable，`getTypeAll({admin:true})`） | 必填 `所属题目分类为空，请选择所属题目分类` |
| `courseIds` | 所属课程： | `el-select` `filterable`，选项 `getCoursesAll(thirdIds)` | — |
| `type` | 题目类型： | radio，选项来自 `titleTypeData`，带 **`:label="index + 1"`** → 1 单选题 / 2 多选题 / 3 不定向选择 / 4 判断题 | 必填 `题目类型为空，请设置题目类型`；切换时清空 `answer` 及所有选项勾选 |
| `difficulty` | 难易程度： | radio，选项来自 `difficultyData`，`:label="index + 1"` → 1 简单 / 2 中等 / 3 困难 | 必填 `难易程度为空，请设置难易程度` |
| `score` | 分值： | `el-input-number` `:min="0" :max="50"` | `isPositiveInteger`（blur + change） |
| `name` | 题目名称： | `el-input type="textarea"`，placeholder `请输入，最多可添加200个字`，`{n}/200` | `validateName`：`题目名称为空…` / `题目名称需输入5-200个字` / 通过 `checkName` 做唯一性校验 → `该题目已存在` |
| `radioanswer` | 正确答案： | radio，选项来自 `titleAnswerData`，`:label="index + 1"` → 1 正确 / 0 错误；**仅针对 `type === 4`** | 必填 `正确答案为空，请设置正确答案` |
| `optionA`…`optionD` | 选项A … 选项D | 每行一个 `el-input type="textarea"`（行由本地 `list` 生成，含 4 个对象 `{value, name:'A'…'D', checked, content, numVal, prop:'optionA'…}`），每个 `{n}/200`；仅当 `type` ∈ {1,2,3} 时渲染 | `validateOption`：`选项内容为空，请输入选项内容`、`选项内容需输入1-200个字`，重复 → `选项重复，请重新输入` |
| 每选项 正确 | 正确 | `type` 为 2/3 时用 `el-checkbox`（`@change="handleCheck"`），`type` 为 1 时用绑定到共享 `radio` 的 `el-radio` | — |
| `analysis` | 答案解析： | textarea，placeholder `请输入，最多可添加300个字`，`{n}/300` | `validateAnalysis`：`答案解析为空，请输入答案解析`、`答案解析需输入5-300个字` |

- 题目名称 / 选项 / 答案解析 的 `Tinymce` 富文本编辑器已被**注释掉**，并注明
  `由于此组件不满足设计需求，因此先暂时停用此组件，放在二期` —— 改用普通 textarea。
- **提交载荷**（无 `id` 时 `addSubject`，否则 `editSubject`）：
  `{ analysis, answer: (type === 1 ? options : answer).join(","), cateIds, courseIds, difficulty, name, score, type, options, id }`
  其中 `options = [optionA, optionB, optionC, optionD]`，且当 `type === 4` 时 `options` 被置为 `null`、
  `answer = [radioanswer]`。空的 `analysis` 会被规范化为 `null`。
  提交前的客户端守卫：`题目为空，请设置题目`、`选项内容为空，请输入选项内容`、
  `正确答案为空，请设置正确答案`、`请至少设置两个答案`（type 2 且答案少于 2 个）。
- 按钮：取消 → `/title/index`；`保存并返回`（`'getback'`）；`保存并继续`（重置表单，清空选项/答案，
  设置 `isClear`，随后 push `/title/add/null`）。一个以路径 `/title/details/null` 为键的 `watchEffect`
  （**注意路径不匹配**）会自增 `keyTime` 以强制重新挂载。
- 编辑态加载：`res.data.answer.split(",").map(Number)`；`type !== 4` 时 `optionA..D = options[0..3]`；
  type 1 时 `radio = answer[0]`；type 4 时 `radioanswer = answer[0]`；type 2/3 时重建复选框状态；
  `cateIds = [cateId1, cateId2, cateId3]`；随后 `getCourse([cateId3])` 并恢复 `courseIds`。
- `getName` / `getNswers` / `getAnalysis` / `getFlag` / `getCheckName` 只服务于已停用的 Tinymce
  组件（基本是死代码）。`checkBoxData` / `options` 虽然是 `reactive`/`const`，却用 `=` 重新赋值
  （遗留的反模式）。

#### 2.9.3 `/title/detail/:id` → `title/detail.vue`（题目详情，只读）

加载 `getDetails(id)`；`answers = res.data.answer.split(',').map(Number)`。
`题目信息`：当 `type < 4` 时先渲染 `name`（`v-html`）再渲染选项 A–D（`v-html`）；当 `type === 4` 时只渲染 `name`。
`题目统计` 表格（原生 HTML table）：

| 行 | 单元格（中文 label = 字段/查表） |
|---|---|
| 1 | 题目类型（1 单选题 / 2 多选题 / 3 不定项选择题 / 4 判断题）、难易程度（1 简单 / 2 中等 / 3 困难）、正确答案（由 `answers[]` 得出字母 A–D；type 4 → `answers[0] === 1` 时 `正确`，为 `2` 时 `错误`）、分值（`{score}分`） |
| 2 | 引用次数 `useTimes \|\| 0`、作答次数 `answerTimes \|\| 0`、正确率（`correctTimes === 0 ? '0%' : round(correctTimes*100/answerTimes)`）、更新人 `updater` |
| 3 | 所属分类 `categories` 以 `/` 连接、更新时间 `updateTime` |
| 4 | 题目解析 `analysis`（或 `暂无解析`） |

多选题答案的渲染方式是针对 i 取 0..3 逐一判断 `answers[i] === n` —— 笨拙但可用的映射。
按钮 返回 → `/title`。

### 2.10 userlist — 用户管理

三个子模块共用 page/`Search`/`TableList`（+dialog）结构、`pageSize: 10` / `pageNo: 1`
分页、`:page-sizes="[10,20,30,40]"`，以及在 `total >= 10` 时渲染的分页器（**注意：这里是 `>= 10`，而其他
模块用的是 `> 10`**）。三者都支持通过 `@keydown="handleEsc"`（`keyCode === 27`）关闭，绑定在表格
wrapper 上。状态切换在各处完全一致：禁用 会打开 `Status` 确认弹窗
（`此操作将禁用 {name}，是否继续？`，按钮 再想想 / 确认禁用），随后调用 `usersStatus({ id, status: status == 0 ? 1 : 0 })`
→ toast `禁用成功!` / `启用成功!`；启用 则立即生效，不弹窗。

#### 2.10.1 `/user/index` → `userlist/student/`（学员管理）

**搜索：** 学员状态（`searchData.status`，`statusData` 1 正常 / 0 禁用）、学员昵称（`searchData.name`）、
学员手机号（`searchData.phone`）。按钮 搜索 / 重置。
列表：`getStudents(searchData)`（GET `/us/students/page`）→ `res.data.list` / `res.data.total`。

| 属性 | 中文表头 | 备注 |
|---|---|---|
| — | 序号 | 宽度 100 |
| — | 学员昵称 | 最小宽度 240；头像 `icon`（点击 → `ImageMagnify`）+ `name` |
| `cellPhone` | 学员手机号 | 最小宽度 160 |
| — | 性别 | `gender == 0 ? '男' : '女'` |
| `courseAmount` | 购课/报名数量 | 可排序，最小宽度 180 |
| `createTime` | 注册时间 | 最小宽度 220，`formatter=formatTime` |
| — | 状态 | `0` → 禁用（`forbidIcon`），否则 正常（`normalIcon`） |
| — | 操作 | `fixed="right"`，宽度 190 |

操作：编辑（`status === 0` 时置灰）→ `emit('handleEdit', row.id)` → 父组件 `getDetailData` →
`queryUserById(id)` → `fromData` + `add.value.photoImg = res.data.photo`，弹窗标题 `编辑学员信息`；
禁用/启用；重置密码（`status === 0` 时置灰）→ `resetpassword` 弹窗
（`请确认，是否重置 {studentsName} 的密码？` / `重置后，初始密码为 123456 ，请通知学员尽快修改密码`）→
`pwdReset(id)`（PUT `/us/users/{id}/password/default`）→ `密码重置成功!`。

编辑弹窗（`components/edit.vue`，标题 编辑学员信息）：

| 字段 | 中文标签 | 校验 |
|---|---|---|
| `name` | 学员昵称： | `validatestudents`（`学员名称为空，请输入学员名称`）+ `min: 2` → `请至少输入2个字符`；计数器 `{n}/20` 使用 `validateLength`（所有字符均计 1） |
| `cellPhone` | 学员手机号： | `validatestudentsPhone`（`学员手机号为空，请输入学员手机号` / `学员手机号格式错误，请重新输入`） |
| `gender` | 性别： | 必填 `请选择性别`；基于 `sexData` 的单选组使用 **`:label="index"`** → 提交 `0`（男）/ `1`（女），这与 **`sexData` 自身的值 1/2 相冲突** |

提交 → `editUser({ ...fromData, type: 2 })` → toast `编辑成功!`。

**BUG：** `student/index.vue` 渲染了 `<CreateSuccee>` 和 `dialogSucceeVisible`，却从未 import `CreateSuccee`
→ 未解析组件警告（教师模块有等价的 `addSuccee.vue`）。

#### 2.10.2 `/user/teacher` → `userlist/teacher/`（教师管理）

**搜索：** 教师状态（`statusData`）、教师名称（`name`）、教师手机号（`phone`）。
工具栏 `AddButton` 文案 `新增教师` → 弹窗标题 `新增教师账号`；编辑时把标题设为 `编辑教师信息` 并加载
`queryUserById(id)`。
列表：`getTeacherser(searchData)`（GET `/us/teachers/page`）→ `res.data.list` / `res.data.total`。

| 属性 | 中文表头 | 备注 |
|---|---|---|
| — | 序号 | 宽度 100 |
| — | 教师名称 | 最小宽度 240；头像 `photo`（点击 → `ImageMagnify`）+ `name` |
| `cellPhone` | 教师手机号 | 最小宽度 160 |
| — | 岗位 | 最小宽度 215，两行省略，渲染 `job` |
| — | 教师介绍 | 最小宽度 350；`intro.length > 50` 时用 `el-popover`，否则直接渲染 `intro` |
| `courseAmount` | 负责课程数量 | 最小宽度 150 |
| `examQuestionAmount` | 出题数量 | 最小宽度 150 |
| `createTime` | 注册时间 | 最小宽度 220，`formatter=formatTime` |
| — | 状态 | `0` 禁用 / 否则 正常 |
| — | 操作 | `fixed="right"`，宽度 190 |

操作：编辑 / 禁用·启用 / 重置密码（`ResetPwd` 组件，传入 `teachName`、`pwdReset`）——与学员相同的接口。

新增/编辑弹窗（`components/add.vue`）：

| 字段 | 中文标签 | 控件 | 校验 |
|---|---|---|---|
| `name` | 教师名称： | input + `{n}/20` | `validateContacts`（`教师名称为空，请输入教师名称` / `教师名称格式错误，请输入中、英文`）+ `min: 2` |
| `photo` | 教师形象照： | `UploadImage`（`isCourse=false`），事件 `getFlag`/`getCoverUrl`/`setUplad` | `validateUpload` → `形象照为空，请上传形象照` |
| `cellPhone` | 教师手机号： | input，`@blur` → `checkPhone({ cellPhone, type: 1 })` | `validatePhone`（`教师手机号为空…` / `教师手机号格式错误，请重新输入`）+ 延迟 300 ms 的重复校验 → `教师手机号已存在，请重新输入` |
| `job` | 岗位： | input + `{n}/20` | `validateContent`（`岗位为空，请输入岗位名称` / `岗位名称格式错误，请输入中英文、数字`）+ `min: 2` |
| `intro` | 教师介绍： | textarea + `{n}/200` | 必填 `教师介绍为空，请输入教师介绍`；`min: 10` → `请至少输入10个字` |

**提交载荷：** `{ ...fromData, photo, type: 3, roleId: 3 }`。
**BUG：保存分支调用 `addTeacher(params)` / `editTeacher(params)`，而这两个函数在整个代码库中都未被 import 或定义
（该文件从 `@/api/user` import 了 `editUser, saveUser` 却从未使用）→
每次新增/编辑教师都会触发 `ReferenceError`。** 预期的调用大概是 `saveUser` / `editUser`。
成功提示：`新增成功!` / `教师账号信息修改成功!`。

`components/addSuccee.vue`（弹窗）：成功图标（`Check-Circle-Fill@2x.svg?component`），
`恭喜您，{name} 的账号创建成功！`，`教师手机号：{cellPhone}`，
`注：请通知教师登录账号后，尽快修改密码，并完善个人信息`，按钮 `我知道了`。

#### 2.10.3 `/user/users` → `userlist/user/`（后台用户管理）

**搜索：** 后台用户状态（`statusData`）、后台用户名称（`name`）、后台用户手机号（`phone`）。
工具栏 `AddButton` 文案 `新增后台用户`；弹窗标题 `新增后台用户账号信息` / `编辑后台用户账号信息`。
列表：`getStaffs(searchData)`（GET `/us/staffs/page`）→ `res.data.list` / `res.data.total`。

| 属性 | 中文表头 | 备注 |
|---|---|---|
| — | 序号 | 宽度 100 |
| — | 后台用户名称 | 最小宽度 240；头像 `icon`（点击 → `ImageMagnify`）+ `name` |
| `cellPhone` | 后台用户手机号 | 最小宽度 160 |
| `roleName` | 角色 | 最小宽度 150 |
| `createTime` | 注册时间 | 最小宽度 220，`formatter=formatTime` |
| — | 状态 | `0` 禁用 / 否则 正常 |
| — | 操作 | `fixed="right"`，最小宽度 190 |

操作：编辑 / 禁用·启用 / 重置密码。模板中存在 删除 操作，但已被 **注释掉**。

新增/编辑弹窗（`components/add.vue`）：

| 字段 | 中文标签 | 控件 | 校验 |
|---|---|---|---|
| `name` | 后台用户名称： | input，`maxlength="20"`，`{n}/20` 计数器（`validateLength`） | `validateuser`（`后台用户名称为空，请输入后台用户名称`——注意格式校验已被注释掉）+ `min: 2` |
| `cellPhone` | 后台用户手机号： | input，`@blur` → `checkPhone({ cellPhone, type: 2 })` | `validateuserPhone`（`后台用户手机号为空…` / `后台用户手机号格式错误，请重新输入`）+ 延迟 300 ms 的重复校验 → `后台用户手机号已存在，请重新输入` |
| `roleId` | 选择角色： | `el-select` 宽度 371，可清空；选项来自 `getRoleList()` → GET `/as/roles`，单项结构 `{ id, name }` | 必填 → `选择角色为空，请选择角色` |

- 提交载荷 `{ ...fromData, type: 1 }`；当 `fromData.id === undefined` 时走新增 → `saveUser` →
  `新增成功!` + `emit('handleSuccee')` + `emit('getParams', params)`；编辑 → `editUser` → `编辑成功!`。
- **BUG：模板在角色下拉上绑定了 `@change="roleChange"`，但 `roleChange` 从未定义。**

`components/addSuccess.vue`（弹窗）：`恭喜您，{name} 的账号创建成功！`，`后台用户手机号：{cellPhone}`，
`注：请通知后台用户登录账号后，尽快修改密码，并完善个人信息`，`我知道了`。
`components/resetpassword.vue`：`请确认，是否重置 {userName} 的密码？` / `重置后，初始密码为 123456 ，请通知用户尽快修改密码`。

### 2.11 main — 工作台（dashboard）

#### `/main/index` → `main/index.vue`

两栏布局。**左栏：**

**今日数据**（刷新图标 `btn-shx.png` + `更新时间：{nowtime}`，其中 `nowtime` 是 *上一个* 整点，
例如 `2026.10.12 13:00:00`；「刷新」只是重新计算该字符串）。数据来自 `getToday()` → GET `/ds/data/today`，
`res.data`：

| 中文标签 | 字段 | 单位 | 图标 |
|---|---|---|---|
| 今日访问量 | `visits` | 万 | `Visits.png` |
| 今日订单金额 | `orderAmount` | 万 | `todayordermoney.png` |
| 今日订单笔数 | `orderNum` | 笔 | `todayorders.png` |
| 今日新增学员 | `stuNewNum` | 人 | `todaynewstudent.png` |

**数据看板（近15天）** —— 4 个选项卡，每个都渲染一个自行取数的 ECharts 组件。所有图表都会调用
`getGrantInfo({ types })` → GET `/ds/data/board`，并读取 `res.data.series[]`、`res.data.xaxis[]`、
`res.data.yaxis[]`（每个 `yaxis` 项带有 `type`、`min`、`max`、`average`、`interval`；每个 `series` 带有
`name` 和 `data`）。四者都使用双 y 轴、一条位于 `yaxis.average` 的 `markLine`，以及自定义 HTML tooltip，
该 tooltip 输出数值再加上取自 `series.max` / `series.min` 的 峰值（max）/ 谷值（min）。

| 选项卡（`name`） | 中文选项卡 | 组件 | `types` | `legendData`（中文系列） | 系列类型 / 轴索引 |
|---|---|---|---|---|---|
| 1 | 核心指标 | `coreChart.vue` | `'2,3,4,1'` | 访问量, 订单金额, 订单笔数, 新增学员 | 订单金额 `bar`（yAxis 0）、订单笔数 `line`（1）、新增学员 `line`（1）、访问量 `bar`（1）；默认选中 = 订单金额 + 订单笔数 |
| 2 | 交易统计 | `flowStatistics.vue` | `'2,3,5'` | 订单金额, 订单笔数, 客单价 | 订单金额 `bar`、客单价 `bar`、订单笔数 `line`；y 轴名称 金额（元）/ 笔数（笔）；tooltip 单位 元/笔/元 |
| 3 | 用户统计 | `userStatistics.vue` | `'6,4,7'` | 学员总数, 新增学员, 日活跃用户数 | 日活跃用户数 `bar`、学员总数 `bar`、新增学员 `line`；tooltip 单位 人/人/个 |
| 4 | 流量统计 | `tranSaction.vue` | `'8,9'` | 访客数, 购买量 | 访客数 `bar`（yAxis 0）、购买量 `line`（1）；y 轴名称 访客数（人）/ 购买量（笔） |

`coreChart` / `flowStatistics` / `userStatistics` 实现了「最多选中 2 个系列」的图例规则，并有一个特例使
访问量 与 订单金额 互斥；`tranSaction` 没有这套逻辑。
四者都包含 `import { get } from "lodash"` —— **`lodash` 并未在 `package.json` 中声明**（依赖传递性 hoist；
重建时应替换为 `lodash-es` 或普通取值方式）。

**top10榜单** —— `TableSwitch.vue` 选项卡 `上周热门课程TOP10`（id 1）/ `上周热销课程TOP10`（id 2）→ `popularCourses.vue`。
数据 `getTop10()` → GET `/ds/data/top10` → `res.data.hot` / `res.data.hotSales`。

| 属性 | 中文表头 | 备注 |
|---|---|---|
| — | 排名 | `type="index"` 列渲染 `row.rankImg` —— **10 张排名图片以 base64 data URI 的形式硬编码在组件内** |
| `category` | 课程分类 | 最小宽度 220，`show-overflow-tooltip` |
| `name` | 课程名称 | 最小宽度 250，`show-overflow-tooltip` |
| `newStuNum` | 新增学员（人） | 最小宽度 122，居中 |
| `orderAmount` | 课程金额（元） | 最小宽度 125；`(orderAmount/100).toFixed(2)` |

**旧版页面的右栏（全部硬编码，本次改造前没有任何 API）：**
- 待办事项 —— 两张外链卡片：`6` 退款待审批 → `/order/refund`；`6` 优惠券待发布 → `/marketing/index`。
- 常用功能 —— 四个磁贴：新增后台人员 → `/user/users`，新增课程教师 → `/user/teacher`，新增课程 → `/curriculum/index`，
  订单管理 → `/order/index`。
- 关键词TOP10 —— 十个绝对定位的 `<span>`，文本固定、样式内联：
  `出国留学`、`新媒体运营`、`企业管理`、`UI设计`、`JAVA 零基础`、`跨境电商`、`投资理财`、`c/c++`、`公务员考试`、`教师考试`。
- 消息动态 —— 一个硬编码的 5 项 `messageData` 数组（`{icon, name, title, desc, time}`，例如 白展堂 / 莫小贝 / 佟湘玉）。

**废弃代码：** `main/index.vue` 还定义了 `params1..params4`、`getChartsData`、`coreChartData`、
`flowStatisticsData`、`userStatisticsData`、`tranSactionData`、`watchArr` 和 `chartsHandle` —— 全部未被使用
（调用点被注释掉，TODO 为 `计划合并逻辑-由于时间关系 先搁置`）。`ClassCategory.vue`（悬停分类浮层）
从未被任何页面渲染。

### 2.12 my — 个人中心

#### `/my/index` → `my/index.vue`（隐藏路由）

从 `sessionStorage[adminUserInfo]` 取登录用户写入 `userInfo.data`，并按 **`type`** 分支：

| `userInfo.data.type` | 子组件 | 中文 |
|---|---|---|
| `1` | `components/teacher.vue` | 教师个人详情页 |
| `2` | `components/user.vue`（`Staffs`） | 用户个人详情页 |

`watch(userInfo)` 会触发 `getUserInfo()`（GET `/us/users/me`）→ `teacherData.data` / `staffsData.data`。
按钮：取消 → `/main`；保存并返回 → 调用子组件暴露的 `rulespassWord()`（由它做校验并重新 emit 变更事件）。
保存调用 `editCurrentUser(payload)`（PUT `/us/users`）：
- 教师分支仅在 `intro` / `job` / `photo` 发生变化，或 `oldPassword` 与 `password` 同时存在时才保存；
  成功 → `修改成功` / `恭喜你，操作成功！`，随后 `router.go(-1)`；否则 `请填写正确信息!`。
- 员工分支要求子组件的变更标志位，且 `oldPassword` 与 `password` 均存在；成功 → `密码修改成功`。

`components/teacher.vue` 字段：教师名称 `name`（展示）、头像（其 `UploadImage` 用法已被 **注释掉**）、
教师手机号 `cellPhone`（展示）、岗位 `job`（可编辑；`validateContent`，`min: 2, max: 20`）、
教师介绍 `intro`（textarea；`min: 10, max: 200`）、教师形象照 `photo`
（`@/components/UploadImage/index.vue`，`validateUpload` → `教师形象照为空，请上传教师形象照`）、
密码 `teacherData.cellPhone`（展示）、旧密码 `oldPassword` / 新密码 `password` / 确认新密码 `checkpassword`
（通过 `v-show="ispassword"` 显示；密码规则 `密码为空，请输入密码` 与 `min: 6, max: 16`
`密码格式错误，请重新输入`；`oldPassword` 在 blur 时通过 `CheckPassword(oldPassword)` →
GET `/us/users/checkPasswd/{id}` 校验）。暴露 `rulespassWord`；emit `editTeacher` 和 `handleSaveTeacher`。

`components/user.vue`（`Staffs`）字段：头像（已注释掉）、用户名称 `name`（展示）、
用户手机号 `cellPhone`（展示）、角色（展示）、密码（展示）、旧密码 `oldPassword`、新密码 `password`、
确认新密码 `checkpassword`（模式相同，通过 `v-show="isCourse"` 显示）。暴露 `rulespassWord`；
emit `editStaffs` 和 `handleSaveUser`。

**废弃文件：** `pages/my/components/UploadImage.vue`（191 行）没有被任何地方 import。

### 2.13 login — 登录

#### `/login` → `login/index.vue` + `components/LoginPass.vue`

`index.vue` 渲染一个全视口、循环、静音的背景 `<video src="@/assets/login.mp4">`、`logo.png`
品牌标识，以及 `<LoginPass v-if="act == 'pass'">`。`act` 硬编码为 `'pass'`，`changeLoginType()` 是废弃的 ——
**只有账号/密码登录；尽管 API 层存在 `phoneLogins`，也没有手机验证码或其他登录方式
（任何地方都未调用）。**

`LoginPass.vue` 表单（`label-width: 0px`）：

| 字段 | 中文占位符 | 控件 | 校验 |
|---|---|---|---|
| `cellPhone` | 请输入手机号 | `el-input` 带 `#prepend` 图标 `icon_user.png` | `verifyPone` → `手机号为空，请输入手机号！` / `手机号格式错误，请重新输入`（正则 `^(13[0-9]\|14[01456879]\|15[0-35-9]\|16[2567]\|17[0-8]\|18[0-9]\|19[0-35-9])\d{8}$`） |
| `password` | 请输入密码 | `el-input type="pass"` `:show-password="true"`，前置图标 `icon_pass.png` | `verfyPass` → `密码为空，请输入密码！` / `密码格式错误，请重新输入！`（长度 4–16） |

- **源码中已预填默认值：** `cellPhone: '13500010002'`、`password: 'admin'`；`fromData.type = 1`。
- 提交控件是一个普通的 `<div class="bt button primary" @click="submitForm(formRef)">登 录</div>`。
- 流程：`userLogins(fromData)`（POST `/as/accounts/admin/login`，JSON body，`withCredentials:true`）→
  `code === 200` 时：`store.setToken(res.data)`（→ `sessionStorage.adminToken`）→ `router.push('/main/index')` →
  toast `登录成功!` → `getUserInfo()` → `store.setUserInfo(data.data)`（→ `sessionStorage.adminUserInfo`）。
  失败时 toast 使用 `res.data.msg`。
- 没有验证码，也没有「记住我」。

### 2.14 layouts — 布局

#### `pages/layouts/index.vue`

`<LeftSide>` + 一个容纳 `<Header>` 和 `<router-view class="mainWrapper">` 的容器。**没有标签页栏、没有
面包屑组件、没有页脚、没有折叠开关，也没有 `keep-alive`** —— `tabs-router` store、`config/style.js`
（`showFooter`、`isUseTabsRouter`、…）、`components/Header`、`components/Footer` 全是 **废弃代码**。

**`components/LeftSide.vue`** —— 固定 226 px 的侧边栏：
- Logo `newlogo.png` → `/`。
- `el-menu` 带 `:default-active="activeIndex"`（初始 `'99'`）、`:default-openeds="defaultOpeneds"`、
  `:unique-opened="true"`。
- 硬编码的第一个 `el-menu-item index="99"`，文案 `工作台` → `/`。
- 之后为 `asyncRouterList` 的每个顶层项渲染一个 `el-sub-menu`，index = 数组位置字符串，标题取自
  `meta.title`，图标由 `meta.icon` 经 `v-html` 渲染（iconfont 码点）。子项是 `el-menu-item`，`:index` 为
  `` `${parentIndex}-${childIndex}` ``，显示 `meta.title` 并 push 子路径。
- 菜单构建（`getMenuList`）会过滤掉 `meta.hidden === true` —— 这是 **唯一** 的侧边栏权限机制。
- `watchEffect` 保持菜单与 URL 同步：`/main/index` 和 `/` → 激活 `'99'`；带
  `meta.fmeta` 的路由通过 `fmeta.path` 打开/选中其归属的父+子项；否则用 `RegExp` 把 `route.path` 与各个
  父路径匹配。
- `goPath()` 在每次导航时还会调用 `useStore.setTabNumber(0)`（供课程列表的标签页记忆使用）。
- `handleOpen`/`handleClose` 都写入 `localStorage.openeds`，`handleSelect` 写入 `localStorage.defaultIndex`，
  但对应的 store *getter*（`getDefaultOpeneds` / `getDefaultIndex`）从未被读取 —— 持久化实际上只写不读。
  计算属性 `sideMenu` 是废弃的。

**`components/Header.vue`** —— 固定顶栏。左侧：一条类似面包屑的路径痕迹（并非 `el-breadcrumb`）：
当 `route.meta.title != '首页'` 时，它渲染 `route.matched[0].meta.title`（→ `matched[0].path`），可选地渲染
`route.meta.fmeta.title`（→ `fmeta.path`），然后是 `route.matched[1].meta.title`（→ `matched[1].path`），以 `/` 分隔。
处于 首页 时则渲染单个 `工作台` → `/`。右侧：一张仅在 `/main/index` 显示的 企业微信 banner 图；当存在
token 且 `userInfo` 存在时，显示头像（`userInfo.icon`，`onerror` 兜底 `icon.jpeg`）+ `userInfo.name || 'admin'`
（链接到 `/my/index`）、一条竖向分隔线，以及一个退出登录图标（`out.png`）→
`router.push('/login')` —— **此处没有退出登录 API，也没有显式清除 token**（token 只在有 token 的情况下
导航到 `/login` 时由 `permission.js` 丢弃）。
import 了 `debug/src/browser` 的 `log` —— 未使用，且 **`debug` 并未在 `package.json` 中声明**。

### 2.15 result — 结果页

#### `/result/404` → `result/404/index.vue`

渲染通用的 `components/Result/index.vue`，传入 `title="404 Not Found"`、
`tip="抱歉，您访问的页面不存在"`、`type="404"`，以及一个插槽按钮 `返回首页` → `/`。
`components/Result/index.vue` 接收 props `{ bgUrl, title, tip, type }`，按 `type` 选取 SVG 组件
（`403` / `404` / `500` / `ie` / `wifi` / `maintenance`，全部以 Vite 的 `?component` 后缀 import；默认为 `403`），
然后渲染标题、提示语和一个默认插槽。只有 `404` 变体是可达的。

---

## 3. API 表

所有函数都封装在唯一的 axios 实例 `src/utils/request.js` 上（`baseURL` = 代理主机，
因此下面的路径都相对于主机，除 mock 主机自带 `/api` 外不会重复 `/api` 前缀）。
`params` → query string；`data` → JSON body。

### 3.1 `src/api/api.js`（共享选择器）

| 函数 | 方法 | URL | 请求 | 用途 |
|---|---|---|---|---|
| `getTypeAll(params)` | GET | `/cs/categorys/all` | query | 全部课程分类（选择器） |
| `getCoursesAll(params)` | GET | `/cs/courses/simpleInfo/list` | query | 精简课程列表（选择器） |

### 3.2 `src/api/class.js`

| 函数 | 方法 | URL | 请求 |
|---|---|---|---|
| `getClassCategorys(params)` | GET | `/cs/categorys/all` | query — **与 `api.js#getTypeAll` 重复** |

### 3.3 `src/api/curriculum.js`（28 个函数）

| 函数 | 方法 | URL | 请求 |
|---|---|---|---|
| `getCurriculumType(params)` | GET | `/cs/categorys/list` | query |
| `getDetails(id)` | GET | `/cs/categorys/${id}` | path |
| `addCurriculumType(params)` | POST | `/cs/categorys/add` | body |
| `editCurriculumType(params)` | PUT | `/cs/categorys/update` | body |
| `editCurriculumStatus(params)` | PUT | `/cs/categorys/disableOrEnable` | body |
| `deleteType(id)` | DELETE | `/cs/categorys/${id}` | path |
| `deleteCourses(id)` | DELETE | `/cs/courses/delete/${id}` | path |
| `getCoursesPage(params)` | GET | `/cs/courses/page` | query |
| `getCoursesDetail(id)` | GET | `/cs/courses/baseInfo/${id}?see=0` | path + 固定 `see=0`（编辑模式） |
| `getCourseDetail(id)` | GET | `/cs/courses/baseInfo/${id}?see=1` | path + `see=1`（查看模式） |
| `baseInfoSave(params)` | POST | `/cs/courses/baseInfo/save` | body |
| `getCoursesCatalogue(params)` | GET | `/cs/courses/catas/${params.id}?see=0` | path + query |
| `getCourseCatalogue(params)` | GET | `/cs/courses/catas/${params.id}?see=1` | path + query |
| `getcoursesListData(id)` | GET | `/cs/courses/catas/${id}?see=1&withPractice=0` | path + 固定 query |
| `getSubjects(params)` | GET | `/cs/courses/subjects/get/${params.id}?see=0` | path + query |
| `getSubjectsList(Id)` | GET | `/es/questions/listOfBiz?bizId=${id}` | **BUG：形参是 `Id`，模板里用的是未定义的 `id` → `bizId=undefined`** |
| `baseCatalogueSave(params)` | POST | `/cs/courses/catas/save/${params.id}/${params.step}` | body = `params.datas` |
| `addTopic()` | GET | `/cs/courses/generator` | none |
| `baseVideoSave(params)` | POST | `/cs/courses/media/save/${params.id}` | body = `params.datas` |
| `baseSubjectSave(params)` | POST | `/cs/courses/subjects/save/${params.id}` | body = `params.datas` |
| `getTeachers(params)` | GET | `/cs/courses/teachers/${params.id}?see=0` | path + query |
| `getcourseTeachers(id)` | GET | `/cs/courses/teachers/${id}?see=0` | path |
| `getcourseTeacher(id)` | GET | `/cs/courses/teachers/${id}?see=1` | path |
| `baseTeachersSave(params)` | POST | `/cs/courses/teachers/save` | body |
| `baseUpShelf(params)` | POST | `/cs/courses/upShelf` | body |
| `baseBeforeUpShelf(id)` | GET | `/cs/courses/checkBeforeUpShelf/${id}` | path — 上架前校验 |
| `baseDownShelf(params)` | POST | `/cs/courses/downShelf` | body |
| `setCoursesName(params)` | GET | `/cs/courses/checkName` | query — 课程名称唯一性 |

### 3.4 `src/api/media.js`（腾讯 VOD）

| 函数 | 方法 | URL | 请求 |
|---|---|---|---|
| `getMedia(params)` | GET | `/ms/medias` | query（page/size/name/…） |
| `deleteMedia(id)` | DELETE | `/ms/medias/${id}` | path |
| `deleteMediaAll(params)` | DELETE | `/ms/medias` | query — 批量删除 |
| `getMediaUpload(params)` | GET | `/ms/medias/signature/upload` | query — 上传签名 |
| `mediaUpload(params)` | POST | `/ms/medias` | body — 登记已上传的媒资 |
| `getMediasSignature(params)` | GET | `/ms/medias/signature/preview` | query — 预览签名 |

### 3.5 `src/api/order.js`

| 函数 | 方法 | URL | 请求 |
|---|---|---|---|
| `getOrderPage(params)` | GET | `/ts/order-details/page` | query — 子订单列表 |
| `getDetails(id)` | GET | `/ts/order-details/${id}` | path |
| `addCoupon(params)` | POST | `/ps/coupon` | body — **属于营销模块，此处未使用** |
| `editCoupon(params)` | PUT | `/ps/coupon/{id}` | **字面量 `{id}` 未做插值 → BROKEN；未使用** |

### 3.6 `src/api/refund.js`

| 函数 | 方法 | URL | 请求 |
|---|---|---|---|
| `getRefundPage(params)` | GET | `/ts/refund-apply/page` | query |
| `getDetails(id)` | GET | `/ts/refund-apply/${id}` | path |
| `refund(params)` | POST | `/ts/refund-apply` | body — 创建退款申请 |
| `refundApproval(params)` | PUT | `/ts/refund-apply/approval` | body — 同意/拒绝 |
| `getNextNoApproval(id)` | GET | `/ts/refund-apply/next` | **形参 `id` 被忽略，不发送任何 query** |

### 3.7 `src/api/marketing.js`

| 函数 | 方法 | URL | 请求 |
|---|---|---|---|
| `getMarketPage(params)` | GET | `/prs/coupons/page` | query |
| `getDetails(id)` | GET | `/prs/coupons/${id}` | path |
| `saveMarket(params)` | POST | `/prs/coupons` | body |
| `updateCoupon(params)` | PUT | `/prs/coupons/${params.id}` | path + body |
| `deleteMarket(id)` | DELETE | `/prs/coupons/${id}` | path |
| `configStopGrant(id)` | PUT | `/prs/coupons/${id}/pause` | path，无 body — 暂停发放 |
| `configGrant(params)` | PUT | `/prs/coupons/${params.id}/issue` | path + body — 开始发放 |
| `getCodePage(params)` | GET | `/prs/codes/page` | query — 兑换码列表 |
| `formatRule(d)` | — | — | **本地纯函数辅助，不发 HTTP。** 根据 `{discountType, thresholdAmount, discountValue, maxDiscountAmount}` 渲染优惠券规则文案；所有金额 `/100`，折扣 `/10` |

`formatRule` 的 switch（输出模板逐字保留）：

| `discountType` | 常量 | 渲染出的字符串 |
|---|---|---|
| 1 | `PER_PRICE_DISCOUNT` | `每满{thresholdAmount/100}元减{discountValue/100}元，不超过{maxDiscountAmount/100}元` |
| 4 | `PRICE_DISCOUNT` | `满{thresholdAmount/100}元减{discountValue/100}元` |
| 3 | `NO_THRESHOLD` | `无门槛抵扣{discountValue/100}元` |
| 2 | `RATE_DISCOUNT` | `满{thresholdAmount/100}元打{discountValue/10}折，不超过{maxDiscountAmount/100}元` |

### 3.8 `src/api/title.js`

| 函数 | 方法 | URL | 请求 |
|---|---|---|---|
| `getSubjectPage(params)` | GET | `/es/questions/page` | query |
| `getDetails(id)` | GET | `/es/questions/${id}` | path |
| `addSubject(params)` | POST | `/es/questions` | body |
| `editSubject(data)` | PUT | `/es/questions/${data.id}` | path + body（id 取自 body） |
| `deleteTitle(id)` | DELETE | `/es/questions/${id}` | path |
| `checkName(params)` | GET | `/es/questions/checkName` | query — 名称唯一性 |

### 3.9 `src/api/question.js`（问答 + 笔记）

| 函数 | 方法 | URL | 请求 |
|---|---|---|---|
| `getQuestionPage(params)` | GET | `/ls/admin/questions/page` | query |
| `getQuestionsDetails(id)` | GET | `/ls/admin/questions/${id}` | path |
| `getAnswersDetails(id)` | GET | `/ls/admin/replies/${id}` | path |
| `saveQuestionsReply(params)` | POST | `/ls/replies` | body — 回复 |
| `getReplies(params)` | GET | `/ls/admin/replies/page` | query — 某条问题的回答列表 |
| `setQuestionsFolded(params)` | PUT | `/ls/admin/questions/${params.id}/hidden/${params.hidden}` | 仅 path |
| `setAnswersFolded(params)` | PUT | `/ls/admin/replies/${params.id}/hidden/${params.hidden}` | 仅 path |
| `setLiked(data)` | POST | `/ls/likes` | body — 点赞/取消点赞 |
| `getNotesPage(params)` | GET | `/ls/admin/notes/page` | query |
| `getNoteDetails(id)` | GET | `/ls/admin/notes/${id}` | path |
| `setNotesShow(id)` | PUT | `/ls/admin/notes/${id}/hidden/false` | 仅 path — 显示 |
| `setNotesFolded(id)` | PUT | `/ls/admin/notes/${id}/hidden/true` | 仅 path — 隐藏 |

### 3.10 `src/api/user.js`（认证 + 后台用户）

| 函数 | 方法 | URL | 请求 |
|---|---|---|---|
| `phoneLogins(params)` | POST | `/as/accounts/admin/login` | **query 参数** + `withCredentials:true` |
| `userLogins(data)` | POST | `/as/accounts/admin/login` | **JSON body** + `withCredentials:true` |
| `getUserInfo(params)` | GET | `/us/users/me` | query — 当前用户 |
| `pwdReset(id)` | PUT | `/us/users/${id}/password/default` | path — 重置为默认密码 |
| `usersStatus(params)` | PUT | `/us/users/${params.id}/status/${params.status}` | 仅 path |
| `saveUser(data)` | POST | `/us/users` | body |
| `editUser(data)` | PUT | `/us/users/${data.id}` | path + body |
| `editCurrentUser(data)` | PUT | `/us/users` | body（路径中无 id） |
| `queryUserById(id)` | GET | `/us/users/${id}` | path |

### 3.11 `src/api/students.js`

| 函数 | 方法 | URL | 请求 |
|---|---|---|---|
| `getStudents(params)` | GET | `/us/students/page` | query |
| `editStudentsPassword(params)` | PUT | `/us/students/password` | body |

### 3.12 `src/api/teacher.js`

| 函数 | 方法 | URL | 请求 |
|---|---|---|---|
| `getTeacherser(params)` | GET | `/us/teachers/page` | query |

### 3.13 `src/api/staffs.js`

| 函数 | 方法 | URL | 请求 |
|---|---|---|---|
| `getStaffs(params)` | GET | `/us/staffs/page` | query — 员工列表 |
| `getRoleList()` | GET | `/as/roles` | none — 角色选项 |
| `checkPhone(params)` | GET | `/us/users/checkCellphone` | query — 手机号唯一性 |
| `CheckPassword(id)` | GET | `/us/users/checkPasswd/${id}` | path — 校验当前密码 |

### 3.14 `src/api/main.js`（工作台）

| 函数 | 方法 | URL | 请求 |
|---|---|---|---|
| `getGrantInfo(params)` | GET | `/ds/data/board` | query — 工作台数据 |
| `getTop10()` | GET | `/ds/data/top10` | none |
| `getToday()` | GET | `/ds/data/today` | none |

**响应外层结构（所有接口）：** `{ code, msg, data }`，其中 `code === 200` 表示成功。axios 的
响应拦截器返回的是 `response.data`（即外层结构），**而非** `response.data.data` ——
因此所有调用方都从 `res.data` 读取载荷。

---

## 4. 枚举 / 状态字典

### 4.1 `src/utils/commonData.js`（中央字典 —— 18 个导出数组）

| 常量 | 值 → 标签 |
|---|---|
| `statusData` | `1` 正常, `0` 禁用 |
| `difficultyData` | `1` 简单, `2` 中等, `3` 困难 |
| `titleTypeData` | `1` 单选题, `2` 多选题, `3` 不定向选择, `4` 判断题 |
| `titleAnswerData` | `1` 正确, `0` 错误 |
| `sellingModelData` | `0` 免费, `1` 付费 |
| `courseStatusData` | `1` 待上架, `2` 已上架, `3` 已下架, `4` 已完结 |
| `stepData` | `1` 基本信息, `2` 课程目录, `3` 课程视频, `4` 课程题目, `5` 课程老师 |
| `couponsTypeData` | `1` 每满减, `4` 满减, `2` 折扣, `3` 无门槛（**注意顺序非连续**） |
| `couponsStatusData` | `1` 待发放, `2` 未开始, `3` 进行中, `4` 已结束, `5` 已暂停 |
| `couponsScopeData` | `0` 不限定, `1` 指定课程分类 |
| `couponsWayData` | `1` 手动领取, `2` 指定发放 |
| `couponsGrantData` | `1` 无限量, `2` 指定数量 |
| `orderStatusData` | `1` 未支付, `2` 已支付, `3` 已关闭, `4` 已完成, `5` 已报名（**`6` 已退款 已被注释掉**） |
| `refundStatusData` | `1` 待审批, `2` 学员取消退款, `3` 同意退款, `4` 拒绝退款, `5` 退款成功, `6` 退款失败 |
| `payChannelCodeData` | `'weixinPay'` 微信, `'aliPay'` 支付宝（**`'simulate'` 模拟通道已被注释掉**；值是字符串） |
| `resultData` | `1` 同意, `2` 拒绝（退款审批结果） |
| `questionsData` | `1` 已查看, `0` 未查看 |
| `sexData` | `1` 男, `2` 女 |
| `grantTypeData` | `1` 立刻发放, `2` 定时发放 |
| `grantDeadlineData` | `1` 固定天数, `2` 固定时间段 |
| `redeemTypeData` | `1` 未兑换, `2` 已兑换 |
| `showStautsData` | `0` 显示, `1` 隐藏（**原文如此 —— 导出名拼写有误**） |

### 4.2 优惠券折扣类型（来自 `formatRule`，`api/marketing.js`）

| 值 | 含义 |
|---|---|
| `1` | `PER_PRICE_DISCOUNT` 每满减 |
| `2` | `RATE_DISCOUNT` 折扣 |
| `3` | `NO_THRESHOLD` 无门槛 |
| `4` | `PRICE_DISCOUNT` 满减 |

### 4.3 meta / 布局字典

| 项 | 值 |
|---|---|
| 路由 `hidden` | `true` = 不在侧边栏中渲染 |
| 路由 `fmeta` | `{ path, title }` —— 为隐藏的详情页显示返回目标 |
| 侧边栏默认值 | `catchDataes` store：`defaultOpeneds: ['0']`，`defaultIndex: '99'`；持久化到 `localStorage` 的键 `openeds`、`defaultIndex`（外加 `categoryTree`、`categoryMap`） |

### 4.4 页面局部枚举

| 位置 | 值 → 标签 |
|---|---|
| 课程列表标签页（`course/index.vue`） | tab 下标 `0..3` → 状态 `1` 待上架 / `2` 已上架 / `3` 已下架 / `4` 已完结（标签取自 `courseStatusData`） |
| 课程详情状态标签 | `1` 待上架, `2` 已上架, `3` 已下架, `4` 已完结 |
| 课程向导步骤 | `0` 基本信息, `1` 课程目录, `2` 课程视频, `3` 课程题目, `4` 课程老师（= `stepData` 减 1；`stepData.value` 从 1 开始计数） |
| 课程目录节点类型 | `1` = 章, `2` = 小节, `3` = 阶段考试 |
| 课程详情 tab 栏（`TableSwitch.vue`） | `1` 课程介绍, `2` 课程目录, `3` 课程视频, `4` 课程题目 |
| 订单列表 订单状态（页面局部，比字典更全） | `1` 未支付, `2` 已支付, `3` 已关闭, `4` 已完成, `5` 已报名, **`6` 已退款** |
| 订单列表 退款状态（页面局部） | `1` 待审批, `2` **取消退款**, `3` 同意退款, `4` 拒绝退款, `5` 退款成功, `6` 退款失败（为空时显示 `--`） |
| 退款列表/详情 状态 | 同样六个值；标签为 `取消退款`（`commonData` 字典里写的是 `学员取消退款`） |
| 订单详情进度徽标（`detailBaseInfo.vue`） | `statusArr[status-1]` → 未支付 `icon-wzf`, 已支付 `icon-yzf`, 已关闭 `icon-gb`, 已完成 `icon-ywc`, 已报名 `icon-ybm`；`refundStatusArr[refundStatus-1].msg` → 待审批/取消退款/同意退款/拒绝退款/退款成功/退款失败（图片 `icon-dsp/qx/ty/jj/cg/sb`） |
| 订单退款原因单选项 | 五个中文字符串原样提交：`由于技术故障引发课程无法学习`, `未使用优惠券`, `个人原因（个人网络原因、计划有变、账号异常等）`, `课程内容不感兴趣`, `其他`（每个还带有一个未使用的数字 `value` 1–5） |
| 优惠券列表 状态 | `1` 待发放, `2` 未开始, `3` 进行中, `4` 已结束, `5` 已暂停 |
| 优惠券列表 使用范围 / 推广方式 | `specific` 为 true → 指定课程分类，否则 全部课程分类；`obtainWay` 为 `1` 手动领取，否则 指定发放 |
| 优惠券兑换码标签页 | tab 下标 `0` → `status: 1`，否则 `status: 2`（标签取自 `redeemTypeData`：1 未兑换 / 2 已兑换） |
| 媒资标签页 | `first` = 已上传, `second` = 上传中 |
| 题目列表 类型（页面局部） | `1` 单选题, `2` 多选题, `3` **不定向选择题**, `4` 判断题（字典里是 不定向选择） |
| 题目列表 难易程度 | `difficultArr = ['简单','中等','困难']`，按 `difficulty - 1` 取下标 |
| 题目详情 正确答案 | `type 1` → 由 `answers[0]` 得到 A–D；`type 2/3` → 取 `answers[i] === n` 的字母；`type 4` → `1` 正确 / `2` 错误（列表抽屉里则是判断 `=== 1` → 正确，否则 错误） |
| SetTopic 悬浮弹层 题目难度 | `1` 简单, `2` 中等, 否则 困难 |
| 题目 题目类型 单选框（`title/add.vue`） | 下标 + 1 → `1` 单选题, `2` 多选题, `3` 不定向选择, `4` 判断题 |
| 题目 正确答案 单选框（判断题） | 下标 + 1 → `1` 正确, `0` 错误（`titleAnswerData`） |
| 学员性别 | 列表：`gender == 0` → 男，否则 女；编辑弹窗提交的是**数组下标** `0` 男 / `1` 女 —— 与 `sexData`（1 男 / 2 女）冲突 |
| 各处的用户状态 | `1` 正常 / `0` 禁用（操作按钮上的文案相反：`1` → 禁用，否则 启用） |
| 用户 `type`（my/index.vue） | `1` = 教师（teacher 组件），`2` = 后台用户（staffs 组件）；提交为 `type: 1`（后台用户创建）、`type: 2`（学员编辑）、`type: 3`（教师创建） |
| 登录 `type` | `1`（账号/密码） |
| 工作台图表标签页 | `1` 核心指标, `2` 交易统计, `3` 用户统计, `4` 流量统计 |
| 工作台 top10 标签页 | `1` 上周热门课程TOP10, `2` 上周热销课程TOP10 |

---

## 5. 横切行为

### 5.1 HTTP 层与认证（`src/utils/request.js`、`refreshToken.js`）

- 单个 axios 实例。`baseURL` = `proxy[env].host`，其中 `env = import.meta.env.MODE`（`development` | `test` |
  `product` | `pro`），但 `MODE === 'mock'` 时除外，此时使用 `https://tjxt-dev.itheima.net/api`。
  **重建时值得保留：** env → host 映射
  `development: http://api.tianji.com`、`test: https://tjxt-admin-t.itheima.net/api`、
  `product: https://service-bv448zsw-1257786608.gz.apigw.tencentcs.com`、`pro: https://tjxt-api.itheima.net`。
  API 没有 Vite 开发代理（`vite.config.js` 中只有 `/img-tx` → `https://tjxt-dev.itheima.net`）。
- `axios.create({ timeout: 1000 })` 随即被 `instance.defaults.timeout = 5000` 覆盖 → **实际生效 5 秒**。
- **请求拦截器：** 整体重写 headers 为
  `{ 'Content-Type': 'application/json', authorization: <sessionStorage.adminToken> }`
  —— token 以**原始形式发送，不带 `Bearer ` 前缀**。
- **响应拦截器（fulfilled）：** 读取 `response.data.code`；`200` → 返回 `response.data`（即信封本身，
  *不是* `.data.data`）；`401` → 触发一次登录超时的 `ElMessageBox.confirm`（由模块级
  `isLogin` 标志保护），并清除 `adminUserInfo` + `adminToken`；其他所有 code 原样返回，因此每个调用方
  自行检查 `res.code === 200` 并读取 `res.data` 作为负载（错误信息则常读 `res.data.msg`）。
- **响应拦截器（rejected）：** 遇到 HTTP 401（且在 `isLogin` 期间）时调用 `tryRefreshToken()`；若成功
  则通过 `instance(err.config)` 重试原请求，否则弹出 `ElMessageBox.alert`
  （`您的账号登录超时或在其他机器登录，请重新登录或更换账号登录！`，按钮 重新登录）并将用户送往 `/login`。
  非 401 错误继续向上 reject。
- **刷新 token**（`utils/refreshToken.js`）：`GET {host}/as/accounts/refresh`，`withCredentials: true`，使用裸
  axios（不是该实例）。当 `status === 200 && data.code === 200` 时把 `data.data` 存入
  `sessionStorage.adminToken`；否则移除 token。并发调用方通过模块级
  `isRefresh` 标志和 10 ms `sleep` 轮询循环串行化。
- **存储键：** `sessionStorage.adminToken`（token）、`sessionStorage.adminUserInfo`（JSON 用户信息）；
  `localStorage.openeds`、`localStorage.defaultIndex`、`localStorage.categoryTree`、`localStorage.categoryMap`、
  `localStorage.active`（向导步骤）、`localStorage.step`（可达的最大步骤）、`localStorage.tabNumber`
  （课程列表标签页）。常量位于 `src/config/global.js`（`TOKEN_NAME`、`USER_KEY`、`prefix`）。
- **Pinia：** `pinia` + `pinia-plugin-persistedstate`。Stores：`user`（token、adminUserInfo、active、step、tabNumber）、
  `permission`（whiteListRouters、routers、removeRoutes）、`tabsRouter`（UI 未使用）、`catchDataes`
  （localStorage 支撑的类目树/映射 + 菜单默认值）。
- **防重复点击：** 全局指令 `v-preventReClick`（`utils/preventRepeatClick.js`）—— 点击时将
  `el.disabled = true`，持续 `binding.value || 2000` ms。通过 `app.use(preventReClick)` 注册。

### 5.2 权限 / 路由过滤

- `src/permission.js` 注册单个全局 `beforeEach`，并配合 NProgress：
  - 有 token 且导航到 `/login` → `userStore.logout()`，清除 `localStorage.openeds` /
    `defaultIndex`，`permissionStore.restore()`，然后放行；
  - 有 token 的其他情况 → 放行（基于角色的分支**完全被注释掉**）；
  - 无 token → 仅放行 `whiteListRouters = ['/login']`，否则重定向到 `/login?redirect={path}`。
- `store/modules/permission.js` 内置了一套完整的角色过滤实现
  （`filterPermissionsRouters(routes, roles)` 匹配 `child.meta.roleCode || child.name`、`initRoutes(roles)`、
  通过 `router.removeRoute` 的 `removeRoutes`、重新添加它们的 `restore()`，以及 `'all'` 角色旁路）—— **但
  `initRoutes` 从未被调用，也没有任何路由设置 `roleCode`**，因此实际中每个已认证用户都能看到
  整个菜单。唯一生效的可见性控制是 `meta.hidden`。
- 路由为 **hash 模式**（`createWebHashHistory`）；滚动行为的目标为 `#app`。

### 5.3 布局

见 §2.14。概述：固定 226 px 侧边栏，由 `asyncRouterList` 渲染（按 `meta.hidden` 过滤）；固定头部，
手写的面包屑导航由 `route.matched` + `meta.fmeta` 驱动；头像 → `/my/index`，退出登录 →
`/login`。**没有标签栏，没有 `keep-alive`，没有折叠。**
`meta.fmeta = { path, title }` 的存在纯粹是为了让隐藏的详情路由（`add/:id`、`details/:id`）显示出
合理的面包屑并高亮正确的侧边栏项。

### 5.4 上传

| 类型 | 机制 |
|---|---|
| 图片（课程封面、教师照片、头像） | `components/UploadImage/index.vue` —— 普通 `el-upload`，通过 `action` **直接向 `{proxy[env].host}/ms/files`** 提交，header 为 `authorization: sessionStorage.adminToken`，`show-file-list=false`。客户端校验：MIME ∈ `image/jpeg,image/jpg,image/png`（`仅能是上传PNG、JPG、JPEG类型图片!`），大小 < 2 MB（`图片大小不超过 2MB!`）。成功后读取 **`response.data.path`** 并 emit `getCoverUrl`；`getFlag` 向父表单报告有效性；`setUplad` 清空值；本地预览通过 `URL.createObjectURL`。提示文案：`图片大小不超过2M` / `建议图片尺寸472*264`（仅课程） / `仅能上传PNG JPG JPEG类型图片`。暴露 `imageUrl`；父组件设置 `photoImg`/`imageUrl` 用于编辑态回显。**CSS 引用了 `./../../assets/icons/icon_upload.png`，该路径并不存在。** |
| 视频（媒资库、课程章节绑定） | 通过 `vod-js-sdk-v6` 使用腾讯 VOD。上传签名来自 `getMediaUpload()` → GET `/ms/medias/signature/upload`（响应的 `data` 直接交给 `new TcVod({ getSignature })`）。`tcVod.upload({ mediaFile, fileParallelLimit: 1, chunkParallelLimit: 1 })`，百分比来自 `media_progress` 事件，完成由 `done()` 通知；结果 `{ fileId, video?.url }` 通过 `mediaUpload` → POST `/ms/medias` 注册。课程章节上传只发送 `{ fileId }`；媒资库页面还会发送 `{ filename, mediaUrl }`。限制：`video/mp4` / `video/quicktime`（消息 `仅支持上传mp4格式的文件!`），媒资页面还要求扩展名 `mp4|mpg|vob` 且大小 < 2048 MB（`上传视频大小不能超过2G!`）。暂停 = `uploader.cancel()`；恢复 = 用上一次的百分比新建一个 uploader。 |
| 视频预览 | `components/Preview/index.vue` —— 从 `getMediasSignature({ mediaId })` → GET `/ms/medias/signature/preview` 获取播放签名，然后驱动**全局加载的 `TCPlayer`**（`appID: '1312394356'`、`fileID`、`psign`、`autoplay`、hls）。TCPlayer + hls.js + 播放器 CSS 通过 `index.html` 中的 `<script>`/`<link>` 从 `web.sdk.qcloud.com` 加载 —— **不是 npm 依赖，因此重建要么保留 CDN 标签，要么改用 npm 播放器。** |
| 上传结果对话框 | `components/Video/index.vue` —— `共上传{n}个视频` / `{n}个视频上传成功，0个视频上传失败` / `我知道了`（标题是复制粘贴 bug：`确认隐藏`）。 |

### 5.5 富文本编辑器

- `components/Tinymce/` 封装 TinyMCE 5（`tinymce/tinymce` + `@tinymce/tinymce-vue@5`），带一长串插件/工具栏
  列表，`menubar: false`、`statusbar: false`、`branding: false`、`elementpath: false`，中文语言包来自
  `utils/zh_CN.js` 和一个本地 `placeholder` 插件。`dynamicLoadScript.js`、`helper.js`、`plugins.js`、
  `toolbar.js`、`tinymce.js` 为其提供支持。
- 该组件仅被 `title/add.vue` 导入，且**其中三处用法全部被注释掉**
  （`由于此组件不满足设计需求，因此先暂时停用此组件，放在二期`），因此应用目前**没有可用的富文本编辑器** ——
  题目名称 / 选项 / 解析都是纯 textarea。`title/components/Textarea.vue`（另一个封装）
  是一个 **0 字节文件**。

### 5.6 分页约定

全应用统一：请求参数 **`pageNo`**（从 1 开始）+ **`pageSize`**；响应 `res.data.list` +
`res.data.total`；`el-pagination` 使用 `:page-sizes="[10, 20, 30, 40]"` 和
`layout="total, sizes, prev, pager, next, jumper"`，仅在多于一页时渲染
（`total > 10`，userlist 页面例外，使用 `total >= 10`）。使用处的额外排序参数：
`sortBy` + `isAsc`（例如 `{ sortBy: 'id', isAsc: false }`、`{ sortBy: 'update_time', isAsc: false }`、
已发布标签页的 `{ sortBy: 'publishTime' }`）。`UploadCenter.vue` 则对客户端数组分页。

### 5.7 ECharts 工作台

四个独立的 ECharts 组件，各自在自己的 `div` 上 `echarts.init`，一次 `setOption`，一个 `window.resize`
监听器调用 `myChart.resize()`，双 `yAxis`（轴 0 + 轴 1），在系列平均值处画 `markLine`，以及
自定义 HTML `tooltip.formatter` 显示值 + 峰值/谷值。数据从共享看板响应
（`res.data.series[i]` / `xaxis[i]` / `yaxis[i]`）归一化而来 —— 精确的 `types` 和系列映射见 §2.11。

### 5.8 共享工具函数

`src/utils/index.js`：`validateTextLength(value, max)`（CJK 计 1，ASCII 计 0.5；返回 `{numVal, val}`）、
`validateLength`（一律计 1）、`removeHTMLTag`、`formatSeconds`（`HH:MM:SS`）、`numLetter`（1→A）、
`decimalsReplenish`（两位小数字符串，去掉千分位）、`forbidSymbol`、`inputNum`（仅数字）、
`formatTime`（表格 `formatter` → `YYYY.MM.DD HH:mm:ss`）、`formatTimeOrdinary`（相同格式）、`formatYear`、
`ellipsis`、`channelInputLimit`（在数字输入中拦截 `e`、`-`、`+`）、`channelInputKeyCode`（拦截空格）、
`isNumber`/`is`/`buildShortUUID`。

`src/utils/validate.js`：Element-Plus 风格的校验器 —— `validatePhone` / `validateuserPhone` /
`validatestudentsPhone`（相同的大陆手机号正则，消息不同）、`validateContacts`
（教师姓名）、`validatestaffs`、`validatestudents`、`validateuser`、`validateContent`（职位）、
`validateIdentityCard`、`indexValidate`（1–15）、`isPositiveInteger`（1–50）、`first`、`validatorPrice`、
`amountConditionValid`、`discountAmountValid`、`validatorMaxAmountValid`、`discountRateValid`、`thresholdValid`、
`validatorDiscountRate`、`validatorValidDuration`、`validatorTime`，以及 `timeCountdown`。

### 5.9 样式与国际化

- SCSS 与 CSS 自定义属性，来自 `src/style/theme.scss` / `index.scss`
  （`--color-btnbackground`、`--color-font1..9`、`--color-tabborder`、`--color-tabbackground`、`--color-white`、
  `--color-background2`、`--font-size16`、…）。Element Plus 通过覆盖 `.el-*` 类定制主题，且常常写在
  非 scoped 的 `<style lang="scss">` 块中（日期选择器、分页、对话框）—— 其中若干是全局副作用，
  重建时值得改为正式的 Element Plus 主题/SCSS 变量覆盖。
- Iconfont（`src/style/font-style/iconfont.*`）在 `main.js` 中全局加载，并通过
  侧边栏中的 `<i class="iconfont" v-html="meta.icon">` 使用。
- 语言环境：`App.vue` 用 `<el-config-provider :locale="zhCn">` 包裹一切
  （`element-plus/lib/locale/lang/zh-cn`）。
- `App.vue` 还在挂载时初始化类目缓存：若 `localStorage.categoryTree` 为空，则调用
  `getTypeAll({admin:true})`，将 `res.data` 存为 `categoryTree`，并构建一个扁平的 `categoryMap`
  （`{ [id]: {id, name, parentId?} }`），供优惠券表单重建三级级联路径。

---

## 6. 遗留项与当前处理方式

这些是遗留源码中被硬编码、缺失或未定义的 UI 功能。
当前重建已关闭那些有可用后端接口的工作台条目；
其余行仍需要单独的接口或页面工作。

| # | 功能 | 阻塞原因 | 需要什么 |
|---|---|---|---|
| 1 | 课程列表汇总卡片 —— 课程总数量 81 / 上架课程 27 / 下架课程 11 / 待上架课程 12 / 完结课程 31 | 老项目固定数字；当前重建页面已删除这组没有数据来源的卡片 | 如要恢复，补课程统计接口后再展示 |
| 2 | 订单列表汇总卡片 —— 累计订单金额 12.56 / 待支付 1.56 / 已关闭 0.56 / 已退款 1.00 / 实收 9.44（万元） | 老项目固定数字；当前重建页面已删除这组没有数据来源的卡片 | 如要恢复，补订单金额统计接口后再展示 |
| 3 | 工作台待办事项 | 已改为读取退款分页 `refundStatus=1` 和优惠券分页 `status=1` 的 `total`，点击进入对应管理页 | — |
| 4 | 工作台关键词TOP10 | 当前重建页面已改为真实课程榜单 TOP10，按新增学员或课程金额展示 | — |
| 5 | 工作台消息动态 | 已改为读取 `/message/v2/inboxes?pageNo=1&pageSize=5` 的当前管理员收件箱；无消息时显示空状态 | — |
| 6 | 课程向导 教师介绍区块（步骤 1） | 已改为读取 `/course/v2/courses/teachers/{id}?see=false`；新课程显示设置引导，已有课程显示真实教师介绍 | — |
| 7 | 工作台 top10 排名图标 | 当前重建页面使用序号列，不再依赖老项目的 base64 图片 | — |
| 8 | 订单详情 订单进度 状态图 | `statusArr` / `refundStatusArr` 指向 `/src/assets/icon-wzf.png`、`icon-yzf`、`icon-gb`、`icon-ywc`、`icon-ybm`、`icon-dsp`、`icon-qx`、`icon-ty`、`icon-jj`、`icon-cg`、`icon-sb` —— **这些文件在 `src/assets/` 中均不存在** | 提供图片素材，或让后端返回图标 URL |
| 9 | 兑换码导出（Excel/CSV 下载） | 仅作为**被注释掉的** Blob 下载（`codeDownload`）存在于 `marketing/components/TableList.vue`；不存在这样的 API 函数 | 一个优惠券码导出接口（或去掉该功能） |
| 10 | `/video/:id` 独立媒资页面（meta 媒资管理） | `pages/curriculum/media/video.vue` 是**0 字节文件** —— 该路由不渲染任何内容 | 实现该页面（预览签名接口 `getMediasSignature` 已存在） |
| 11 | 笔记列表 点赞次数 列 | 为 点赞 列渲染 `answerAmount` —— 笔记负载中没有点赞字段 | `/ls/admin/notes/page` 上的 `likedTimes` 字段 |
| 12 | 订单列表 订单金额 列 | 渲染 `price`，而 `index.vue` 格式化的是 `orderAmount` —— 字段名相互矛盾 | 确认 `/ts/order-details/page` 上的真实字段 |
| 13 | 教师列表 出题数量 / 负责课程数量，学员 购课/报名数量 | 读取了字段 `examQuestionAmount`、`courseAmount`，但没有任何页面记录其契约 | 确保它们出现在 `/us/teachers/page` 和 `/us/students/page` 上 |
| 14 | 课程详情页头部指标 | `enrollNum`、`studyNum`、`refundNum`、`coureScore`（原文如此）、`cataTotalNum`、`createrName`、`updaterName` —— 只读消费方 | 确保 `/cs/courses/baseInfo/{id}?see=1` 返回它们 |
| 15 | 笔记详情页 | 调用 `getCourseOrderData(...)`，而该函数在 `note/details.vue` 中**既未定义也未导入** → 加载时 `ReferenceError`。使用的字段：`categoryNames`、`chapterName`、`noteMoment`、`usedTimes`、`authorName`、`authorPhone`、`createTime`、`gathers`、`content`、`hidden` | 修复该调用并确认 `/ls/admin/notes/{id}` 契约 |
| 16 | `/interactive/replies` 上的评论/回答回复 | `BaseInfoReplie.vue` 调用了未定义的 `getQuestionsReply` → `ReferenceError`；预期负载为 `{content, answerId, anonymity, questionId, isStudent}` | 改为 `saveQuestionsReply`；接口已存在 |
| 17 | 教师创建/编辑 | `teacher/components/add.vue` 调用未定义的 `addTeacher` / `editTeacher` → `ReferenceError` | 接到 `saveUser` / `editUser`（`type: 3, roleId: 3`） |
| 18 | 订单 发起退款 确认流程；退款审批上的 保存并继续 | `order/components/Result.vue` 使用 `$emit` 却没有 `defineEmits`；`refund/components/Result.vue` 导航到 `/order/refundDetails/{null}`，因为 `refundId` 从未被赋值 | 修复；接口（`refund`、`refundApproval`、`getNextNoApproval`）已存在 |
| 19 | 笔记隐藏/显示成功提示 | `note/components/Result.vue` 引用了未声明的 `msg` → 成功时 `ReferenceError` | 修复；`setNotesShow` / `setNotesFolded` 已存在 |
| 20 | 后台用户的角色 | 前端从 `GET /as/roles` 只能得知 `roles[].{id,name}`；源码中任何地方都没有角色码、权限列表或菜单权限映射，角色过滤 store action 也从未被调用 | 如果重建要引入真正的 RBAC，需要后端的角色 + 权限数据 |
| 21 | `lodash` / `debug` 导入 | 四个工作台图表中的 `import { get } from "lodash"` 和布局头部的 `import { log } from "debug/src/browser"` —— **这两个包都未在 `package.json` 中声明** | 替换为 `lodash-es`/`?.`，并删除未使用的 `debug` 导入 |

### 6.1 已存在但未使用的接口（无需新的后端工作）

`deleteMediaAll`（批量删除媒资，DELETE `/ms/medias`）、`phoneLogins`（手机号登录，POST
`/as/accounts/admin/login` 带查询参数）、`addCoupon` / `editCoupon`（`/ps/coupon`，后者带字面的
`{id}` 路径）、`getSubjectsList`（`/es/questions/listOfBiz` —— **已损坏：其参数名为 `Id`，而 URL
模板使用未定义的 `id`**）、`getClassCategorys`（`getTypeAll` 的重复）、`getCourseCatalogue`、
`getSubjectsList`，以及仅被向导使用的 `getTeachers` 相邻辅助函数。
另注意 `request.js` **没有 `/api` 前缀逻辑** —— 基础 host 必须已包含
环境所需的任何前缀。

### 6.2 待验证的响应结构假设

所有成功路径都假定信封为 `{ code: 200, msg, data }`，且 `data` 承载负载。若干错误处理器
读取的是 `res.data.msg` 而非 `res.msg`（例如课程列表、营销表单、订单详情）—— 源码中两者被
混用，因此重建时应统一错误提取方式。
