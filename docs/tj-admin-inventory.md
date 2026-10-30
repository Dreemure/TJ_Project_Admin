# tj-admin 功能清单 (Legacy Feature Inventory)

Reconnaissance of the legacy admin panel at `tj-admin/` (Vue 3.2 + Element Plus 2.2 + Vite 2, plain JS,
Options/Composition API mixed). Purpose: serve as the rebuild specification for `TJ_Project_Admin/`
(Vue 3 + TypeScript + Element Plus + Vite+ + file-based routing).

Method: every route module, all 14 `src/api/*.js`, all pages under `src/pages/**`, shared `src/components/*`,
`src/utils/*`, `src/config/*`, `src/store/modules/*` were read directly. Values marked `UNKNOWN` were not
determinable from source. Chinese labels are verbatim.

| Fact | Value |
|---|---|
| Router mode | `createWebHashHistory()` (hash URLs, e.g. `/#/curriculum/index`) |
| Layout route | `/` → `pages/layouts/index.vue`; all business modules nest under it |
| Catch-all | `/:w+` → name `404Page` → redirect `/result/404` |
| Dev server | port `18081`, host `0.0.0.0`, proxy `/img-tx` → `https://tjxt-dev.itheima.net` |
| Build base | `base: './'`; alias `@` → `src` |
| Plugins | `@vitejs/plugin-vue`, `@vitejs/plugin-vue-jsx`, `vite-svg-loader` |
| Deps of note | `axios@0.27`, `echarts@5.4`, `element-plus@2.2.9`, `pinia@2` + `pinia-plugin-persistedstate`, `tinymce@5.10` + `@tinymce/tinymce-vue@5`, `vod-js-sdk-v6` (Tencent VOD), `swiper@8`, `moment`, `nprogress` |
| Store plugin | `app.use(preventReClick)` — global anti-double-click directive in `utils/preventRepeatClick.js` |

---

## 1. Route / module tree

`src/router/index.js` merges `defaultRouterList` (login, layout root, `/video/:id`, catch-all) with
`asyncRouterList = [...baseRouters, ...componentsRouters, ...othersRouters]`.

`others.js` is **entirely commented out** → exports `[]`.

Meta flags actually used across the whole app: `title`, `icon` (iconfont codepoint string, e.g. `'&#xe60f;'`),
`hidden` (bool), `fmeta: { path, title }` (parent breadcrumb/back-target for hidden detail pages).
**`single`, `keepAlive`, `roleCode`, `requiresAuth` are never set on any route** — `single` only appears in a
comment in `router/index.js`, and `roleCode` only as a `permission.js` fallback to `route.name`.

| # | Legacy path | Name | Page file | 中文 title | Purpose | meta flags |
|---|---|---|---|---|---|---|
| 1 | `/login` | `login` | `pages/login/index.vue` | 登录 | Admin login page (account + phone tabs) | none |
| 2 | `/` | — | `pages/layouts/index.vue` | — | Layout shell; redirects to `/main/index` | none |
| 3 | `/video/:id` | `video` | `pages/curriculum/media/video.vue` | 媒资管理 | Standalone (non-layout) video route | `title` — **file is 0 bytes / EMPTY → route renders nothing, BROKEN** |
| 4 | `/:w+` | `404Page` | — | — | Catch-all → `redirect: /result/404` | none |
| 5 | `/main` | `main` | Layout | 工作台 | Dashboard parent | `icon:'&#xe60c;'`, `hidden:true`, redirect `/main/index` |
| 5.1 | `/main/index` | `index` | `pages/main/index.vue` | 首页 | Dashboard 工作台 | `hidden:false` |
| 6 | `/curriculum` | `curriculum` | Layout | 课程管理 | Course management parent | `icon:'&#xe60f;'`, redirect `/curriculum/index` |
| 6.1 | `/curriculum/index` | `curriculum` | `pages/curriculum/course/index.vue` | 课程管理 | Course list + CRUD + shelf toggle | — |
| 6.2 | `/curriculum/add/:id` | `curriculumAdd` | `pages/curriculum/course/add.vue` | 添加编辑 | 5-step course create/edit wizard host | `hidden:true`, `fmeta{/curriculum/index,课程管理}` |
| 6.3 | `/curriculum/details/:id` | `curriculumDetail` | `pages/curriculum/course/details.vue` | 课程详情 | Read-only course detail | `hidden:true`, `fmeta{/curriculum/index,课程管理}` |
| 6.4 | `/curriculum/type` | `type` | `pages/curriculum/type/index.vue` | 课程分类 | Course category tree CRUD | — |
| 6.5 | `/curriculum/media` | `media` | `pages/curriculum/media/index.vue` | 媒资管理 | Media/video asset library + upload | — |
| 7 | `/title` | `title` | Layout | 题目管理 | Question bank parent | `icon:'&#xe60b;'`, redirect `/title/index` |
| 7.1 | `/title/index` | `title` | `pages/title/index.vue` | 题目管理 | Question list + CRUD | — |
| 7.2 | `/title/add/:id` | `titleAdd` | `pages/title/add.vue` | 添加编辑 | Question create/edit form (1070 lines) | `hidden:true`, `fmeta{/title/index,题目管理}` |
| 7.3 | `/title/details/:id` | `titleDetails` | `pages/title/details.vue` | 题目编辑 | **8-line stub** — dead route | `hidden:true`, `fmeta{/title/index,题目管理}` |
| 7.4 | `/title/detail/:id` | `titleDetail` | `pages/title/detail.vue` | 题目详情 | Read-only question detail | `hidden:true`, `fmeta{/title/index,题目管理}` |
| 8 | `/marketing` | `marketing` | Layout | 营销中心 | Marketing parent | `icon:'&#xe60d;'`, redirect `/marketing/index` |
| 8.1 | `/marketing/index` | `marketing` | `pages/marketing/index.vue` | 优惠券管理 | Coupon list + issue/pause/delete | — |
| 8.2 | `/marketing/add/:id` | `add` | `pages/marketing/add.vue` | 添加编辑 | Coupon create/edit host | `hidden:true`, `fmeta{/marketing/index,优惠券管理}` |
| 8.3 | `/marketing/details/:id` | `details` | `pages/marketing/details.vue` | 详情 | Coupon detail + redeem codes | `hidden:true`, `fmeta{/marketing/index,优惠券管理}` |
| 9 | `/interactive` | `interactive` | Layout | 互动问答 | Interaction parent | `icon:'&#xe60e;'`, redirect `/interactive/index` |
| 9.1 | `/interactive/index` | `interactive` | `pages/interactive/index.vue` | 问答管理 | Q&A list + hide/show | — |
| 9.2 | `/interactive/details/:id` | `answersDetails` | `pages/interactive/details.vue` | 问题详情 | Question detail + reply thread | `hidden:true`, `fmeta{/interactive/index,问答管理}` |
| 9.3 | `/interactive/replies` | `repliesDetails` | `pages/interactive/commentDetails.vue` | 回答详情 | Answer detail (no `:id` in path — id via query/params) | `hidden:true`, `fmeta{/interactive/index,问答管理}` |
| 9.4 | `/interactive/note` | `note` | `pages/note/index.vue` | 笔记管理 | Note list + hide/show | — |
| 9.5 | `/interactive/noteDetails/:id` | `noteDetails` | `pages/note/details.vue` | 笔记详情 | Note detail | `hidden:true`, **`fmeta.path = '/note/index'` which does not exist → broken back-link (legacy bug)** |
| 10 | `/user` | `user` | Layout | 用户管理 | User management parent | `icon:'&#xe610;'`, redirect `/user/index` |
| 10.1 | `/user/index` | `student` | `pages/userlist/student/index.vue` | 学员管理 | Student list, edit, reset pwd, status | — |
| 10.2 | `/user/teacher` | `teacher` | `pages/userlist/teacher/index.vue` | 教师管理 | Teacher list + create | — |
| 10.3 | `/user/users` | `users` | `pages/userlist/user/index.vue` | 后台用户管理 | Back-office user list + create | — |
| 11 | `/order` | `order` | Layout | 订单管理 | Order parent | `icon:'&#xe611;'`, redirect `/order/index` |
| 11.1 | `/order/index` | `order` | `pages/order/index.vue` | 订单管理 | Order list + detail link | — |
| 11.2 | `/order/refund` | `refund` | `pages/refund/index.vue` | 退款管理 | Refund list + approval | — |
| 11.3 | `/order/details/:id` | `orderDetails` | `pages/order/details.vue` | 订单详情 | Order detail | `hidden:true`, `fmeta{/order/index,订单管理}` |
| 11.4 | `/order/refundDetails/:id` | `refundDetails` | `pages/refund/details.vue` | 退款详情 | Refund detail + approval panel | `hidden:true`, `fmeta{/order/refund,退款管理}` |
| 12 | `/my` | `my` | Layout | 个人中心 | Profile parent | `icon:'&#xe611;'`, `hidden:true`, redirect `/my/index` |
| 12.1 | `/my/index` | `my` | `pages/my/index.vue` | 个人中心 | Current user profile | `hidden:true` |
| 13 | `/result` | `result` | Layout | 结果页 | Result pages parent | `icon:` **imported SVG `icon_order.svg`, not a codepoint**, `hidden:true`, `redirect:'/result/success'` |
| 13.1 | `/result/404` | `Result404` | `pages/result/404/index.vue` | 访问页面不存在页 | 404 page | — |

Commented-out routes (present in file, disabled): `/result/success` 成功页, `/result/fail` 失败页,
`/result/network-error` 网络异常, `/result/403` 无权限, `/result/500` 服务器出错页,
`/result/browser-incompatible` 浏览器不兼容页, `/result/maintenance` 系统维护页.
Because `/result` still declares `redirect: '/result/success'` while that child is commented out,
the redirect target does not exist → **legacy bug**.

### 1.1 Layout / menu icon inventory

Icons are iconfont codepoints from `src/style/font-style/iconfont.css` set in route meta and rendered by
`pages/layouts/components/LeftSide.vue`: 工作台 `&#xe60c;`, 题目管理 `&#xe60b;`, 营销中心 `&#xe60d;`,
互动问答 `&#xe60e;`, 课程管理 `&#xe60f;`, 用户管理 `&#xe610;`, 订单管理 & 个人中心 `&#xe611;` (**duplicate**).
SVG imports in `components.js` (`ClassIcon`, `HDIcon`, `orderIcon`, `UserIcon`, `YXIcon`, `OurseIcon`) are
**imported but unused** except `orderIcon` on `/result`.

---

## 2. Per-module detail

### 2.1 curriculum/course — 课程管理

#### 2.1.1 `/curriculum/index` → `course/index.vue` (list)

**Stat cards (top):** 5 hardcoded cards — `课程总数量（个）`=81, `上架课程（个）`=27, `下架课程（个）`=11,
`待上架课程（个）`=12, `完结课程（个）`=31. **Values are literals in the template, not from any API.**

**Search/filter (`components/Search.vue`):**

| Field (prop) | 中文 label | Control | Options |
|---|---|---|---|
| `searchData.categoryIdLv3` | 课程分类 | `el-cascader` (clearable, props `{label:'name',value:'id',children:'children'}`) | `getTypeAll({admin:true})` |
| `searchData.free` | 售卖模式 | `el-select` (clearable, placeholder 请选择) | `sellingModelData`: 0 免费, 1 付费 |
| `searchData.status` | 课程状态 | `el-select` — **entire block commented out** | `courseStatusData` |
| `searchData.keyword` | 课程名称 | `el-input` placeholder 请输入, clearable | — |
| `datePicker` | 更新时间 | `el-date-picker` type `daterange`, `format`/`value-format` `YYYY-MM-DD HH:mm:ss`, `range-separator` 至, placeholders 开始日期 / 结束日期 | — |

Buttons: 搜索, 重置 (`ruleForm.resetFields()` + clears category/date + emits `handleReset`,`getList`).

**Status tabs:** `el-tabs` over `courseStatusData`, `:label="item.label"`, `:name="index"` (0-based index, **not**
the status value). Active tab persisted in store `tabNumber` → `localStorage.tabNumber`.

| Tab index | 中文 | `status` sent | `sortBy` sent |
|---|---|---|---|
| 0 | 待上架 | 1 | — |
| 1 | 已上架 | 2 | `publishTime` |
| 2 | 已下架 | 3 | `publishTime` |
| 3 | 已完结 | 4 | `publishTime` |

**List request** `getCoursesPage` — `GET /cs/courses/page`:

```
{ pageSize: 10, pageNo, isAsc: false, status, free, keyword,
  // ONE of the two branches below (mutually exclusive — if/else in source):
  firstCateId, secondCateId, thirdCateId          // when a category is chosen
  beginTime, endTime                              // when a date range is chosen
}
```
Response consumed: `res.data.list`, `res.data.total`. Each row's `price` is reformatted client-side as
`decimalsReplenish(Number(price)/100)`.

**Table columns** (`components/TableList.vue`, `border stripe`, `row-key="id"`):

| prop | 中文 header | Notes |
|---|---|---|
| — | 序号 | `type="index"`, width 100 |
| `name` | 课程名称 | min-width 250, 2-line ellipsis |
| `price` | 课程价格 | sortable (custom `sort-method` on `price`), width 150; renders `免费` when `price === "0"`, else `￥{price}` |
| `sections` | 课时 | min-width 150 |
| `categories` | 所属分类 | width 290 |
| `sold` | 报名人数 | min-width 150, `v-if props.status !== 1` |
| `score` | 课程评分 | min-width 150, sortable; renders `{score/10}分`, `v-if props.status !== 1` |
| `updaterName` | 更新人 | min-width 150 |
| `updateTime` | 更新时间 | sortable, min-width 200, `formatter=formatTime`, `v-if` none |
| `publishTime` | 上架时间 | sortable, min-width 200, `formatter=formatTime`, `v-if props.status !== 1` |
| — | 操作 | `fixed="right"`, width 170 |

**Row actions** (text spans, not buttons):

| 中文 | Condition | Effect |
|---|---|---|
| 查看 | `row.status === 2 \|\| 4` | `router.push('/curriculum/details/' + row.id)` |
| 编辑 | `row.status === 1 \|\| 3` | `store.setStepNum(row.step)` then `/curriculum/add/' + row.id` |
| 上架 | `props.status === 1 \|\| 3`; greyed (`textForbidden`) when `row.step !== 5` | opens 上架/下架 confirm dialog |
| 下架 | rendered in `v-else`; greyed when `row.status === 4` | opens confirm dialog |
| 删除 | enabled only when `row.status === 1` | delete dialog: `此操作将永久删除该课程，是否继续？` |

Toolbar: `AddButton` text `新增课程` → `store.setStepActive(0)` + `/curriculum/add/null`.

**Shelf-toggle guard logic (`handleOpenDescend`):** if `new Date(row.purchaseEndTime) < now` →
error `下架时间需要晚于当前时间`; if `props.status === 3` → call `baseBeforeUpShelf(row.id)` first and only then
open dialog titled `确认上架`; otherwise (if `row.purchaseEndTime` truthy) open dialog titled `确认上架`
(status 1) or `确认下架` (with `statusText = 此操作将下架该课程，是否继续？`).
Confirm → `baseUpShelf({id})` (when status 1 or 3) else `baseDownShelf({id})`; messages `上架成功!` / `下架成功!`.

**Pagination:** rendered when `total > 10`; `page-sizes="[10,20,30,40]"`,
`layout="total, sizes, prev, pager, next, jumper"`. Params `pageNo` / `pageSize`.
A `pageShow` flag re-mounts the pager on tab switch; `tableItem.clearSort()` is called on tab click.

**Dead code:** `handleEdit` calls the local `getDetailData(id)` → `getDetails(id)` which is
`GET /cs/categorys/{id}` (a *category* endpoint) — the result (`fromData.value`) is never used. UNKNOWN intent; treat
the list's edit path as going straight to the wizard.

APIs: `getCoursesPage`, `getDetails` (misused), `deleteCourses`, `baseUpShelf`, `baseDownShelf`, `baseBeforeUpShelf`.

#### 2.1.2 `/curriculum/add/:id` → `course/add.vue` (5-step wizard host)

Thin orchestrator. Renders `Steps` + `Title` + exactly one step child (`v-if="active === n"`), plus a footer.

| Step `active` | 中文 (from `stepData`) | Child component | Child `handleSubmit(str)` API |
|---|---|---|---|
| 0 | 基本信息 | `course/base/index.vue` | `baseInfoSave` |
| 1 | 课程目录 | `course/catalogue/index.vue` | `baseCatalogueSave` (step 2) |
| 2 | 课程视频 | `course/video/index.vue` | `baseVideoSave` |
| 3 | 课程题目 | `course/topic/index.vue` | `baseCatalogueSave` (step 4) + `baseSubjectSave` |
| 4 | 课程老师 | `course/tearch/index.vue` | `baseTeachersSave` |

- `active` persists to `localStorage.active` via store `setStepActive`; on `onUnmounted` resets active & stepNum to 0.
- `courseId = route.params.id` (`"null"` string for create); child emits `getCourseId(newId)` after first save.
- `Title.vue` prints the current step's Chinese name + the fixed notice
  `请您遵守国家相关规定，切勿上传低俗色情、暴力恐怖、谣言诈骗、侵权盗版等相关内容！`
- Footer buttons: 取消 (opens `Cancel` dialog `此操作将不会保存您所做的更改，是否继续？` → `/curriculum/index`),
  上一步 (`active !== 0`), 保存并返回 (passes `'getback'`), 保存并下一步 (`active !== 4`).
  Both save buttons use `v-preventReClick`.
- `Steps.vue` renders `el-steps simple finish-status="success"` over `stepData`; only steps `< store.getStepNum`
  are clickable (`stepSuc`), and on mount it auto-emits `getActive(stepNum - 1)`.

#### 2.1.3 Step 1 — `course/base/index.vue` (基本信息)

| Field (prop) | 中文 label | Control | Validation / notes |
|---|---|---|---|
| `thirdCateId` | 课程分类： | `el-cascader` (clearable, filterable, collapse-tags, `{label:'name',value:'id',children:'children'}`), options `getTypeAll({admin:true})` | required, `trigger:'change'`, msg `课程分类为空，请选择课程分类`. When `!canUpdate` a plain `el-input` bound to `cateNames` replaces it |
| `name` | 课程名称： | `el-input` + `{n}/30` counter | required; async `validateName` → `setCoursesName({name,id})` → `res.data.existed` → error `课程名称重复，请重新输入`; empty → `课程名称为空，请填写课程名称`. Max 30 chars via `validateTextLength` |
| `coverUrl` | 课程封面： | `UploadImage` (`isCourse=true`); emits `getFlag`,`getCoverUrl`,`setUplad` | required; `validateUpload` → `课程封面为空，请上传课程封面` |
| `free` | 售卖模式： | `el-radio-group` over `sellingModelData`, **`:label="index"`** so array index is the value (0 免费 / 1 付费) | required → `售卖模式为空，请选择售卖模式`. Note: on load `free` is inverted (`free = free ? 0 : 1`) |
| `price` | 课程价格： | `el-input type="number"` + `元`, shown only when `free === 1` | required, `validatorPrice`; clamped `< 100000`; formatted via `decimalsReplenish` on blur |
| `purchaseEndTime` | 下架时间： | `el-date-picker type="datetime"`, `value-format="YYYY-MM-DD HH:mm:ss"`, `disabledDate` = before now, `default-time` 23:59:59 | required → `下架时间为空，请设置下架时间` |
| `radio` | 学习有效期： | `el-radio-group` — `1` 限时 / `2` 永久 | required → `学习有效期为空，请设置学习有效期` |
| `validDuration` | (blank label) | `el-input type="number"` + `月`, shown when 限时 | required, `validatorValidDuration`; clamped 1–99 |
| `introduce` | 课程介绍： | `el-input type="textarea"`, placeholder `请输入，最多可添加200个字`, `{n}/200` | required → `课程介绍为空，请输入课程介绍` |
| `usePeople` | 适用人群： | textarea, 200 max, `{n}/200` | required → `适用人群为空，请输入适用人群` |
| — | 教师介绍： | **Static hardcoded demo block** — avatar `img_touxiang_small@2x.png`, name `武大庆`, title `大厂高级前端开发工程师`, fixed paragraph, tooltip `用户端将自动展示教师信息，无需手动设置` | not a form field |
| `detail` | 课程详情： | textarea, placeholder `请输入，最多可添加500个字`, `{n}/500` | required → `课程详情为空，请输入课程详情` |

- `rules` also define an unused `valid` key (duplicate of `free`).
- Length counters: `watch(fromData)` recomputes `nameNumVal`(30), `introNumVal`(200), `usePeopleNumVal`(200),
  `detailNumVal`(**200**) while the input handler truncates `detail` at **500** — inconsistent (legacy bug).
- `watchEffect` reads `route.params.id`; only loads detail when it is not the string `"null"` → `getCoursesDetail(id)`
  (`see=0`). On load it remaps: `free = free ? 0 : 1`, `radio = validDuration > 99 ? '2' : '1'`,
  `price = price / 100`; also `store.setStepNum(fromData.step)`.
- **Submit payload** `baseInfoSave` (POST `/cs/courses/baseInfo/save`):
  `{ id, name, coverUrl, detail, thirdCateId (3rd-level id; `[2]` when the cascader array has 3 entries),
  introduce, price: free === 0 ? 0 : Number(price) * 100, purchaseEndTime, usePeople,
  free: free === 0, validDuration: isTimeLimit ? validDuration : '9999' }`
  → `9999` encodes 永久. Success: `恭喜你，操作成功！`, emits id, `getActive(1)`, then `'getback'` → `/curriculum/index`
  else `/curriculum/add/{id}`.

#### 2.1.4 Step 2 — `course/catalogue/index.vue` (课程目录)

Collapsible chapter list (`el-collapse accordion`). Loads `getCoursesCatalogue({id, see:false, withPractice:0})`.
If the response is empty a blank chapter is pushed: `{id:null, subId:'0101', index:1, name:'章名称', courseId:1, type:1, sections:[], canUpdate:true}`.

| Element | 中文 | Behaviour |
|---|---|---|
| Toolbar | 新增章 | pushes `{id:null, subId:'010'+n, index:n, name:'章名称', courseId:1, type:1, sections:[], canUpdate:true}` |
| Chapter row | (inline name edit) | click name → `el-input`; placeholder default `章名称`; 30-char limit |
| Chapter row | 章排序 | opens `catalogue/sort.vue` dialog — title `章排序`, field `将本章移动至序号：` (`el-input-number`, min `maxIndexOnShelf+1`, max chapter count); error if unchanged: `序号错误，请重新输入!` |
| Chapter row | 添加小节 | pushes `{id:null, subId:len+1, index:null, name:'小节名称', isEdit:false, type:2, canUpdate:true}` |
| Chapter row | 删除本章 | if it has sections → dialog `该章节下包含{n}个小节，是否继续删除？`; else deletes immediately |
| Section columns | 序号 / 小节名称 / 排序 / 操作 | 序号 zero-padded (`01`…), name inline-editable |
| Section row | 排序 | `up` / `down` arrow icons; blocked above `maxSectionIndexOnShelf`; `upforbid`/`downforbid` classes at the ends |
| Section row | 删除本节 | dialog `若删除该小节，阶段三、四中的小节将一同删除，是否继续删除？` |
| Empty name error | — | `章名称为空，请输入章名称` / `小节名称为空,请输入小节名称` |

Submit → `baseCatalogueSave({ datas: itemData, id: courseId, step: 2 })` (POST `/cs/courses/catas/save/{id}/{step}`,
body = the raw chapter array). Success → `getActive(2)`.

#### 2.1.5 Step 3 — `course/video/index.vue` (课程视频)

| Column | 中文 | Notes |
|---|---|---|
| 序号 | 序号 | zero-padded |
| (name) | 小节名称 | plain text |
| (media) | 视频名称 | click filename → `Preview` video dialog; delete icon clears the binding. When empty offers 选择视频 (opens `addVideo.vue`) and 本地上传 (`el-upload`) |
| (duration) | 视频时长 | `formatSeconds(mediaDuration)` |
| (trailer) | 免费试看 | `el-switch` `active-text="试看3分钟"`, disabled when the course is free |

**Local upload flow (Tencent VOD):** `el-upload` with `action="#"` and custom `:http-request`
→ rejects anything not `video/mp4` / `video/quicktime` with `仅支持上传mp4格式的文件!`
→ `ElLoading.service({text:'视频上传中…'})` → `new TcVod({ getSignature })` where `getSignature` returns
`getMediaUpload()`'s `res.data` → `tcVod.upload({mediaFile, fileParallelLimit:1, chunkParallelLimit:1})`
(events `media_progress`, `media_upload`) → on `done()` posts `mediaUpload({ fileId })` → on success fills
`mediaName = data.filename`, `mediaId = data.id`, `mediaDuration = data.duration`, toast `上传成功`.
`getVodSignature()` exists but is dead (empty then/catch). `handleChange`/`handleRemove`/`handleProgress` are no-ops.

Submit → `baseVideoSave({ datas: [{ cataId, mediaId, trailer, videoName: mediaName, mediaDuration }], id: courseId })`.
Also loads `getCoursesDetail(courseId)` only to read `free`.

`video/addVideo.vue` — dialog `选择媒资视频`: search `请选择视频名称关键字` (`searchData.name`);
table `选择`(radio) / 序号 / 视频名称 `filename` / 大小（MB）`size` (÷1024÷1024, 2dp) / 视频时长 `duration`
(`formatSeconds`) / 上传人 `creater` / 当前引用次数 `useTimes` / 上传时间 `createTime` (`moment` `YYYY.MM.DD HH:mm:ss`);
request `getMedia({pageSize:10000, pageNo:1, sortBy:'id', isAsc:false})`; videos already referenced by the course are
flagged `disabled`; footer 取消 / 提交; row click selects.

#### 2.1.6 Step 4 — `course/topic/index.vue` (课程题目)

Chapter header gains 添加阶段考试 (disabled for a chapter that already has one: `item.isCheck`).
Section columns: 序号 / 小节名称 / 题目 / 题目数目 / 题目分数 / 操作.

| Action | 中文 | Effect |
|---|---|---|
| Chapter | 添加阶段考试 | `addTopic()` → GET `/cs/courses/generator` → appends `{id: res.data.id, name:'阶段考试', type:3}` |
| Section | 设置题目 / 查看题目 | text depends on `subjectNum > 0`; opens `topic/SetTopic.vue` |
| Section | 删除阶段考试 | only when `val.type === 3`; dialog `此操作将永久删除阶段测试，是否继续？` |

Submit → `baseCatalogueSave({datas: itemData, id: courseId, step: 4})` then `saveSubject()` →
merges `jectData` (from `getSubjects({id})`, GET `/cs/courses/subjects/get/{id}?see=0`, with `subjects` stripped)
into `[{cataId, subjectIds}]` and posts `baseSubjectSave({datas, id})`. Success → `getActive(4)`.

`topic/SetTopic.vue` — dialog `选择题目` (width 1094):
- Search: 题目分类 (`el-cascader` **multiple**, options `getTypeAll({admin:true})`, label shows child count;
  emits `thirdCateIds` = the 3rd-level ids joined by `,`) and 题目名称 (`name`).
- `el-transfer` `:titles="['题目库','已选题目']"` `:props="{key:'id',label:'name'}"`, `height="500"`,
  data from `getSubjectPage({pageSize:1000, pageNo:1, sortBy:'update_time', isAsc:false, thirdCateIds, name})`.
- Header: `已选题目：{n}/40 总分：{score}分`. Hard cap 40 (`最多选择40条数据！`), total score summed from
  `baseData.score` of selected ids.
- Hovering an option calls `getDetails(id)` and shows a popover: 正确答案 (letters via `numLetter`), 答案解析
  (`无` when empty), 题目难度 (`1` 简单 / `2` 中等 / else 困难), 题目分数 (`score`).
- Footer 取消 / 保存; saving emits `{value, totalScore}`; empty selection → `已选题目为空，请设置测试题目！`.
- `formatSeconds` is imported but unused here.

#### 2.1.7 Step 5 — `course/tearch/index.vue` (课程老师)

List columns: 序号 / 教师名称 / 教师介绍 / 排序 / 用户端是否显示 / 操作.
- Loads selected teachers via `getTeachers({id: courseId, see:false})`.
- Teacher name cell: avatar `val.photo` (click → `ImageMagnify` dialog), `val.name`.
- 教师介绍: 3-line ellipsis; `el-popover` (placement `bottom-start`) when `introduce.length > 50`.
- 排序: up/down arrows (first row `upforbid`, last row `downforbid`).
- 用户端是否显示: icon `normalIcon`/`forbidIcon` + `显示` / `隐藏`; the 操作 column toggles it inline
  (button text is the inverse: `隐藏`/`显示`).
- 操作: 隐藏/显示 toggle, 删除 (dialog `此操作将该老师移除本课程，是否继续？`).
- Toolbar: `AddButton` text `选择教师` → opens `tearch/add.vue`.
- Picker dialog `选择老师`: search 请输入教师名称 → `getTeacherser` (GET `/us/teachers/page`);
  `el-table` with `type="selection"` `reserve-selection`, `row-key` = `row.id`; columns 教师名称 / 教师手机号 `cellPhone` /
  负责课程数量 `courseAmount`; already-selected rows re-ticked on open and on data change.
  **Max 5 teachers** (`最多可设置5名课程老师!`). Selection copies `obj.introduce = obj.intro`.
- Submit → `baseTeachersSave({ teachers: [{id, isShow}], id: courseId })`.
  Zero selected → `请至少设置一名教师`; none visible → `请至少选择一名在用户端展示的教师`;
  success → toast `恭喜你，操作成功！` + `router.push('/curriculum/index')` (always returns to the list).

#### 2.1.8 `/curriculum/details/:id` → `course/details.vue` (课程详情, read-only)

Header: cover `courseData.data.coverUrl` (382×215); title `cateNames` + status chip
(`1` 待上架 / `2` 已上架 / `3` 已下架 / `4` 已完结); 4 stat cards — 报名人数 `enrollNum人`, 学习人数 `studyNum人`,
退款人数 `refundNum人`, 课程实付金额 `(price/100).toFixed(2)元`; footer row — 课时数量 `cataTotalNum`,
课程创建人 `createrName`, 创建时间 `createTime`, 课程评分 `coureScore` (sic), 课程更新人 `updaterName`, 更新时间 `updateTime`
(dates via `formatTimeOrdinary`). Bottom button 返回 → `/curriculum`.

Tabs (`TableSwitch.vue`, static `[{id:1,name:'课程介绍'},{id:2,name:'课程目录'},{id:3,name:'课程视频'},{id:4,name:'课程题目'}]`):

| Tab | Component | Content |
|---|---|---|
| 课程介绍 | `components/CourseAbout.vue` | 课程分类 `cateNames` / 课程名称 `name` / 售卖模式 `free ? 免费 : 收费` / 课程价格 `price/100元` / 课程下架时间 `purchaseEndTime` / 课程有效期 `validDuration > 99 ? 永久 : {n}月` / 课程介绍 `introduce` / 适学人群 `usePeople` / 授课老师 (swiper, 2 per slide, fields `icon`,`name`,`job`,`introduce`) / 课程详情 `detail` |
| 课程目录 | `components/courseCatalogue.vue` | same chapter/section layout as step 2 but all actions rendered as disabled text (`章排序`, `添加小节`, `删除本章`, `删除本节` with `textForbidden`) |
| 课程视频 | `components/CourseVideo.vue` | 序号 / 小节名称 / 视频名称 / 视频时长 / 免费试看 (switch disabled); filename click → `Preview` |
| 课程题目 | `components/detailTopic.vue` | 序号 / 小节名称 / 题目 / 题目数目 / 题目分数 / 操作; 查看题目 (greyed when `subjectNum === 0`) → `detailwatchTopic.vue` dialog (read-only variant of SetTopic); 删除阶段考试 rendered disabled |

APIs: `getCourseDetail(id)` (`see=1`), `getcourseTeacher(id)` (`see=1`), `getcoursesListData(id)`
(`?see=1&withPractice=0`). `detailTopic.vue` still imports `baseCatalogueSave` and defines a `handleSubmit` that is
never invoked from this page (dead code).

### 2.2 curriculum/type — 课程分类

#### `/curriculum/type` → `type/index.vue`

Tree table (`row-key="id"`, `:tree-props="{children:'children', hasChildren:'hasChildren'}"`,
`:default-expand-all="isExpandAll"` toggled by search/reset).

**Search:** 分类状态 (`searchData.status`, `el-select`, `statusData`: 1 正常 / 0 禁用), 分类名称 (`searchData.name`),
buttons 搜索 / 重置.

**Request** `getCurriculumType({pageSize:10, pageNo:1, ...searchData})` — `GET /cs/categorys/list`.
Response `res.data` is used directly as the tree (no `list`/`total` unwrapping, no pagination UI).

| prop | 中文 header | Notes |
|---|---|---|
| `name` | 分类名称 | min-width 340; renders `name (n)` where n = `children.length` |
| `courseNum` | 课程数量 | min-width 160 |
| `index` | 排序 | min-width 150 |
| `updateTime` | 更新时间 | min-width 220, `formatter=formatTime` |
| `status` | 状态 | min-width 120; `0` → `禁用` + `forbidIcon`, else `正常` + `normalIcon` |
| — | 操作 | `fixed="right"`, min-width 265 |

**Row actions:**

| 中文 | Condition | Effect |
|---|---|---|
| 添加二级分类 (`level===1`) / 添加三级分类 (`level===2`) | by `row.level` | emits `handleAdd(row)` → opens dialog with that row as parent |
| 添加三级分类 (disabled) | `row.level === 3` | rendered as `textForbidden` |
| 编辑 | always | `getDetails(row.id)` → `GET /cs/categorys/{id}` → fills form |
| 禁用 / 启用 | label flips on `row.status` | 禁用 (`status===1`) → confirm dialog with `statusText = row.name`; 启用 → immediate call |
| 删除 | enabled only when `status === 0`; uses `textForbidden` when `status === 1` | `courseNum === 0` → confirm `此操作将永久删除该分类，是否继续？`; else error `该分类下含有课程，无法删除!` |

Status toggle → `editCurriculumStatus({ id, status: row.status == 1 ? 0 : 1 })`
(PUT `/cs/categorys/disableOrEnable`); messages `禁用成功!` / `启用成功!`. Delete → `deleteType(id)`.

**Add/edit dialog** (`components/add.vue`, title 新增课程分类 / 编辑课程分类):

| Field | 中文 label | Control | Validation |
|---|---|---|---|
| (read-only) | 所属一级分类： | static text, shown when `firstLevelData.level === 1` | — |
| (read-only) | 所属二级分类： | static text, shown when `twoLevelData.level === 2` | — |
| `name` | 分类名称： | `el-input` + `{n}/15` counter (15 max) | required `分类名称不能为空！`; `min: 2` → `请输入2-15个字符！` |
| `index` | 排序： | `el-input-number` `:min="1" :max="15"` label `请输入数字，数字越小排名越靠前` | required, `indexValidate` |

Submit: create when `fromData.id === undefined` → `addCurriculumType({name, index: index.toString(), parentId})`
(POST `/cs/categorys/add`; `parentId` is `"0"` for a top-level category) → toast `新增成功!`;
edit → `editCurriculumType({id, name, index: index.toString()})` (PUT `/cs/categorys/update`) → toast `编辑成功!`.
Footer 取消 / 保存.

APIs: `getCurriculumType`, `getDetails`, `addCurriculumType`, `editCurriculumType`, `editCurriculumStatus`, `deleteType`.

### 2.3 curriculum/media — 媒资管理

#### `/curriculum/media` → `media/index.vue`

Two tabs: `已上传` (`name="first"`) / `上传中` (`name="second"`). Toolbar holds an `el-upload`
(`action="#"`, `:multiple="true"`, `:limit="100"`, `:show-file-list="false"`, custom `:http-request`) whose
trigger button reads `上传视频`. Commented-out `批量暂停` / `批量删除` buttons exist but are disabled.

**Search (`components/Search.vue`):** only `视频名称` → `searchData.name` (`el-input`, clearable, prefix icon
`Search` hidden by CSS) + a single 搜索 button (**no reset**).

`searchData = { pageSize: 10, pageNo: 1, sortBy: 'id', isAsc: false }`; `getMedia(searchData)` → `res.data.list` / `res.data.total`.

**已上传 table (`components/TableList.vue`):**

| prop | 中文 header | Notes |
|---|---|---|
| — | 序号 | `type="index"`, width 100 |
| (none) | 视频名称 | renders `ellipsis(filename, 10) + ' .mp4'` |
| `size` | 大小（MB） | `(size/1024/1024).toFixed(2)` |
| `duration` | 视频时长 | `formatSeconds(duration)` |
| `creater` | 上传人 | — |
| `useTimes` | 当前引用次数 | `sortable="custom"` (handler only `console.log`s — **sorting not wired**) |
| `createTime` | 上传时间 | `sortable="custom"`, `formatter=formatTime` |
| — | 操作 | `fixed="right"`; 预览, 删除 |

- 预览 → `Preview` component `getId(id)` + dialog.
- 删除 → disabled (`textForbidden`) when `useTimes > 0`; confirm `此操作将删除该视频，是否继续？` →
  `deleteMedia(id)` → toast `删除成功!`.
- `deleteMediaAll` (batch DELETE `/ms/medias`) is defined in the API layer and **never called**.

**上传中 table (`components/UploadCenter.vue`):** columns 选择(`type="selection"`, handler declared on the
column but Vue ignores it) / 序号 / 视频名称(`name`) / 大小（MB）(`size`) / 状态(`el-progress :percentage="videoUploadPercent"`,
shown only when `videoFlag`) / 操作(`上传` when `isStop`, else `暂停`; `删除` greyed when `status > 0`).
Delete confirm: `此操作将取消上传视频，是否继续？` → emits `deleteUpload`.
Pagination is **client-side**: `itemData = props.baseData.slice(0, 10)`, `total = props.baseData.length`
(recomputed in `onUpdated`). **BUG: `handleSizeChange` / `handleCurrentChange` reference a bare `baseData`
that is not defined in this component → ReferenceError if the pager is used.**

**Upload flow (Tencent VOD `vod-js-sdk-v6`):** on mount a single `TcVod` instance is built with
`getSignature = () => getMediaUpload().then(res => res.data)`.
`httpRequest(file)` → extension check (`mp4` / `mpg` / `vob`, else toast `仅支持上传mp4格式的文件!`) and size
check `< 2048 MB` (toast `上传视频大小不能超过2G!` — **but with `type:'success'`, a bug**) → `tcVod.upload({mediaFile, fileParallelLimit:1, chunkParallelLimit:1})`
pushed into `uploaderG` → `media_progress` maps `info.total === val.size` to `videoUploadPercent = parseInt(percent*100)`
→ `done()` → POST `mediaUpload({ fileId, filename, mediaUrl })` → `getList()`.
Finished rows are spliced out; when the list empties, the `components/Video/index.vue` dialog opens with
`videoNumber`. `handleChange` also filters by MIME type (`video/mp4`, `video/quicktime`).
`continueUpload(row)` restarts a cancelled uploader and adds the pre-pause percentage; `suspendUpload(row)` calls
`uploader.cancel()` and sets `isStop`.

**`/video/:id` → `curriculum/media/video.vue` is a 0-byte file** — the standalone route renders nothing.
`handleProgress` / `handleRemove` / `uploadVideoFileCancel` are empty stubs.

### 2.4 interactive — 互动问答

#### 2.4.1 `/interactive/index` → `interactive/index.vue` (问答管理)

**Search:** 问题状态 (`searchData.status`, `questionsData` 1 已查看 / 0 未查看), 课程名称 (`searchData.courseName`),
提问时间 (`el-date-picker` `datetimerange`, `YYYY-MM-DD HH:mm:ss`, 至) → `beginTime` / `endTime`.
Buttons 搜索 / 重置. Reset also clears `thirdCateId`, `beginTime`, `endTime` and `isSearch`.
Request: `getQuestionPage(searchData)` with `{pageSize:10, pageNo:1, status, courseName, beginTime, endTime}`
→ `res.data.list` / `res.data.total`.

**Table columns (`components/TableList.vue`):**

| prop | 中文 header | Notes |
|---|---|---|
| — | 序号 | width 100 |
| `title` | 问题标题 | min-width 300; `el-popover` (hover, width 300px) showing `问题描述：{description}` when `description` present |
| — | 课程所属章节 | width 350, renders `chapterName-sectionName` |
| `courseName` | 课程名称 | width 350 |
| `categoryName` | 课程分类 | width 350 |
| `userName` | 提问学员昵称 | min-width 150 |
| `answerAmount` | 回答数量 | sortable, min-width 150 |
| `createTime` | 提问时间 | min-width 220, `formatter=formatTime` |
| — | 用户端状态 | `!row.folded ? 显示 : 隐藏` |
| — | 问题状态 | `row.status === 0 ? 未查看 : 已查看` |
| — | 操作 | `fixed="right"`; 查看 / 隐藏 / 显示 |

Row actions: 查看 → `/interactive/details/{id}`; 隐藏 (rendered when `!row.hidden`) → confirm dialog with
`此操作将隐藏该条提问及所属的回答和评价，是否继续隐藏？` → `setQuestionsFolded({id, hidden:true})` → toast `该条问答已隐藏`;
显示 (rendered when `row.hidden`) → immediate `setQuestionsFolded({id, hidden:false})` → toast `该条问答已显示`.
**Inconsistency:** visibility toggles key off `row.hidden` while the 用户端状态 column renders `row.folded`.

#### 2.4.2 `/interactive/details/:id` → `interactive/details.vue` (问题详情)

`questionId = route.params.id`. Loads `getQuestionsDetails(id)` → question object and
`getReplies({ questionId })` → `res.data.list` / `res.data.total` (pagination state `{pageSize:10, pageNo:1, isAsc:false, sortBy:'id'}`).

**`components/BaseInfo.vue` (question header):** avatar `userIcon` + `userName`; `title`; buttons
`我来回复` and `显示`/`隐藏` (label from `baseData.hidden`); `提问时间：{createTime}`; `description`.
Footer list: `课程分类：{categoryName}`, `课程名称：{courseName}`, `课程负责老师：{teacherName}`,
`所属章节：{chapterName}/{sectionName}`, `回答数量：{answerAmount}` (`暂无` when 0), `用户端状态：{hidden ? 隐藏 : 显示}`.
Hide → confirm `此操作将隐藏该条提问及所属的回答和评价，是否继续隐藏？` → `setQuestionsFolded({id, hidden:!hidden})`
→ toast `恭喜你，操作成功！` + refresh detail and list.

**`components/AnswerItem.vue` (answer list, titled `回答列表`):**

| prop | 中文 header | Notes |
|---|---|---|
| — | 序号 | width 100 |
| — | 学员昵称 | `userIcon` img + `userName` |
| — | 回答内容 | width 350, 2-line ellipsis + `el-popover` (top-start) when `content.length > 50` |
| `replyTimes` | 回答数量 | width 150 |
| — | 点赞数量 | width 150; thumb icon (`active` class when `row.liked`) + `likedTimes` |
| `createTime` | 回答时间 | min-width 200, `formatter=formatTime` |
| — | 操作 | `fixed="right"`; 回复 / 隐藏 / 显示 / 查看更多 |

- 回复 → `Reply` dialog → `saveQuestionsReply({ content, answerId: targetReplyId, anonymity:false, questionId: baseData.id, isStudent:false })`; empty → `回复内容不能为空，请输入`.
- 隐藏/显示 → `setAnswersFolded({id, hidden})`; blocked with `上一级回复为隐藏状态，无法显示` when the parent question is hidden; toasts `该条回答已隐藏` / `该条回答已显示`.
- 点赞 → optimistic `liked` flip + `likedTimes ± 1` then `setLiked({id, liked})`.
- 查看更多 → `/interactive/replies?id={answerId}&qId={questionId}`.
- 返回 → `/interactive/index`.

**`components/Reply.vue` (dialog `我来回复`):** single field `content` — `el-input type="textarea"`,
placeholder `请输入您的回复，学员很期待您的回复哦！`, `resize="none"`, `{n}/200` counter, max 200 chars;
footer 取消 / 保存. Exposes `fromData`.

#### 2.4.3 `/interactive/replies` → `interactive/commentDetails.vue` (回答详情)

**The route declares no `:id` parameter.** The page initialises from `route.query.id` (answer id) and
`route.query.qId` (question id) — so it is only reachable via those query params, and the initial
`route.params.id` / `route.params.qId` reads are always `undefined`.
Loads `getAnswersDetails(repliesId)` (`GET /ls/admin/replies/{id}`) → `baseData`, and
`getReplies({ ...searchData, answerId: repliesId })` with `searchData = {pageSize:10, pageNo:1, admin:true}` →
comment list.

**`components/BaseInfoReplie.vue` (answer header):** avatar `userIcon` + `userName`; buttons
`我来评论` and `显示`/`隐藏` (from `baseData.hidden`); `回答时间：{createTime}`; `content`;
like thumb (`baseData.liked` / `likedTimes`) → `setLiked({id, liked})`; `回答数量：{replyTimes}`.
Hide → `setAnswersFolded({id, hidden: !hidden})`, guarded by parent `replyFolded` (`上一级回复为隐藏状态，无法显示`).
Reply/comment submit intends `{content, answerId, anonymity:false, questionId, isStudent:false}` —
**BUG: it calls `getQuestionsReply(parent)`, a function that is neither imported (imports are
`saveQuestionsReply, setAnswersFolded, setLiked`) nor defined → `ReferenceError` on submit.**

**`components/CommentItem.vue` (评论列表):**

| prop | 中文 header | Notes |
|---|---|---|
| — | 学员昵称 | min-width 280; `userIcon` + `userName` + `' 回复 ' + targetUserName` when present |
| — | 评论内容 | width 350, ellipsis + `el-popover` when `content.length > 50` |
| — | 点赞数量 | min-width 120, thumb icon + `likedTimes` → `setLiked` |
| `createTime` | 评论时间 | min-width 200, `formatter=formatTime` |
| — | 操作 | `fixed="right"` width 150; 回复 / 隐藏 / 显示 |

Reply payload: `{ content, answerId: baseData.id, targetReplyId, targetUserId, anonymity:false, questionId, isStudent:false }`
→ `saveQuestionsReply`. Hide/show → `setAnswersFolded({id, hidden})` with the same parent-hidden guard.
返回 → `/interactive/details/{questionId}`.

### 2.5 note — 笔记管理

#### 2.5.1 `/interactive/note` → `note/index.vue`

**Search (`components/Search.vue`):** 状态 (`searchData.hidden`, `showStautsData` 0 显示 / 1 隐藏),
课程名称 (label `课程名称` but binds `searchData.name`; the prop is named `noteName`),
笔记发布时间 (`datetimerange`, `YYYY-MM-DD HH:mm:ss`, 至) → `beginTime` / `endTime`.
Buttons 搜索 / 重置. Request `getNotesPage(searchData)` → `res.data.list` / `res.data.total`.

| prop | 中文 header | Notes |
|---|---|---|
| — | 序号 | width 100 |
| — | 课程名称 | min-width 350, renders `courseName` |
| — | 所属章节 | width 350, renders `chapterName-sectionName` |
| — | 笔记内容 | width 350, ellipsis + `el-popover` when `content.length > 50` |
| `authorName` | 笔记作者 | width 180 |
| `createTime` | 发布时间 | min-width 220, `formatter=formatTime` |
| `usedTimes` | 引用次数 | sortable, min-width 150 |
| — | 点赞次数 | sortable, min-width 150; **renders `answerAmount ?? '0'`, not `likedTimes` — field mismatch** |
| — | 状态 | `!hidden ? 显示 : 隐藏` |
| — | 操作 | `fixed="right"`; 查看 / 隐藏 / 显示 |

隐藏 → confirm `此操作将隐藏该条笔记，是否继续隐藏？` → `setNotesFolded(id)` → `该条笔记已隐藏`;
显示 → `setNotesShow(id)` → `该条笔记已显示`; 查看 → `/interactive/noteDetails/{id}`.
`removeHTMLTag` and `statusData` are imported but unused.

#### 2.5.2 `/interactive/noteDetails/:id` → `note/details.vue`

`getNoteDetails(id)` → `fromData`; `hidden` is normalised to `1`/`0`.
**BUG: it then calls `getCourseOrderData(fromData.value.orderDetailId)` — that function is not defined or
imported anywhere in this file (it exists only in `order/details.vue` and `refund/details.vue`) → `ReferenceError`
as soon as a note loads successfully. This page is effectively broken.**

`components/BaseInfo.vue` — block `笔记课程信息`: `ID编号`=`id`, `课程分类`=`categoryNames`,
`所属章节`=`chapterName/chapterName` (**`chapterName` rendered twice — presumably should be `sectionName`**),
`所选时间`=`formatSeconds(noteMoment)`, `被引用次数`=`usedTimes` (0 default), `是否展示`=`!hidden ? 显示 : 隐藏`.
Block `笔记内容`: `笔记作者`=`authorName`, `作者手机号`=`authorPhone`, `笔记发布时间`=`createTime`,
`引用人信息`=`gathers.toString()`, `笔记内容`=`content`.

`components/Result.vue` — block `审批操作`: `用户端是否展示：` radio group over `showStautsData`
(0 显示 / 1 隐藏) bound to `baseData.hidden`; validation key is `folded` (**mismatched with the bound prop**,
message `审批结果为空，请选择审批结果`). Submit → `hidden === 1 ? setNotesShow(route.params.id) : setNotesFolded(route.params.id)`
then `router.push('/interactive/note')`. **BUG: `msg` is referenced in both success handlers but never declared
→ `ReferenceError` on success.** The 备注 textarea is commented out.

Footer: 返回 → `/interactive/note`; 保存并返回. `Cancel` is imported and `dialogCancelVisible` declared but
never rendered (dead).

### 2.6 order — 订单管理

#### 2.6.1 `/order/index` → `order/index.vue`

**5 hardcoded stat cards (万元)** — `累计订单金额（万元）`=12.56, `待支付金额（万元）`=1.56,
`已关闭金额（万元）`=0.56, `已退款金额（万元）`=1.00, `实收金额（万元）`=9.44. **Literals in the template, no API.**

**Search (`components/Search.vue`):**

| Field (prop) | 中文 label | Control | Options |
|---|---|---|---|
| `searchData.id` | 子订单ID | `el-input type="number"` | — |
| `searchData.status` | 订单状态 | `el-select` | `orderStatusData` |
| `searchData.refundStatus` | 退款状态 | `el-select` | `refundStatusData` |
| `searchData.payChannel` | 支付方式 | `el-select` | `payChannelCodeData` (`weixinPay` 微信 / `aliPay` 支付宝) |
| `searchData.mobile` | 学员手机号 | `el-input type="number"` | — |
| `datePicker` | 下单时间 | `datetimerange`, `YYYY-MM-DD HH:mm:ss`, 至 | → `orderStartTime` / `orderEndTime` |

Buttons 搜索 / 重置. Request `getOrderPage({pageSize, pageNo, ...})` → `res.data.list` / `res.data.total`;
`realPayAmount` and `orderAmount` are divided by 100 and run through `decimalsReplenish`.
Unused leftovers: `datePicker` defaults to `[formatYear(), formatYear()]`, `defaultTime`, `dateReceiveTimeOption`, `store`.

**Table (`components/TableList.vue`, `:default-sort="{prop:'create_time', order:'descending'}"`):**

| prop | 中文 header | Notes |
|---|---|---|
| — | 序号 | width 100 |
| `id` | 子订单ID | min-width 230 |
| `orderId` | 总订单ID | min-width 230 |
| `name` | 学员昵称 | width 150 |
| `mobile` | 学员手机号 | min-width 160 |
| — | 实付金额 | min-width 140; `realPayAmount === '0' ? '免费' : '￥' + realPayAmount` |
| — | 订单金额 | min-width 140; **renders `price === '0' ? '免费' : '￥' + price`, but `order/index.vue` formats `orderAmount` — field mismatch** |
| — | 订单状态 | min-width 120; badge per status (see below) |
| — | 退款状态 | min-width 150; `--` when empty |
| `payChannel` | 支付方式 | min-width 120; `--` when empty |
| `createTime` | 下单时间 | min-width 200, `formatter=formatTime` |
| — | 操作 | `fixed="right"`; 查看 → `/order/details/{id}` |

订单状态 rendering: `1` 未支付 (`forbidIcon`), `2` 已支付 (`normalIcon`), `3` 已关闭 (`accomplishIcon`),
`4` 已完成 (`accomplishIcon`), `5` 已报名 (`normalIcon`), **`6` 已退款 (`normalIcon`) — status 6 is handled in the
view even though it is commented out of `orderStatusData`**.
退款状态 rendering: `undefined`/falsy → `--`; `1` 待审批 (`forbidIcon`), `2` 取消退款 (`accomplishIcon`),
`3` 同意退款 (`normalIcon`), `4` 拒绝退款 (`accomplishIcon`), `5` 退款成功 (`normalIcon`), `6` 退款失败 (`forbidIcon`).

#### 2.6.2 `/order/details/:id` → `order/details.vue`

`getDetails(id)` → `orderInfo.data`; `provide('getList', getList)` so `refund.vue` can refresh the parent.

**`components/detailBaseInfo.vue` — block `订单进度`:**
Top state line: status image from `statusImg(status)` = `statusArr[status-1].img` where `statusArr` points at
`/src/assets/icon-wzf.png`, `icon-yzf.png`, `icon-gb.png`, `icon-ywc.png`, `icon-ybm.png`
(**these files do not exist in `src/assets/` → broken images**), then `fromData.message`, then
`refundStatusArr[refundStatus-1].msg` when `refundStatus` is set
(`1` 待审批, `2` 取消退款, `3` 同意退款, `4` 拒绝退款, `5` 退款成功, `6` 退款失败 — images `icon-dsp/qx/ty/jj/cg/sb.png`, also missing).
`el-steps :active="nodes.length"` `align-center`, one `el-step` per `nodes` entry (`title=name`,
`description=formatTimeOrdinary(time)`, `status = i === 6 ? 'process' : 'success'`).

| Block | Fields (label = source field) |
|---|---|
| ID编号 | 总订单 `orderId`, 子订单ID `id`, 支付流水号 `payOrderNo`, 退款ID `refundApplyId`, 退款流水号 `refundOrderNo` |
| 申请人信息 | 学员名称 `studentName`, 手机号 `mobile`, 退款申请人 `refundProposerName` (+ `（学员）` when it equals `studentName`, else `（管理员）`) |
| 支付/退款方式 | 支付方式 `payChannel`, 退款方式 `refundChannel`, 退款失败原因 `failedReason` (only when `refundStatus == 6`) |
| 申请/审批意见 | 申请退款原因 `refundReason`, 申请退款说明 `refundMessage`, 审批意见 `remark` |

**`components/Result.vue` — block `订单信息`:** `发起退款` button, enabled only when `baseData.canRefund`
(otherwise disabled with inline `background:#ffb9ae`). Course row headers `课程名称` / `课程价格(元)` /
`学习有效期` → `name`, `(price/100).toFixed(2)`, `studyValidTime` (`无` when empty; extra line
`退款课程无法学习` when `refundStatus == 5`). Price block: `子订单总价` `(price/100).toFixed(2)元`, `优惠券` `couponRule` (`无`),
`优惠金额` `(discountAmount/100).toFixed(2)` (`无`), `实付金额` `(realPayAmount/100).toFixed(2)元`.
**BUG: `getorderList()` calls `$emit("getList")` inside `<script setup>` with no `defineEmits` → `ReferenceError`.**

**`components/refund.vue` — dialog `选择退款原因`:** field `退款原因` (`refundReason`) as a vertical
`el-radio-group`; options are the five labels
`由于技术故障引发课程无法学习` / `未使用优惠券` / `个人原因（个人网络原因、计划有变、账号异常等）` /
`课程内容不感兴趣` / `其他` (each has a numeric `value` 1–5, but `:label="item.label"` binds the **Chinese string**,
so the string is what gets submitted). Field `退款说明：` (`questionDesc`, textarea, placeholder 请输入,
`maxlength="100"`, `show-word-limit`). Rules: `退款原因为空，请选择退款原因` / `退款说明为空，请输入退款说明`.
Payload `{ refundReason, questionDesc, applyerType: 2, orderDetailId }` → `refund()` (POST `/ts/refund-apply`)
→ toast `申请成功!`; failure toast uses `res.msg`. Footer 取消 / 保存. `getlist` is the injected parent `getList`.

返回 → `/order/index`. `getCourseOrderData`/`getCourseOrderDetail` are dead (call sites commented out,
`getCourseOrderDetail` never imported).

### 2.7 refund — 退款管理

#### 2.7.1 `/order/refund` → `refund/index.vue`

`getRefundPage(searchData)` → `res.data.list` / `res.data.total`.

**Search (`components/Search.vue`):**

| Field (prop) | 中文 label | Control | Options |
|---|---|---|---|
| `searchData.id` | 退款ID | `el-input type="number"` | — |
| `searchData.refundStatus` | 退款状态 | `el-select` | `refundStatusData` |
| `searchData.orderDetailId` | 子订单号 | `el-input type="number"` | — |
| `searchData.orderId` | 总订单号 | `el-input type="number"` | — |
| `searchData.mobile` | 学员手机号 | `el-input type="number"` | — |
| `datePicker` | 退款申请时间 | `datetimerange`, `YYYY-MM-DD HH:mm:ss`, 至 | → `applyStartTime` / `applyEndTime` |

**Table (`components/TableList.vue`):**

| prop | 中文 header | Notes |
|---|---|---|
| — | 序号 | width 100 |
| `id` | 退款ID | min-width 230 |
| `orderDetailId` | 子订单ID | min-width 230 |
| `orderId` | 总订单ID | min-width 230 |
| — | 退款金额 | width 150; `(refundAmount/100).toFixed(2)` |
| `proposerName` | 申请人 | width 150 |
| `proposerMobile` | 申请人手机号 | min-width 160 |
| — | 状态 | min-width 150; `1` 待审批 (`forbidIcon`), `2` 取消退款 (`accomplishIcon`), `3` 同意退款 (`normalIcon`), `4` 拒绝退款 (`accomplishIcon`), `5` 退款成功 (`normalIcon`), `6` 退款失败 (`forbidIcon`) |
| `createTime` | 申请时间 | min-width 200, `moment` `YYYY.MM.DD HH:mm:ss` |
| — | 处理人 | width 150; `approverName` or `--` |
| — | 处理时间 | min-width 220; `approveTime` or `--` |
| — | 退款时间 | min-width 220; `refundSuccessTime` or `--` |
| — | 操作 | `fixed="right"`; label is `处理` when `status === 1`, else `查看` → `/order/refundDetails/{id}` |

#### 2.7.2 `/order/refundDetails/:id` → `refund/details.vue`

`getDetails(id)` → `fromData.value`. Footer buttons: 返回 (always) → `/order/refund`;
`保存并返回` / `保存并继续`, both rendered only when `fromData.status === 1`.

**`components/BaseInfo.vue` — block `订单信息`:** header `申请原因：{refundReason}` and `退款说明：{refundMessage}`.

| Block | Fields (label = source field) |
|---|---|
| ID编号 | 总订单 `orderId`, 子订单ID `orderDetailId`, 支付流水号 `payOrderNo`, 退款ID `id`, 退款流水号 `refundOrderNo` |
| 申请人信息 | 学员名称 `studentName`, 手机号 `mobile`, 退款申请人 `refundProposerName` |
| 支付/退款方式 | 支付方式 `payChannel`, 退款方式 `refundChannel` |
| 操作时间 | 下单时间 `orderTime`, 支付时间 `paySuccessTime`, 退款申请时间 `createTime`, 退款审批时间 `approveTime` |

Block `课程信息`: headers `课程名称` / `课程价格(元)` / `课程有效期` → `name`, `decimalsReplenish(price/100)`,
`studyValidDuration || '--'` plus a permanently-rendered warning `退款课程无法学习`. Price block:
`子订单总价` `price/100元`, `优惠券` `couponRule` else `未使用优惠券`, `优惠金额` (`0` → `0.00元`, else `discountAmount/100元`),
`实付金额` (`0` → `0.00元`, else `realPayAmount/100元`).

**`components/Result.vue` — block `处理结果`.** When `baseData.status === 1` an approval form renders:

| Field | 中文 label | Control | Validation |
|---|---|---|---|
| `fromData.approveType` | 审批结果： | `el-radio-group` over `resultData` — `1` 同意 / `2` 拒绝 | required → `审批结果为空，请选择审批结果` |
| `fromData.approveOpinion` | 审批意见： | textarea, max 100 + counter; **rendered only when `approveType === 2` (拒绝)** | required → `审批意见为空，请输入审批意见` |
| `fromData.remark` | 备注： | textarea, max 100 + counter | — |

Otherwise (read-only): `审批结果：` = `无` (`status === 2`), `同意退款` (`status` 3/5/6), `拒绝退款`
(`refundStatus === 4`); `审批意见：` `approveOpinion` else `无` (shown when `approveResult !== 1`); `备注：` `remark` else `无`.

Submit → `refundApproval({ ...fromData, id: route.params.id })` (PUT `/ts/refund-apply/approval`) →
toast `恭喜你，操作成功！` → `getNextOrder()` → `getNextNoApproval()`:
if `res.data.id` → `emit('getOrderId', id)` (parent re-navigates to that refund detail), else `emit('setDispose')`
(opens `Dispose.vue`). Navigation: `str === 'getback'` → `/order/refund`, else → `/order/refundDetails/{refundId}`.
**BUG: `refundId` is never assigned (always `null`) and the navigation runs without awaiting the approval chain,
so 保存并继续 can land on `/order/refundDetails/null`.**

**`components/Dispose.vue`** — dialog: icon `Check-Circle-Fill@2x.svg?component`, text
`恭喜您，已经完成了所有待审批退款订单的审批！` / `请返回退款审批页面吧！`, single button `我知道了` → `/order/refund`.

`getCourseOrderData` is defined but its only call site is commented out.

### 2.8 marketing — 营销中心 / 优惠券管理

#### 2.8.1 `/marketing/index` → `marketing/index.vue`

Toolbar: `AddButton` text `新增优惠券` → `/marketing/add/null`.
`getMarketPage(searchData)` then **each row is decorated client-side with `rule = formatRule(row)`** before
rendering. Response `res.data.list` / `res.data.total`.

**Search (`components/Search.vue`):** 优惠券类型 (`searchData.type`, `couponsTypeData`), 优惠券状态
(`searchData.status`, `couponsStatusData`), 优惠券名称 (`searchData.name`). Buttons 搜索 / 重置.

**Table (`components/TableList.vue`):**

| prop | 中文 header | Notes |
|---|---|---|
| — | 序号 | width 100 |
| `name` | 优惠券名称 | min-width 200, 2-line ellipsis |
| `rule` | 优惠券规则 | min-width 320 — **computed locally by `formatRule`, not a backend field** |
| — | 使用范围 | min-width 150; `specific ? 指定课程分类 : 全部课程分类` |
| `obtainWay` | 推广方式 | min-width 150; `1` 手动领取, else 指定发放 |
| `totalNum` | 使用/领取/发放 | min-width 180; renders `usedNum / issueNum / totalNum` |
| `createTime` | 创建时间 | min-width 220, `formatter=formatTime` |
| — | 领用期限 | min-width 220; two lines `issueBeginTime` / `issueEndTime`, else `--` |
| — | 使用期限 | min-width 220; `termDays` → `领券起{termDays}天有效`; else `termBeginTime` / `termEndTime`; else `--` |
| — | 状态 | min-width 120; `1` 待发放, `2` 未开始, `3` 进行中, `4` 已结束, `5` 已暂停 |
| — | 操作 | `fixed="right"`, min-width 255 |

**Row actions** (each guards itself and returns early when the status doesn't match):

| 中文 | Condition | Effect |
|---|---|---|
| 查看 | `status !== 1` | `/marketing/details/{id}` |
| 编辑 | `status === 1` | `/marketing/add/{id}` |
| 发放 | `status === 1 \|\| 5` | opens `Grant` dialog with the row as `grantData` |
| 暂停 | `v-else`, enabled only when `status === 2 \|\| 3` | `configStopGrant(id)` (PUT `/prs/coupons/{id}/pause`) → `恭喜你，操作成功！`; on error → `操作失败！` |
| 查看兑换码 | enabled only when `obtainWay === 2` | opens `RedeemLook` dialog and calls its exposed `getList(couponId)` |
| 删除 | enabled only when `status === 1` | confirm `此操作将永久删除该优惠券，是否继续？` → `deleteMarket(id)` → `删除成功!` |

Pagination identical to other modules (`total > 10`, sizes `[10,20,30,40]`).
The commented-out block in `handleLookOpen` shows an abandoned Excel download (`codeDownload` → Blob →
`优惠券兑换码.xls`).

#### 2.8.2 `/marketing/add/:id` → `marketing/add.vue` + `components/BaseInfo.vue`

Host page renders `BaseInfo` plus buttons 取消 (→ `/marketing/index`), `保存并返回` (`'getback'`),
`保存并继续`. A `watchEffect` bumps `keyTime` whenever the path is `/marketing/add/null`, forcing a full
re-render after 保存并继续 so stale form data is discarded.
Note: `add.vue` imports `getDetails` from `@/api/curriculum` — unused leftover.

**Form (`BaseInfo.vue`, label-width 130):**

| Field (prop) | 中文 label | Control | Notes / validation |
|---|---|---|---|
| `name` | 优惠券名称： | `el-input`, `{n}/20` counter, forbids space (`channelInputKeyCode`) | required `优惠券名称为空，请输入优惠券名称`; `min: 2` → `请输入4-20个字符` |
| `rangeType` | 使用范围： | `el-radio-group` over `couponsScopeData` (`0` 不限定 / `1` 指定课程分类) | required `适用范围为空，请设置使用范围` |
| `cateIds` | (blank label) | `el-cascader` **multiple**, `collapse-tags`, `filterable`; shown only when `rangeType === 1` | required `请选择课程分类`. Options come from `catchDataesStore.getCategoryTree` (localStorage `categoryTree`), **not** from an API |
| `type` | 优惠券类型： | `el-radio-group` over `couponsTypeData` (`1` 每满减 / `4` 满减 / `2` 折扣 / `3` 无门槛) | required `优惠券类型为空，请设置优惠券类型`; changing type clears all amount fields |
| `amountCondition` | (prefix `每满` for type 1, else `满`) | number input + `元`; shown when `type !== 3` | `validatorAmountCondition` → `满减金额为空，请输入满减金额` + `amountConditionValid` |
| `discountAmount` | (prefix `减`) | number input + `元`; shown when `type` ∈ {1,3,4} | `validatorAmountCon` → `无门槛金额为空，请输入无门槛金额` (type 3) / `discountAmountValid` vs threshold |
| `discountRate` | (prefix `打`) | number input + `折`; shown when `type === 2` | `validatorDiscountRate` |
| `maxDiscountAmount` | (prefix `最高减`) | number input + `元`; shown when `type` ∉ {3,4} | `validatorMaxAmount`; for type 2 uses `discountRateValid(amountCondition - amountCondition * discountRate/10)` |
| `obtainWay` | 推广方式： | `el-radio-group` over `couponsWayData` (`1` 手动领取 / `2` 指定发放) | required `推广方式为空，请设置推广方式` |
| `totalNum` | 发放数量： | input + `张`, digits only (`inputNum`) | `validatorTotalNum`: `发放数量为空，请设置发放数量`, `发放数量需大于限领数量`, `请输入1～5000的整数` |
| `perNum` | 每人限领： | input + `张`, digits only | `validatorPerNum`: `每人限领数量为空，请设置每人限领数量`, `请输入大于0，小于11的正整`, `限量数量不能大于发放数量` |

- Money/rate inputs round via a `watch(fromData)`: `discountAmount < 10000` → `parseInt(v*100)/100`,
  `maxDiscountAmount` likewise, `discountRate` → `parseInt(v*10)/10`.
- `领用期限` / `使用期限` date pickers are **commented out in the form** with the note
  `此功能放在了发放弹出层里` — they live in the Grant dialog instead.
- `getTypeAll` is imported but unused; `typeData` is filled from localStorage as above.

**Edit-mode mapping** (`getDetails(id)` — PUT/POST target `/prs/coupons/{id}`):
destructures `{discountType, discountValue, maxDiscountAmount, termDays, thresholdAmount, userLimit, ...data}`,
sets `perNum = userLimit`, `rangeType = scopes ? 1 : 0`, rebuilds `cateIds` as `[c1.id, c2.id, c3.id]` triples by
walking `categoryMap` (`c3 = map[s.id]`, `c2 = map[c3.parentId]`, `c1 = map[c2.parentId]`), `type = discountType`,
`amountCondition = thresholdAmount/100`, `maxDiscountAmount = maxDiscountAmount/100`, and then
`discountRate = discountValue/10` (type 2) or `discountAmount = discountValue/100`.

**Submit payload** (`saveMarket` when no `id`, else `updateCoupon`):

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
Success → `恭喜你，操作成功！`; `'getback'` → `/marketing/index`, else → `/marketing/add/null`.
Failure toast reads `res.data.msg`.

#### 2.8.3 `/marketing/details/:id` → `marketing/details.vue`

Read-only. Loads `getDetails(id)`, then `res.data.rule = formatRule(res.data)`.
Block `优惠券基本信息`: 优惠券名称 `name`; 使用范围 — `不限定范围` when `!scopes`, else each `scopes[].name` as a chip;
优惠券类型 `rule`; 领用期限 `issueBeginTime -- issueEndTime`; 使用期限 `termBeginTime -- termEndTime`, else
`{termDays}天`. Block `优惠券推广方式`: 推广方式 `obtainWay` (`1` 手动领取 / `2` 指定发放);
发放数量 `{totalNum}张`; 每人限领 `{userLimit}张`. Button 返回 → `/marketing`.

#### 2.8.4 `components/Grant.vue` — dialog `设置领用/使用期限` (发放)

| Field (prop) | 中文 label | Control | Validation |
|---|---|---|---|
| `grantWay` | 发放方式： | radio over `grantTypeData` (`1` 立刻发放 / `2` 定时发放) | required `发放方式为空，请选择发放方式` |
| `endTime` | 领用期限： | `el-date-picker type="datetime"`, placeholder 请设置结束时间; shown when `grantWay === 1` | `validatorImmediatelyEndTime`: `领用期限为空，请设置领用期限`, `领用期限需晚于当前时间`, `领用结束时间需等于/早于使用结束时间` |
| `dateReceivePicker` | 领用期限： | `datetimerange`, placeholders 请设置开始日期 / 请设置结束日期; shown when `grantWay === 2` | array rule: `领用期限为空，请设置领用期限`, `请选择开始日期`, `validatorEndTime` (`领用期限需晚于当前时间`, `领用开始时间需等于/早于使用开始时间`, `领用结束时间需等于/早于使用结束时间`, `领用结束时间需晚于领用开始时间`) |
| `deadlineType` | 使用期限方式： | radio over `grantDeadlineData` (`1` 固定天数 / `2` 固定时间段`), `:disabled="fromData.granted"` | required `使用期限为空，请设置使用期限` |
| `termValidity` | 使用期限： | number input + `天`; shown when `deadlineType === 1` | `validatorTermValidity`: `使用期限为空，请设置使用期限`, `请输入1-99的整数` |
| `dateUsePicker` | 使用期限： | `datetimerange`; shown when `deadlineType === 2`; disabled until the 领用期限 is set | array rule + `validatorTermEndTime` |

`watch("formData")` swaps the active rule set per `grantWay` / `deadlineType` (`validateField` / `clearValidate`).
`grantWay === 2` with `deadlineType === 1` references an undefined `forms` variable → **ReferenceError in that
one combination**.

**Submit payload** → `configGrant` (PUT `/prs/coupons/{id}/issue`):
`{ id: grantData.id, issueEndTime }` (立刻发放) or `{ id, issueBeginTime: dateReceivePicker[0], issueEndTime: dateReceivePicker[1] }`
(定时发放), plus `termDays: Number(termValidity)` (固定天数) or `termBeginTime` / `termEndTime` (固定时间段).
Success → `恭喜你，操作成功！`; `emit('getList')` fires **outside** the validation branch (always).
Footer 取消 / 保存.

#### 2.8.5 `components/RedeemLook.vue` — dialog `查看优惠券兑换码`

Tabs over `redeemTypeData` (`1` 未兑换 / `2` 已兑换) with `:name="index"` (0-based);
`handleClick` maps index `'0'` → `status: 1`, else `status: 2`.
Code list renders one `<li>` per `item.code`. `getCodePage({ pageSize: 20, pageNo: 1, status, couponId })`
→ `res.data.list` / `res.data.total`; pagination `page-sizes="[20, 40, 60, 80]"`.
Empty state → `EmptyPage`. Footer `我知道了`. Exposes `getList`.

### 2.9 title — 题目管理

#### 2.9.1 `/title/index` → `title/index.vue`

Toolbar: `AddButton` text `新增题目` → `/title/add/null`, plus a filter row:
`全选` checkbox (`checkAll` / `isIndeterminate`), a checkbox group over `titleTypeData` labels
(`单选题` / `多选题` / `不定向选择` / `判断题`) and `仅看我录入的` (`ownChecked`).

**List request** `getSubjectPage`: `getList()` destructures `subjectTypes` out of `searchData` and re-sends it
as **`types`**:

```
{ pageSize: 10, pageNo: 1, sortBy: 'update_time', isAsc: false,
  difficulty, keyword, cateIds, types, own }
```
- `types` is built by mapping the **Chinese labels** back to numbers 1–4 and joining with `,`
  (`searchData.subjectTypes = types.join(",")`).
- `cateIds` (`searchData.cateIds`) comes from `Search`'s `getTypeData`: third-level ids, falling back to the
  first-level id when the picked path has no `[2]`, joined with `,`.
- `own` is the `仅看我录入的` boolean.
Response `res.data.list` / `res.data.total`.

**Search (`components/Search.vue`):** 题目分类 (`el-cascader` multiple, `getTypeAll({admin:true})`),
难易程度 (`searchData.difficulty`, `difficultyData`), 题目名称 (`searchData.keyword`). Buttons 搜索 / 重置.
`handleSearch` coerces `difficulty` to Number. The component exposes `typeData` so the parent can clear it.

**Table (`components/TableList.vue`):**

| prop | 中文 header | Notes |
|---|---|---|
| — | 序号 | width 100 |
| `name` | 题目名称 | min-width 300; rendered with **`v-html`**, 2-line ellipsis, clickable → opens `titledRawer`; gets class `fouse` when it is the open drawer's id |
| `categories` | 所属分类 | width 290; array, one line each (15-char ellipsis) |
| — | 类型 | min-width 150; `1` 单选题, `2` 多选题, `3` **不定向选择题**, `4` 判断题 |
| — | 难易程度 | min-width 150; `difficultArr[i-1]` = 简单 / 中等 / 困难 |
| `score` | 分值 | min-width 120 |
| `useTimes` | 引用次数 | sortable, min-width 150 |
| `answerTimes` | 作答次数 | sortable, min-width 150 |
| `updater` | 更新人 | min-width 150 |
| `updateTime` | 更新时间 | sortable, min-width 220, `formatter=formatTime` |
| — | 操作 | `fixed="right"`; 查看 / 编辑 / 删除 |

Actions: 查看 → `/title/detail/{id}`; 编辑 → `/title/add/{id}`; 删除 → blocked with
`当前题目已被引用，无法删除!` when `useTimes > 0`, else confirm `此操作将永久删除该题目，是否继续？` →
`deleteTitle(id)` → `删除成功!`. `handleChck` (→ `/title/details/{id}`) is **dead code**.
Clicking the title name opens `components/titledRawer.vue`.

**`components/titledRawer.vue`** — `el-drawer` title `题目信息`: question `name` (`v-html`); options list with
`statusWord(index+1)` (A–J); `正确答案：` — for `type === 4` renders `正确` when `answers[0] === 1` else `错误`,
otherwise letters; `答案解析：` (`analysis === '' ? '暂无' : analysis`); drawer footer lists
`cates[].firstCateName/secondCateName/thirdCateName`.

#### 2.9.2 `/title/add/:id` → `title/add.vue` (1070 lines) + `/title/details/:id` → `title/details.vue` (STUB)

**`title/details.vue` is an 8-line stub** (empty `<template>`, empty `<script setup>`) → route `titleDetails`
(题目编辑) is dead. The live editor is `add.vue`; the read-only view is `detail.vue`.

**`title/add.vue` form:**

| Field (prop) | 中文 label | Control | Validation |
|---|---|---|---|
| `cateIds` | 所属题目分类： | `el-cascader` (clearable, `getTypeAll({admin:true})`) | required `所属题目分类为空，请选择所属题目分类` |
| `courseIds` | 所属课程： | `el-select` `filterable`, options `getCoursesAll(thirdIds)` | — |
| `type` | 题目类型： | radio over `titleTypeData` with **`:label="index + 1"`** → 1 单选题 / 2 多选题 / 3 不定向选择 / 4 判断题 | required `题目类型为空，请设置题目类型`; change clears `answer` and all option checkboxes |
| `difficulty` | 难易程度： | radio over `difficultyData` with `:label="index + 1"` → 1 简单 / 2 中等 / 3 困难 | required `难易程度为空，请设置难易程度` |
| `score` | 分值： | `el-input-number` `:min="0" :max="50"` | `isPositiveInteger` (blur + change) |
| `name` | 题目名称： | `el-input type="textarea"`, placeholder `请输入，最多可添加200个字`, `{n}/200` | `validateName`: `题目名称为空…` / `题目名称需输入5-200个字` / uniqueness via `checkName` → `该题目已存在` |
| `radioanswer` | 正确答案： | radio over `titleAnswerData` with `:label="index + 1"` → 1 正确 / 0 错误; **only for `type === 4`** | required `正确答案为空，请设置正确答案` |
| `optionA`…`optionD` | 选项A … 选项D | `el-input type="textarea"` per row (rows built from a local `list` of 4 objects `{value, name:'A'…'D', checked, content, numVal, prop:'optionA'…}`), `{n}/200` each; rendered only for `type` ∈ {1,2,3} | `validateOption`: `选项内容为空，请输入选项内容`, `选项内容需输入1-200个字`, duplicate → `选项重复，请重新输入` |
| per-option 正确 | 正确 | `el-checkbox` for `type` 2/3 (`@change="handleCheck"`), `el-radio` bound to a shared `radio` for `type` 1 | — |
| `analysis` | 答案解析： | textarea, placeholder `请输入，最多可添加300个字`, `{n}/300` | `validateAnalysis`: `答案解析为空，请输入答案解析`, `答案解析需输入5-300个字` |

- The `Tinymce` rich-text editors for 题目名称 / 选项 / 答案解析 are **commented out** with the note
  `由于此组件不满足设计需求，因此先暂时停用此组件，放在二期` — plain textareas are used instead.
- **Submit payload** (`addSubject` when no `id`, else `editSubject`):
  `{ analysis, answer: (type === 1 ? options : answer).join(","), cateIds, courseIds, difficulty, name, score, type, options, id }`
  where `options = [optionA, optionB, optionC, optionD]` and for `type === 4` `options` is set to `null` and
  `answer = [radioanswer]`. Empty `analysis` is normalised to `null`.
  Client-side guards before submit: `题目为空，请设置题目`, `选项内容为空，请输入选项内容`,
  `正确答案为空，请设置正确答案`, `请至少设置两个答案` (type 2 with < 2 answers).
- Buttons: 取消 → `/title/index`; `保存并返回` (`'getback'`); `保存并继续` (resets the form, clears options/answers,
  sets `isClear`, then pushes `/title/add/null`). A `watchEffect` keyed on the path `/title/details/null`
  (**note the mismatched path**) bumps `keyTime` for a forced remount.
- Edit-mode load: `res.data.answer.split(",").map(Number)`; `optionA..D = options[0..3]` for `type !== 4`;
  `radio = answer[0]` for type 1; `radioanswer = answer[0]` for type 4; checkbox state rehydrated for types 2/3;
  `cateIds = [cateId1, cateId2, cateId3]`; then `getCourse([cateId3])` and `courseIds` restored.
- `getName` / `getNswers` / `getAnalysis` / `getFlag` / `getCheckName` exist only to serve the disabled Tinymce
  component (mostly dead). `checkBoxData` / `options` are reassigned with `=` despite being `reactive`/`const`
  (legacy anti-pattern).

#### 2.9.3 `/title/detail/:id` → `title/detail.vue` (题目详情, read-only)

Loads `getDetails(id)`; `answers = res.data.answer.split(',').map(Number)`.
`题目信息`: for `type < 4` renders `name` (`v-html`) then options A–D (`v-html`); for `type === 4` only `name`.
`题目统计` table (plain HTML table):

| Row | Cells (中文 label = field/lookup) |
|---|---|
| 1 | 题目类型 (1 单选题 / 2 多选题 / 3 不定项选择题 / 4 判断题), 难易程度 (1 简单 / 2 中等 / 3 困难), 正确答案 (letters A–D from `answers[]`; type 4 → `正确` when `answers[0] === 1`, `错误` when `2`), 分值 (`{score}分`) |
| 2 | 引用次数 `useTimes \|\| 0`, 作答次数 `answerTimes \|\| 0`, 正确率 (`correctTimes === 0 ? '0%' : round(correctTimes*100/answerTimes)`), 更新人 `updater` |
| 3 | 所属分类 `categories` joined by `/`, 更新时间 `updateTime` |
| 4 | 题目解析 `analysis` (or `暂无解析`) |

Multi-select answers are rendered by testing `answers[i] === n` for i in 0..3 — a clunky but functional mapping.
Button 返回 → `/title`.

### 2.10 userlist — 用户管理

All three sub-modules share a page/`Search`/`TableList`(+dialog) structure, `pageSize: 10` / `pageNo: 1`
pagination, `:page-sizes="[10,20,30,40]"`, and a pager rendered when `total >= 10` (**note: `>= 10`, whereas other
modules use `> 10`**). All three support Esc-to-close via `@keydown="handleEsc"` (`keyCode === 27`) on the table
wrapper. Status toggling is identical everywhere: 禁用 opens the `Status` confirm dialog
(`此操作将禁用 {name}，是否继续？`, buttons 再想想 / 确认禁用) then `usersStatus({ id, status: status == 0 ? 1 : 0 })`
→ toast `禁用成功!` / `启用成功!`; 启用 acts immediately without a dialog.

#### 2.10.1 `/user/index` → `userlist/student/` (学员管理)

**Search:** 学员状态 (`searchData.status`, `statusData` 1 正常 / 0 禁用), 学员昵称 (`searchData.name`),
学员手机号 (`searchData.phone`). Buttons 搜索 / 重置.
List: `getStudents(searchData)` (GET `/us/students/page`) → `res.data.list` / `res.data.total`.

| prop | 中文 header | Notes |
|---|---|---|
| — | 序号 | width 100 |
| — | 学员昵称 | min-width 240; avatar `icon` (click → `ImageMagnify`) + `name` |
| `cellPhone` | 学员手机号 | min-width 160 |
| — | 性别 | `gender == 0 ? '男' : '女'` |
| `courseAmount` | 购课/报名数量 | sortable, min-width 180 |
| `createTime` | 注册时间 | min-width 220, `formatter=formatTime` |
| — | 状态 | `0` → 禁用 (`forbidIcon`), else 正常 (`normalIcon`) |
| — | 操作 | `fixed="right"`, width 190 |

Actions: 编辑 (greyed when `status === 0`) → `emit('handleEdit', row.id)` → parent `getDetailData` →
`queryUserById(id)` → `fromData` + `add.value.photoImg = res.data.photo`, dialog title `编辑学员信息`;
禁用/启用; 重置密码 (greyed when `status === 0`) → `resetpassword` dialog
(`请确认，是否重置 {studentsName} 的密码？` / `重置后，初始密码为 123456 ，请通知学员尽快修改密码`) →
`pwdReset(id)` (PUT `/us/users/{id}/password/default`) → `密码重置成功!`.

Edit dialog (`components/edit.vue`, title 编辑学员信息):

| Field | 中文 label | Validation |
|---|---|---|
| `name` | 学员昵称： | `validatestudents` (`学员名称为空，请输入学员名称`) + `min: 2` → `请至少输入2个字符`; counter `{n}/20` using `validateLength` (all chars count 1) |
| `cellPhone` | 学员手机号： | `validatestudentsPhone` (`学员手机号为空，请输入学员手机号` / `学员手机号格式错误，请重新输入`) |
| `gender` | 性别： | required `请选择性别`; radios over `sexData` with **`:label="index"`** → submits `0` (男) / `1` (女), which **conflicts with `sexData`'s own values 1/2** |

Submit → `editUser({ ...fromData, type: 2 })` → toast `编辑成功!`.

**BUG:** `student/index.vue` renders `<CreateSuccee>` and `dialogSucceeVisible` but never imports `CreateSuccee`
→ unresolved-component warning (the teacher module has the equivalent `addSuccee.vue`).

#### 2.10.2 `/user/teacher` → `userlist/teacher/` (教师管理)

**Search:** 教师状态 (`statusData`), 教师名称 (`name`), 教师手机号 (`phone`).
Toolbar `AddButton` text `新增教师` → dialog title `新增教师账号`; editing sets title `编辑教师信息` and loads
`queryUserById(id)`.
List: `getTeacherser(searchData)` (GET `/us/teachers/page`) → `res.data.list` / `res.data.total`.

| prop | 中文 header | Notes |
|---|---|---|
| — | 序号 | width 100 |
| — | 教师名称 | min-width 240; avatar `photo` (click → `ImageMagnify`) + `name` |
| `cellPhone` | 教师手机号 | min-width 160 |
| — | 岗位 | min-width 215, 2-line ellipsis, renders `job` |
| — | 教师介绍 | min-width 350; `el-popover` when `intro.length > 50`, else plain `intro` |
| `courseAmount` | 负责课程数量 | min-width 150 |
| `examQuestionAmount` | 出题数量 | min-width 150 |
| `createTime` | 注册时间 | min-width 220, `formatter=formatTime` |
| — | 状态 | `0` 禁用 / else 正常 |
| — | 操作 | `fixed="right"`, width 190 |

Actions: 编辑 / 禁用·启用 / 重置密码 (`ResetPwd` component with `teachName`, `pwdReset`) — same APIs as students.

Create/edit dialog (`components/add.vue`):

| Field | 中文 label | Control | Validation |
|---|---|---|---|
| `name` | 教师名称： | input + `{n}/20` | `validateContacts` (`教师名称为空，请输入教师名称` / `教师名称格式错误，请输入中、英文`) + `min: 2` |
| `photo` | 教师形象照： | `UploadImage` (`isCourse=false`), events `getFlag`/`getCoverUrl`/`setUplad` | `validateUpload` → `形象照为空，请上传形象照` |
| `cellPhone` | 教师手机号： | input, `@blur` → `checkPhone({ cellPhone, type: 1 })` | `validatePhone` (`教师手机号为空…` / `教师手机号格式错误，请重新输入`) + a 300 ms-delayed duplicate check → `教师手机号已存在，请重新输入` |
| `job` | 岗位： | input + `{n}/20` | `validateContent` (`岗位为空，请输入岗位名称` / `岗位名称格式错误，请输入中英文、数字`) + `min: 2` |
| `intro` | 教师介绍： | textarea + `{n}/200` | required `教师介绍为空，请输入教师介绍`; `min: 10` → `请至少输入10个字` |

**Submit payload:** `{ ...fromData, photo, type: 3, roleId: 3 }`.
**BUG: the save branch calls `addTeacher(params)` / `editTeacher(params)`, neither of which is imported or defined
anywhere in the codebase (the file imports `editUser, saveUser` from `@/api/user` and never uses them) →
`ReferenceError` on every teacher create/edit.** Intended calls are presumably `saveUser` / `editUser`.
Success messages: `新增成功!` / `教师账号信息修改成功!`.

`components/addSuccee.vue` (dialog): success icon (`Check-Circle-Fill@2x.svg?component`),
`恭喜您，{name} 的账号创建成功！`, `教师手机号：{cellPhone}`,
`注：请通知教师登录账号后，尽快修改密码，并完善个人信息`, button `我知道了`.

#### 2.10.3 `/user/users` → `userlist/user/` (后台用户管理)

**Search:** 后台用户状态 (`statusData`), 后台用户名称 (`name`), 后台用户手机号 (`phone`).
Toolbar `AddButton` text `新增后台用户`; dialog titles `新增后台用户账号信息` / `编辑后台用户账号信息`.
List: `getStaffs(searchData)` (GET `/us/staffs/page`) → `res.data.list` / `res.data.total`.

| prop | 中文 header | Notes |
|---|---|---|
| — | 序号 | width 100 |
| — | 后台用户名称 | min-width 240; avatar `icon` (click → `ImageMagnify`) + `name` |
| `cellPhone` | 后台用户手机号 | min-width 160 |
| `roleName` | 角色 | min-width 150 |
| `createTime` | 注册时间 | min-width 220, `formatter=formatTime` |
| — | 状态 | `0` 禁用 / else 正常 |
| — | 操作 | `fixed="right"`, min-width 190 |

Actions: 编辑 / 禁用·启用 / 重置密码. The 删除 action exists in the template but is **commented out**.

Create/edit dialog (`components/add.vue`):

| Field | 中文 label | Control | Validation |
|---|---|---|---|
| `name` | 后台用户名称： | input, `maxlength="20"`, `{n}/20` counter (`validateLength`) | `validateuser` (`后台用户名称为空，请输入后台用户名称` — note the format check is commented out) + `min: 2` |
| `cellPhone` | 后台用户手机号： | input, `@blur` → `checkPhone({ cellPhone, type: 2 })` | `validateuserPhone` (`后台用户手机号为空…` / `后台用户手机号格式错误，请重新输入`) + 300 ms-delayed duplicate check → `后台用户手机号已存在，请重新输入` |
| `roleId` | 选择角色： | `el-select` width 371, clearable; options `getRoleList()` → GET `/as/roles`, item shape `{ id, name }` | required → `选择角色为空，请选择角色` |

- Submit payload `{ ...fromData, type: 1 }`; create when `fromData.id === undefined` → `saveUser` →
  `新增成功!` + `emit('handleSuccee')` + `emit('getParams', params)`; edit → `editUser` → `编辑成功!`.
- **BUG: the template binds `@change="roleChange"` on the role select, but `roleChange` is never defined.**

`components/addSuccess.vue` (dialog): `恭喜您，{name} 的账号创建成功！`, `后台用户手机号：{cellPhone}`,
`注：请通知后台用户登录账号后，尽快修改密码，并完善个人信息`, `我知道了`.
`components/resetpassword.vue`: `请确认，是否重置 {userName} 的密码？` / `重置后，初始密码为 123456 ，请通知用户尽快修改密码`.

### 2.11 main — 工作台 dashboard

#### `/main/index` → `main/index.vue`

Two-column layout. **Left column:**

**今日数据** (refresh icon `btn-shx.png` + `更新时间：{nowtime}` where `nowtime` is the *previous* whole hour,
e.g. `2026.10.12 13:00:00`; "refresh" only recomputes that string). Data from `getToday()` → GET `/ds/data/today`,
`res.data`:

| 中文 label | field | unit | icon |
|---|---|---|---|
| 今日访问量 | `visits` | 万 | `Visits.png` |
| 今日订单金额 | `orderAmount` | 万 | `todayordermoney.png` |
| 今日订单笔数 | `orderNum` | 笔 | `todayorders.png` |
| 今日新增学员 | `stuNewNum` | 人 | `todaynewstudent.png` |

**数据看板（近15天）** — 4 tabs, each rendering a self-fetching ECharts component. Every chart calls
`getGrantInfo({ types })` → GET `/ds/data/board` and reads `res.data.series[]`, `res.data.xaxis[]`,
`res.data.yaxis[]` (each `yaxis` entry carries `type`, `min`, `max`, `average`, `interval`; each `series` carries
`name` and `data`). All four use a dual y-axis, a `markLine` at `yaxis.average`, and a custom HTML tooltip that
prints the value plus 峰值 (max) / 谷值 (min) taken from `series.max` / `series.min`.

| Tab (`name`) | 中文 tab | Component | `types` | `legendData` (中文 series) | Series types / axis index |
|---|---|---|---|---|---|
| 1 | 核心指标 | `coreChart.vue` | `'2,3,4,1'` | 访问量, 订单金额, 订单笔数, 新增学员 | 订单金额 `bar` (yAxis 0), 订单笔数 `line` (1), 新增学员 `line` (1), 访问量 `bar` (1); default selected = 订单金额 + 订单笔数 |
| 2 | 交易统计 | `flowStatistics.vue` | `'2,3,5'` | 订单金额, 订单笔数, 客单价 | 订单金额 `bar`, 客单价 `bar`, 订单笔数 `line`; y-axis names 金额（元） / 笔数（笔）; tooltip units 元/笔/元 |
| 3 | 用户统计 | `userStatistics.vue` | `'6,4,7'` | 学员总数, 新增学员, 日活跃用户数 | 日活跃用户数 `bar`, 学员总数 `bar`, 新增学员 `line`; tooltip units 人/人/个 |
| 4 | 流量统计 | `tranSaction.vue` | `'8,9'` | 访客数, 购买量 | 访客数 `bar` (yAxis 0), 购买量 `line` (1); y-axis names 访客数（人） / 购买量（笔） |

`coreChart` / `flowStatistics` / `userStatistics` implement a "at most 2 selected series" legend rule with a
special case making 访问量 and 订单金额 mutually exclusive; `tranSaction` has no such logic.
All four contain `import { get } from "lodash"` — **`lodash` is not declared in `package.json`** (relies on a
transitive hoist; a rebuild should replace it with `lodash-es` or a plain accessor).

**top10榜单** — `TableSwitch.vue` tabs `上周热门课程TOP10` (id 1) / `上周热销课程TOP10` (id 2) → `popularCourses.vue`.
Data `getTop10()` → GET `/ds/data/top10` → `res.data.hot` / `res.data.hotSales`.

| prop | 中文 header | Notes |
|---|---|---|
| — | 排名 | `type="index"` column rendering `row.rankImg` — **10 rank images are hardcoded base64 data URIs inside the component** |
| `category` | 课程分类 | min-width 220, `show-overflow-tooltip` |
| `name` | 课程名称 | min-width 250, `show-overflow-tooltip` |
| `newStuNum` | 新增学员（人） | min-width 122, centered |
| `orderAmount` | 课程金额（元） | min-width 125; `(orderAmount/100).toFixed(2)` |

**Right column (all hardcoded, no APIs):**
- 待办事项 — two cards linking out: `6` 退款待审批 → `/order/refund`; `6` 优惠券待发布 → `/marketing/index`.
- 常用功能 — four tiles: 新增后台人员 → `/user/users`, 新增课程教师 → `/user/teacher`, 新增课程 → `/curriculum/index`,
  订单管理 → `/order/index`.
- 关键词TOP10 — ten absolutely-positioned `<span>`s with fixed text and inline styles:
  `出国留学`, `新媒体运营`, `企业管理`, `UI设计`, `JAVA 零基础`, `跨境电商`, `投资理财`, `c/c++`, `公务员考试`, `教师考试`.
- 消息动态 — a hardcoded 5-item `messageData` array (`{icon, name, title, desc, time}`, e.g. 白展堂 / 莫小贝 / 佟湘玉).

**Dead code:** `main/index.vue` also defines `params1..params4`, `getChartsData`, `coreChartData`,
`flowStatisticsData`, `userStatisticsData`, `tranSactionData`, `watchArr` and `chartsHandle` — all unused
(commented-out call sites, TODO `计划合并逻辑-由于时间关系 先搁置`). `ClassCategory.vue` (hover category flyout) is
never rendered by any page.

### 2.12 my — 个人中心

#### `/my/index` → `my/index.vue` (hidden route)

Reads the logged-in user from `sessionStorage[adminUserInfo]` into `userInfo.data` and branches on **`type`**:

| `userInfo.data.type` | Child component | 中文 |
|---|---|---|
| `1` | `components/teacher.vue` | 教师个人详情页 |
| `2` | `components/user.vue` (`Staffs`) | 用户个人详情页 |

`watch(userInfo)` triggers `getUserInfo()` (GET `/us/users/me`) → `teacherData.data` / `staffsData.data`.
Buttons: 取消 → `/main`; 保存并返回 → calls the child's exposed `rulespassWord()` (which validates and re-emits the
change events). Saving calls `editCurrentUser(payload)` (PUT `/us/users`):
- teacher path saves only when `intro` / `job` / `photo` changed, or when both `oldPassword` and `password` are set;
  success → `修改成功` / `恭喜你，操作成功！`, then `router.go(-1)`; otherwise `请填写正确信息!`.
- staff path requires the child's change flag plus both `oldPassword` and `password`; success → `密码修改成功`.

`components/teacher.vue` fields: 教师名称 `name` (display), 头像 (its `UploadImage` usage is **commented out**),
教师手机号 `cellPhone` (display), 岗位 `job` (editable; `validateContent`, `min: 2, max: 20`),
教师介绍 `intro` (textarea; `min: 10, max: 200`), 教师形象照 `photo`
(`@/components/UploadImage/index.vue`, `validateUpload` → `教师形象照为空，请上传教师形象照`),
密码 `teacherData.cellPhone` (display), 旧密码 `oldPassword` / 新密码 `password` / 确认新密码 `checkpassword`
(shown via `v-show="ispassword"`; password rules `密码为空，请输入密码` and `min: 6, max: 16`
`密码格式错误，请重新输入`; `oldPassword` verified on blur through `CheckPassword(oldPassword)` →
GET `/us/users/checkPasswd/{id}`). Exposes `rulespassWord`; emits `editTeacher` and `handleSaveTeacher`.

`components/user.vue` (`Staffs`) fields: 头像 (commented out), 用户名称 `name` (display),
用户手机号 `cellPhone` (display), 角色 (display), 密码 (display), 旧密码 `oldPassword`, 新密码 `password`,
确认新密码 `checkpassword` (same patterns, shown via `v-show="isCourse"`). Exposes `rulespassWord`;
emits `editStaffs` and `handleSaveUser`.

**Dead file:** `pages/my/components/UploadImage.vue` (191 lines) is imported by nothing.

### 2.13 login — 登录

#### `/login` → `login/index.vue` + `components/LoginPass.vue`

`index.vue` renders a full-viewport looping muted background `<video src="@/assets/login.mp4">`, the `logo.png`
brand mark, and `<LoginPass v-if="act == 'pass'">`. `act` is hardcoded to `'pass'`, and `changeLoginType()` is dead —
**there is only an account/password login; no phone-code or other mode despite `phoneLogins` existing in the API
layer (never called anywhere).**

`LoginPass.vue` form (`label-width: 0px`):

| Field | 中文 placeholder | Control | Validation |
|---|---|---|---|
| `cellPhone` | 请输入手机号 | `el-input` with `#prepend` icon `icon_user.png` | `verifyPone` → `手机号为空，请输入手机号！` / `手机号格式错误，请重新输入` (regex `^(13[0-9]\|14[01456879]\|15[0-35-9]\|16[2567]\|17[0-8]\|18[0-9]\|19[0-35-9])\d{8}$`) |
| `password` | 请输入密码 | `el-input type="pass"` `:show-password="true"`, prepend icon `icon_pass.png` | `verfyPass` → `密码为空，请输入密码！` / `密码格式错误，请重新输入！` (length 4–16) |

- **Defaults are prefilled in source:** `cellPhone: '13500010002'`, `password: 'admin'`; `fromData.type = 1`.
- The submit control is a plain `<div class="bt button primary" @click="submitForm(formRef)">登 录</div>`.
- Flow: `userLogins(fromData)` (POST `/as/accounts/admin/login`, JSON body, `withCredentials:true`) →
  on `code === 200`: `store.setToken(res.data)` (→ `sessionStorage.adminToken`) → `router.push('/main/index')` →
  toast `登录成功!` → `getUserInfo()` → `store.setUserInfo(data.data)` (→ `sessionStorage.adminUserInfo`).
  Failure toast uses `res.data.msg`.
- No captcha and no "remember me".

### 2.14 layouts — 布局

#### `pages/layouts/index.vue`

`<LeftSide>` + a container holding `<Header>` and `<router-view class="mainWrapper">`. **There is no tabs bar, no
breadcrumb component, no footer, no collapse toggle, and no `keep-alive`** — `tabs-router` store, `config/style.js`
(`showFooter`, `isUseTabsRouter`, …), `components/Header`, `components/Footer` are all **dead code**.

**`components/LeftSide.vue`** — fixed 226 px sidebar:
- Logo `newlogo.png` → `/`.
- `el-menu` with `:default-active="activeIndex"` (initial `'99'`), `:default-openeds="defaultOpeneds"`,
  `:unique-opened="true"`.
- A hardcoded first `el-menu-item index="99"` labelled `工作台` → `/`.
- Then one `el-sub-menu` per top-level entry of `asyncRouterList`, index = array position as a string, title from
  `meta.title`, icon rendered from `meta.icon` via `v-html` (iconfont codepoint). Children are `el-menu-item`s with
  `:index="`${parentIndex}-${childIndex}`"` showing `meta.title` and pushing the child path.
- Menu building (`getMenuList`) filters out `meta.hidden === true` — this is the **only** sidebar permission mechanism.
- `watchEffect` keeps the menu in sync with the URL: `/main/index` and `/` → active `'99'`; routes carrying
  `meta.fmeta` open/select the owning parent+child via `fmeta.path`; otherwise it matches `route.path` against each
  parent path with a `RegExp`.
- `goPath()` also calls `useStore.setTabNumber(0)` on every navigation (used by the course-list tab memory).
- `handleOpen`/`handleClose` both write `localStorage.openeds` and `handleSelect` writes `localStorage.defaultIndex`,
  but the corresponding store *getters* (`getDefaultOpeneds` / `getDefaultIndex`) are never read — persistence is
  effectively write-only. `sideMenu` computed is dead.

**`components/Header.vue`** — fixed top bar. Left: a breadcrumb-like trail (not an `el-breadcrumb`):
when `route.meta.title != '首页'` it renders `route.matched[0].meta.title` (→ `matched[0].path`), optionally
`route.meta.fmeta.title` (→ `fmeta.path`), then `route.matched[1].meta.title` (→ `matched[1].path`), separated by `/`.
When on 首页 it renders a single `工作台` → `/`. Right: a 企业微信 banner image shown only on `/main/index`; when a
token exists and `userInfo` is present, an avatar (`userInfo.icon`, `onerror` fallback `icon.jpeg`) + `userInfo.name || 'admin'`
linked to `/my/index`, a vertical separator, and a logout icon (`out.png`) →
`router.push('/login')` — **no logout API and no explicit token clearing here** (the token is only dropped by
`permission.js` when navigating to `/login` while a token exists).
Imports `log` from `debug/src/browser` — unused, and **`debug` is not declared in `package.json`**.

### 2.15 result — 结果页

#### `/result/404` → `result/404/index.vue`

Renders the generic `components/Result/index.vue` with `title="404 Not Found"`,
`tip="抱歉，您访问的页面不存在"`, `type="404"`, and a slotted button `返回首页` → `/`.
`components/Result/index.vue` takes props `{ bgUrl, title, tip, type }` and picks an SVG component by `type`
(`403` / `404` / `500` / `ie` / `wifi` / `maintenance`, all imported with Vite's `?component` suffix; default `403`),
then renders the title, the tip and a default slot. Only the `404` variant is reachable.

---

## 3. API table

All functions are wrappers over the single axios instance `src/utils/request.js` (`baseURL` = proxy host,
so paths below are relative to host + no `/api` prefix duplication except where the mock host carries `/api`).
`params` → query string; `data` → JSON body.

### 3.1 `src/api/api.js` (shared pickers)

| Function | Method | URL | Request | Used for |
|---|---|---|---|---|
| `getTypeAll(params)` | GET | `/cs/categorys/all` | query | All course categories (picker) |
| `getCoursesAll(params)` | GET | `/cs/courses/simpleInfo/list` | query | Simplified course list (picker) |

### 3.2 `src/api/class.js`

| Function | Method | URL | Request |
|---|---|---|---|
| `getClassCategorys(params)` | GET | `/cs/categorys/all` | query — **duplicate of `api.js#getTypeAll`** |

### 3.3 `src/api/curriculum.js` (28 functions)

| Function | Method | URL | Request |
|---|---|---|---|
| `getCurriculumType(params)` | GET | `/cs/categorys/list` | query |
| `getDetails(id)` | GET | `/cs/categorys/${id}` | path |
| `addCurriculumType(params)` | POST | `/cs/categorys/add` | body |
| `editCurriculumType(params)` | PUT | `/cs/categorys/update` | body |
| `editCurriculumStatus(params)` | PUT | `/cs/categorys/disableOrEnable` | body |
| `deleteType(id)` | DELETE | `/cs/categorys/${id}` | path |
| `deleteCourses(id)` | DELETE | `/cs/courses/delete/${id}` | path |
| `getCoursesPage(params)` | GET | `/cs/courses/page` | query |
| `getCoursesDetail(id)` | GET | `/cs/courses/baseInfo/${id}?see=0` | path + fixed `see=0` (edit mode) |
| `getCourseDetail(id)` | GET | `/cs/courses/baseInfo/${id}?see=1` | path + `see=1` (read mode) |
| `baseInfoSave(params)` | POST | `/cs/courses/baseInfo/save` | body |
| `getCoursesCatalogue(params)` | GET | `/cs/courses/catas/${params.id}?see=0` | path + query |
| `getCourseCatalogue(params)` | GET | `/cs/courses/catas/${params.id}?see=1` | path + query |
| `getcoursesListData(id)` | GET | `/cs/courses/catas/${id}?see=1&withPractice=0` | path + fixed query |
| `getSubjects(params)` | GET | `/cs/courses/subjects/get/${params.id}?see=0` | path + query |
| `getSubjectsList(Id)` | GET | `/es/questions/listOfBiz?bizId=${id}` | **BUG: param is `Id`, template uses undefined `id` → `bizId=undefined`** |
| `baseCatalogueSave(params)` | POST | `/cs/courses/catas/save/${params.id}/${params.step}` | body = `params.datas` |
| `addTopic()` | GET | `/cs/courses/generator` | none |
| `baseVideoSave(params)` | POST | `/cs/courses/media/save/${params.id}` | body = `params.datas` |
| `baseSubjectSave(params)` | POST | `/cs/courses/subjects/save/${params.id}` | body = `params.datas` |
| `getTeachers(params)` | GET | `/cs/courses/teachers/${params.id}?see=0` | path + query |
| `getcourseTeachers(id)` | GET | `/cs/courses/teachers/${id}?see=0` | path |
| `getcourseTeacher(id)` | GET | `/cs/courses/teachers/${id}?see=1` | path |
| `baseTeachersSave(params)` | POST | `/cs/courses/teachers/save` | body |
| `baseUpShelf(params)` | POST | `/cs/courses/upShelf` | body |
| `baseBeforeUpShelf(id)` | GET | `/cs/courses/checkBeforeUpShelf/${id}` | path — pre-publish validation |
| `baseDownShelf(params)` | POST | `/cs/courses/downShelf` | body |
| `setCoursesName(params)` | GET | `/cs/courses/checkName` | query — course-name uniqueness |

### 3.4 `src/api/media.js` (Tencent VOD)

| Function | Method | URL | Request |
|---|---|---|---|
| `getMedia(params)` | GET | `/ms/medias` | query (page/size/name/…) |
| `deleteMedia(id)` | DELETE | `/ms/medias/${id}` | path |
| `deleteMediaAll(params)` | DELETE | `/ms/medias` | query — batch delete |
| `getMediaUpload(params)` | GET | `/ms/medias/signature/upload` | query — upload signature |
| `mediaUpload(params)` | POST | `/ms/medias` | body — register uploaded asset |
| `getMediasSignature(params)` | GET | `/ms/medias/signature/preview` | query — preview signature |

### 3.5 `src/api/order.js`

| Function | Method | URL | Request |
|---|---|---|---|
| `getOrderPage(params)` | GET | `/ts/order-details/page` | query — sub-order list |
| `getDetails(id)` | GET | `/ts/order-details/${id}` | path |
| `addCoupon(params)` | POST | `/ps/coupon` | body — **belongs to marketing, unused here** |
| `editCoupon(params)` | PUT | `/ps/coupon/{id}` | **literal `{id}` not interpolated → BROKEN; unused** |

### 3.6 `src/api/refund.js`

| Function | Method | URL | Request |
|---|---|---|---|
| `getRefundPage(params)` | GET | `/ts/refund-apply/page` | query |
| `getDetails(id)` | GET | `/ts/refund-apply/${id}` | path |
| `refund(params)` | POST | `/ts/refund-apply` | body — create refund application |
| `refundApproval(params)` | PUT | `/ts/refund-apply/approval` | body — approve/reject |
| `getNextNoApproval(id)` | GET | `/ts/refund-apply/next` | **`id` argument ignored, no query sent** |

### 3.7 `src/api/marketing.js`

| Function | Method | URL | Request |
|---|---|---|---|
| `getMarketPage(params)` | GET | `/prs/coupons/page` | query |
| `getDetails(id)` | GET | `/prs/coupons/${id}` | path |
| `saveMarket(params)` | POST | `/prs/coupons` | body |
| `updateCoupon(params)` | PUT | `/prs/coupons/${params.id}` | path + body |
| `deleteMarket(id)` | DELETE | `/prs/coupons/${id}` | path |
| `configStopGrant(id)` | PUT | `/prs/coupons/${id}/pause` | path, no body — pause issue |
| `configGrant(params)` | PUT | `/prs/coupons/${params.id}/issue` | path + body — start issue |
| `getCodePage(params)` | GET | `/prs/codes/page` | query — redeem-code list |
| `formatRule(d)` | — | — | **local pure helper, no HTTP.** Renders coupon rule text from `{discountType, thresholdAmount, discountValue, maxDiscountAmount}`; all money `/100`, discount `/10` |

`formatRule` switch (verbatim output templates):

| `discountType` | Constant | Rendered string |
|---|---|---|
| 1 | `PER_PRICE_DISCOUNT` | `每满{thresholdAmount/100}元减{discountValue/100}元，不超过{maxDiscountAmount/100}元` |
| 4 | `PRICE_DISCOUNT` | `满{thresholdAmount/100}元减{discountValue/100}元` |
| 3 | `NO_THRESHOLD` | `无门槛抵扣{discountValue/100}元` |
| 2 | `RATE_DISCOUNT` | `满{thresholdAmount/100}元打{discountValue/10}折，不超过{maxDiscountAmount/100}元` |

### 3.8 `src/api/title.js`

| Function | Method | URL | Request |
|---|---|---|---|
| `getSubjectPage(params)` | GET | `/es/questions/page` | query |
| `getDetails(id)` | GET | `/es/questions/${id}` | path |
| `addSubject(params)` | POST | `/es/questions` | body |
| `editSubject(data)` | PUT | `/es/questions/${data.id}` | path + body (id from body) |
| `deleteTitle(id)` | DELETE | `/es/questions/${id}` | path |
| `checkName(params)` | GET | `/es/questions/checkName` | query — name uniqueness |

### 3.9 `src/api/question.js` (Q&A + notes)

| Function | Method | URL | Request |
|---|---|---|---|
| `getQuestionPage(params)` | GET | `/ls/admin/questions/page` | query |
| `getQuestionsDetails(id)` | GET | `/ls/admin/questions/${id}` | path |
| `getAnswersDetails(id)` | GET | `/ls/admin/replies/${id}` | path |
| `saveQuestionsReply(params)` | POST | `/ls/replies` | body — reply |
| `getReplies(params)` | GET | `/ls/admin/replies/page` | query — answers of one question |
| `setQuestionsFolded(params)` | PUT | `/ls/admin/questions/${params.id}/hidden/${params.hidden}` | path only |
| `setAnswersFolded(params)` | PUT | `/ls/admin/replies/${params.id}/hidden/${params.hidden}` | path only |
| `setLiked(data)` | POST | `/ls/likes` | body — like/unlike |
| `getNotesPage(params)` | GET | `/ls/admin/notes/page` | query |
| `getNoteDetails(id)` | GET | `/ls/admin/notes/${id}` | path |
| `setNotesShow(id)` | PUT | `/ls/admin/notes/${id}/hidden/false` | path only — show |
| `setNotesFolded(id)` | PUT | `/ls/admin/notes/${id}/hidden/true` | path only — hide |

### 3.10 `src/api/user.js` (auth + back-office users)

| Function | Method | URL | Request |
|---|---|---|---|
| `phoneLogins(params)` | POST | `/as/accounts/admin/login` | **query params** + `withCredentials:true` |
| `userLogins(data)` | POST | `/as/accounts/admin/login` | **JSON body** + `withCredentials:true` |
| `getUserInfo(params)` | GET | `/us/users/me` | query — current user |
| `pwdReset(id)` | PUT | `/us/users/${id}/password/default` | path — reset to default password |
| `usersStatus(params)` | PUT | `/us/users/${params.id}/status/${params.status}` | path only |
| `saveUser(data)` | POST | `/us/users` | body |
| `editUser(data)` | PUT | `/us/users/${data.id}` | path + body |
| `editCurrentUser(data)` | PUT | `/us/users` | body (no id in path) |
| `queryUserById(id)` | GET | `/us/users/${id}` | path |

### 3.11 `src/api/students.js`

| Function | Method | URL | Request |
|---|---|---|---|
| `getStudents(params)` | GET | `/us/students/page` | query |
| `editStudentsPassword(params)` | PUT | `/us/students/password` | body |

### 3.12 `src/api/teacher.js`

| Function | Method | URL | Request |
|---|---|---|---|
| `getTeacherser(params)` | GET | `/us/teachers/page` | query |

### 3.13 `src/api/staffs.js`

| Function | Method | URL | Request |
|---|---|---|---|
| `getStaffs(params)` | GET | `/us/staffs/page` | query — staff list |
| `getRoleList()` | GET | `/as/roles` | none — role options |
| `checkPhone(params)` | GET | `/us/users/checkCellphone` | query — phone uniqueness |
| `CheckPassword(id)` | GET | `/us/users/checkPasswd/${id}` | path — verify current password |

### 3.14 `src/api/main.js` (dashboard)

| Function | Method | URL | Request |
|---|---|---|---|
| `getGrantInfo(params)` | GET | `/ds/data/board` | query — board data |
| `getTop10()` | GET | `/ds/data/top10` | none |
| `getToday()` | GET | `/ds/data/today` | none |

**Response envelope (all endpoints):** `{ code, msg, data }` where `code === 200` means success. The axios
response interceptor returns `response.data` (the envelope), **not** `response.data.data` — so every caller
reads `res.data` for the payload.

---

## 4. Enums / status dictionaries

### 4.1 `src/utils/commonData.js` (central dictionary — 18 exported arrays)

| Constant | value → label |
|---|---|
| `statusData` | `1` 正常, `0` 禁用 |
| `difficultyData` | `1` 简单, `2` 中等, `3` 困难 |
| `titleTypeData` | `1` 单选题, `2` 多选题, `3` 不定向选择, `4` 判断题 |
| `titleAnswerData` | `1` 正确, `0` 错误 |
| `sellingModelData` | `0` 免费, `1` 付费 |
| `courseStatusData` | `1` 待上架, `2` 已上架, `3` 已下架, `4` 已完结 |
| `stepData` | `1` 基本信息, `2` 课程目录, `3` 课程视频, `4` 课程题目, `5` 课程老师 |
| `couponsTypeData` | `1` 每满减, `4` 满减, `2` 折扣, `3` 无门槛 (**note non-sequential order**) |
| `couponsStatusData` | `1` 待发放, `2` 未开始, `3` 进行中, `4` 已结束, `5` 已暂停 |
| `couponsScopeData` | `0` 不限定, `1` 指定课程分类 |
| `couponsWayData` | `1` 手动领取, `2` 指定发放 |
| `couponsGrantData` | `1` 无限量, `2` 指定数量 |
| `orderStatusData` | `1` 未支付, `2` 已支付, `3` 已关闭, `4` 已完成, `5` 已报名 (**`6` 已退款 is commented out**) |
| `refundStatusData` | `1` 待审批, `2` 学员取消退款, `3` 同意退款, `4` 拒绝退款, `5` 退款成功, `6` 退款失败 |
| `payChannelCodeData` | `'weixinPay'` 微信, `'aliPay'` 支付宝 (**`'simulate'` 模拟通道 commented out**; values are strings) |
| `resultData` | `1` 同意, `2` 拒绝 (refund approval outcome) |
| `questionsData` | `1` 已查看, `0` 未查看 |
| `sexData` | `1` 男, `2` 女 |
| `grantTypeData` | `1` 立刻发放, `2` 定时发放 |
| `grantDeadlineData` | `1` 固定天数, `2` 固定时间段 |
| `redeemTypeData` | `1` 未兑换, `2` 已兑换 |
| `showStautsData` | `0` 显示, `1` 隐藏 (**sic — misspelled export name**) |

### 4.2 Coupon discount types (from `formatRule`, `api/marketing.js`)

| Value | Meaning |
|---|---|
| `1` | `PER_PRICE_DISCOUNT` 每满减 |
| `2` | `RATE_DISCOUNT` 折扣 |
| `3` | `NO_THRESHOLD` 无门槛 |
| `4` | `PRICE_DISCOUNT` 满减 |

### 4.3 Meta / layout dictionary

| Item | Values |
|---|---|
| Route `hidden` | `true` = not rendered in sidebar |
| Route `fmeta` | `{ path, title }` — back-target shown for hidden detail pages |
| Sidebar defaults | `catchDataes` store: `defaultOpeneds: ['0']`, `defaultIndex: '99'`; persisted to `localStorage` keys `openeds`, `defaultIndex` (+ `categoryTree`, `categoryMap`) |

### 4.4 Page-local enums

| Where | Values → labels |
|---|---|
| Course list tabs (`course/index.vue`) | tab index `0..3` → status `1` 待上架 / `2` 已上架 / `3` 已下架 / `4` 已完结 (label from `courseStatusData`) |
| Course detail status chip | `1` 待上架, `2` 已上架, `3` 已下架, `4` 已完结 |
| Course wizard steps | `0` 基本信息, `1` 课程目录, `2` 课程视频, `3` 课程题目, `4` 课程老师 (= `stepData` minus 1; `stepData.value` is 1-based) |
| Course catalogue node types | `1` = 章, `2` = 小节, `3` = 阶段考试 |
| Course detail tab bar (`TableSwitch.vue`) | `1` 课程介绍, `2` 课程目录, `3` 课程视频, `4` 课程题目 |
| Order list 订单状态 (page-local, richer than the dict) | `1` 未支付, `2` 已支付, `3` 已关闭, `4` 已完成, `5` 已报名, **`6` 已退款** |
| Order list 退款状态 (page-local) | `1` 待审批, `2` **取消退款**, `3` 同意退款, `4` 拒绝退款, `5` 退款成功, `6` 退款失败 (`--` when empty) |
| Refund list/detail 状态 | same six values; label `取消退款` (the `commonData` dict says `学员取消退款`) |
| Order detail progress badges (`detailBaseInfo.vue`) | `statusArr[status-1]` → 未支付 `icon-wzf`, 已支付 `icon-yzf`, 已关闭 `icon-gb`, 已完成 `icon-ywc`, 已报名 `icon-ybm`; `refundStatusArr[refundStatus-1].msg` → 待审批/取消退款/同意退款/拒绝退款/退款成功/退款失败 (images `icon-dsp/qx/ty/jj/cg/sb`) |
| Order refund reason radio | five Chinese strings submitted as-is: `由于技术故障引发课程无法学习`, `未使用优惠券`, `个人原因（个人网络原因、计划有变、账号异常等）`, `课程内容不感兴趣`, `其他` (each also has an unused numeric `value` 1–5) |
| Coupon list 状态 | `1` 待发放, `2` 未开始, `3` 进行中, `4` 已结束, `5` 已暂停 |
| Coupon list 使用范围 / 推广方式 | `specific` true → 指定课程分类 else 全部课程分类; `obtainWay` `1` 手动领取 else 指定发放 |
| Coupon redeem-code tabs | tab index `0` → `status: 1`, else `status: 2` (labels from `redeemTypeData`: 1 未兑换 / 2 已兑换) |
| Media tabs | `first` = 已上传, `second` = 上传中 |
| Question list 类型 (page-local) | `1` 单选题, `2` 多选题, `3` **不定向选择题**, `4` 判断题 (dict says 不定向选择) |
| Question list 难易程度 | `difficultArr = ['简单','中等','困难']`, indexed by `difficulty - 1` |
| Question detail 正确答案 | `type 1` → A–D by `answers[0]`; `type 2/3` → letters where `answers[i] === n`; `type 4` → `1` 正确 / `2` 错误 (the list drawer instead tests `=== 1` → 正确 else 错误) |
| SetTopic hover popover 题目难度 | `1` 简单, `2` 中等, else 困难 |
| Question 题目类型 radio (`title/add.vue`) | index + 1 → `1` 单选题, `2` 多选题, `3` 不定向选择, `4` 判断题 |
| Question 正确答案 radio (判断题) | index + 1 → `1` 正确, `0` 错误 (`titleAnswerData`) |
| Student gender | list: `gender == 0` → 男, else 女; edit dialog submits the **array index** `0` 男 / `1` 女 — conflicts with `sexData` (1 男 / 2 女) |
| User status everywhere | `1` 正常 / `0` 禁用 (label flips for the action button: `1` → 禁用, else 启用) |
| User `type` (my/index.vue) | `1` = 教师 (teacher component), `2` = 后台用户 (staffs component); sent as `type: 1` (back-office user create), `type: 2` (student edit), `type: 3` (teacher create) |
| Login `type` | `1` (account/password) |
| Dashboard chart tabs | `1` 核心指标, `2` 交易统计, `3` 用户统计, `4` 流量统计 |
| Dashboard top10 tabs | `1` 上周热门课程TOP10, `2` 上周热销课程TOP10 |

---

## 5. Cross-cutting behaviours

### 5.1 HTTP layer & auth (`src/utils/request.js`, `refreshToken.js`)

- One axios instance. `baseURL` = `proxy[env].host` where `env = import.meta.env.MODE` (`development` | `test` |
  `product` | `pro`), except `MODE === 'mock'`, which uses `https://tjxt-dev.itheima.net/api`.
  **Worth preserving in the rebuild:** env → host map
  `development: http://api.tianji.com`, `test: https://tjxt-admin-t.itheima.net/api`,
  `product: https://service-bv448zsw-1257786608.gz.apigw.tencentcs.com`, `pro: https://tjxt-api.itheima.net`.
  There is no Vite dev proxy for the API (only `/img-tx` → `https://tjxt-dev.itheima.net` in `vite.config.js`).
- `axios.create({ timeout: 1000 })` immediately overridden by `instance.defaults.timeout = 5000` → **effective 5 s**.
- **Request interceptor:** overwrites headers wholesale with
  `{ 'Content-Type': 'application/json', authorization: <sessionStorage.adminToken> }`
  — the token is sent **raw, with no `Bearer ` prefix**.
- **Response interceptor (fulfilled):** reads `response.data.code`; `200` → returns `response.data` (the envelope,
  *not* `.data.data`); `401` → fires the login-timeout `ElMessageBox.confirm` once (guarded by a module-level
  `isLogin` flag) and clears `adminUserInfo` + `adminToken`; every other code is returned as-is, so each caller
  checks `res.code === 200` itself and reads `res.data` for the payload (and often `res.data.msg` for errors).
- **Response interceptor (rejected):** on HTTP 401 (and while `isLogin`) calls `tryRefreshToken()`; if it succeeds
  the original request is retried via `instance(err.config)`, otherwise an `ElMessageBox.alert`
  (`您的账号登录超时或在其他机器登录，请重新登录或更换账号登录！`, button 重新登录) is shown and the user is sent to `/login`.
  Non-401 errors are re-rejected.
- **Refresh token** (`utils/refreshToken.js`): `GET {host}/as/accounts/refresh` with `withCredentials: true`, plain
  axios (not the instance). On `status === 200 && data.code === 200` it stores `data.data` into
  `sessionStorage.adminToken`; otherwise removes the token. Concurrent callers are serialised with a module-level
  `isRefresh` flag and a 10 ms `sleep` poll loop.
- **Storage keys:** `sessionStorage.adminToken` (token), `sessionStorage.adminUserInfo` (JSON user info);
  `localStorage.openeds`, `localStorage.defaultIndex`, `localStorage.categoryTree`, `localStorage.categoryMap`,
  `localStorage.active` (wizard step), `localStorage.step` (max reachable step), `localStorage.tabNumber`
  (course-list tab). Constants live in `src/config/global.js` (`TOKEN_NAME`, `USER_KEY`, `prefix`).
- **Pinia:** `pinia` + `pinia-plugin-persistedstate`. Stores: `user` (token, adminUserInfo, active, step, tabNumber),
  `permission` (whiteListRouters, routers, removeRoutes), `tabsRouter` (unused by the UI), `catchDataes`
  (localStorage-backed category tree/map + menu defaults).
- **Anti-double-click:** global directive `v-preventReClick` (`utils/preventRepeatClick.js`) — sets
  `el.disabled = true` for `binding.value || 2000` ms on click. Registered via `app.use(preventReClick)`.

### 5.2 Permission / route filtering

- `src/permission.js` registers a single global `beforeEach` with NProgress:
  - token present + navigating to `/login` → `userStore.logout()`, clears `localStorage.openeds` /
    `defaultIndex`, `permissionStore.restore()`, then proceeds;
  - token present otherwise → allow (the role-based branch is **entirely commented out**);
  - no token → allow only `whiteListRouters = ['/login']`, otherwise redirect to `/login?redirect={path}`.
- `store/modules/permission.js` ships a full role-filtering implementation
  (`filterPermissionsRouters(routes, roles)` matching `child.meta.roleCode || child.name`, `initRoutes(roles)`,
  `removeRoutes` via `router.removeRoute`, `restore()` re-adding them, and an `'all'` role bypass) — **but
  `initRoutes` is never called and no route sets `roleCode`**, so in practice every authenticated user sees the
  entire menu. The only effective visibility control is `meta.hidden`.
- Router is **hash mode** (`createWebHashHistory`); scroll behaviour targets `#app`.

### 5.3 Layout

See §2.14. Summary: fixed 226 px sidebar rendered from `asyncRouterList` (filtered by `meta.hidden`), fixed header
with a hand-rolled breadcrumb trail driven by `route.matched` + `meta.fmeta`, avatar → `/my/index`, logout →
`/login`. **No tabs bar, no `keep-alive`, no collapse.**
`meta.fmeta = { path, title }` exists purely to make hidden detail routes (`add/:id`, `details/:id`) show a
sensible breadcrumb and highlight the correct sidebar item.

### 5.4 Upload

| Kind | Mechanism |
|---|---|
| Images (course cover, teacher photo, avatar) | `components/UploadImage/index.vue` — plain `el-upload` posting **directly to `{proxy[env].host}/ms/files`** with `action`, header `authorization: sessionStorage.adminToken`, `show-file-list=false`. Client checks: MIME ∈ `image/jpeg,image/jpg,image/png` (`仅能是上传PNG、JPG、JPEG类型图片!`), size < 2 MB (`图片大小不超过 2MB!`). On success reads **`response.data.path`** and emits `getCoverUrl`; `getFlag` reports validity to the parent form; `setUplad` clears the value; local preview via `URL.createObjectURL`. Hint text: `图片大小不超过2M` / `建议图片尺寸472*264` (course only) / `仅能上传PNG JPG JPEG类型图片`. Exposes `imageUrl`; parent sets `photoImg`/`imageUrl` for edit-mode echo. **CSS references `./../../assets/icons/icon_upload.png`, a path that does not exist.** |
| Videos (media library, course section binding) | Tencent VOD via `vod-js-sdk-v6`. Upload signature comes from `getMediaUpload()` → GET `/ms/medias/signature/upload` (the response `data` is handed straight to `new TcVod({ getSignature })`). `tcVod.upload({ mediaFile, fileParallelLimit: 1, chunkParallelLimit: 1 })` with `media_progress` events for the percentage and `done()` for completion; the result `{ fileId, video?.url }` is registered with `mediaUpload` → POST `/ms/medias`. Course-section upload sends only `{ fileId }`; the media-library page also sends `{ filename, mediaUrl }`. Limits: `video/mp4` / `video/quicktime` (message `仅支持上传mp4格式的文件!`), and on the media page extension `mp4|mpg|vob` plus size < 2048 MB (`上传视频大小不能超过2G!`). Pause = `uploader.cancel()`; resume = a new uploader seeded with the previous percentage. |
| Video preview | `components/Preview/index.vue` — gets a playback signature from `getMediasSignature({ mediaId })` → GET `/ms/medias/signature/preview`, then drives the **globally loaded `TCPlayer`** (`appID: '1312394356'`, `fileID`, `psign`, `autoplay`, hls). TCPlayer + hls.js + the player CSS are loaded from `web.sdk.qcloud.com` via `<script>`/`<link>` in `index.html` — **not an npm dependency, so the rebuild must either keep the CDN tags or switch to an npm player.** |
| Upload-result dialog | `components/Video/index.vue` — `共上传{n}个视频` / `{n}个视频上传成功，0个视频上传失败` / `我知道了` (title is a copy-paste bug: `确认隐藏`). |

### 5.5 Rich text editor

- `components/Tinymce/` wraps TinyMCE 5 (`tinymce/tinymce` + `@tinymce/tinymce-vue@5`) with a long plugin/toolbar
  list, `menubar: false`, `statusbar: false`, `branding: false`, `elementpath: false`, Chinese language pack from
  `utils/zh_CN.js` and a local `placeholder` plugin. `dynamicLoadScript.js`, `helper.js`, `plugins.js`,
  `toolbar.js`, `tinymce.js` support it.
- The component is imported by `title/add.vue` only, and **all three of its usages there are commented out**
  (`由于此组件不满足设计需求，因此先暂时停用此组件，放在二期`), so the app currently ships **no live rich-text editor** —
  question name / options / analysis are plain textareas. `title/components/Textarea.vue` (an alternative wrapper)
  is a **0-byte file**.

### 5.6 Pagination conventions

Uniform across the app: request params **`pageNo`** (1-based) + **`pageSize`**; response `res.data.list` +
`res.data.total`; `el-pagination` with `:page-sizes="[10, 20, 30, 40]"` and
`layout="total, sizes, prev, pager, next, jumper"`, rendered only when there is more than one page
(`total > 10`, except the userlist pages which use `total >= 10`). Extra sort params where used:
`sortBy` + `isAsc` (e.g. `{ sortBy: 'id', isAsc: false }`, `{ sortBy: 'update_time', isAsc: false }`,
`{ sortBy: 'publishTime' }` for the published tabs). `UploadCenter.vue` paginates a client-side array instead.

### 5.7 ECharts dashboards

Four independent ECharts components, each `echarts.init` on its own `div`, one `setOption`, a `window.resize`
listener calling `myChart.resize()`, dual `yAxis` (axis 0 + axis 1), `markLine` at the series average, and a
custom HTML `tooltip.formatter` showing value + 峰值/谷值. Data is normalised from the shared board response
(`res.data.series[i]` / `xaxis[i]` / `yaxis[i]`) — see §2.11 for the exact `types` and series mapping.

### 5.8 Shared helpers

`src/utils/index.js`: `validateTextLength(value, max)` (CJK counts 1, ASCII 0.5; returns `{numVal, val}`),
`validateLength` (everything counts 1), `removeHTMLTag`, `formatSeconds` (`HH:MM:SS`), `numLetter` (1→A),
`decimalsReplenish` (2-dp string, thousands separators stripped), `forbidSymbol`, `inputNum` (digits only),
`formatTime` (table `formatter` → `YYYY.MM.DD HH:mm:ss`), `formatTimeOrdinary` (same format), `formatYear`,
`ellipsis`, `channelInputLimit` (blocks `e`, `-`, `+` in number inputs), `channelInputKeyCode` (blocks space),
`isNumber`/`is`/`buildShortUUID`.

`src/utils/validate.js`: Element-Plus-style validators — `validatePhone` / `validateuserPhone` /
`validatestudentsPhone` (identical mainland-CN mobile regex with different messages), `validateContacts`
(teacher name), `validatestaffs`, `validatestudents`, `validateuser`, `validateContent` (job),
`validateIdentityCard`, `indexValidate` (1–15), `isPositiveInteger` (1–50), `first`, `validatorPrice`,
`amountConditionValid`, `discountAmountValid`, `validatorMaxAmountValid`, `discountRateValid`, `thresholdValid`,
`validatorDiscountRate`, `validatorValidDuration`, `validatorTime`, plus `timeCountdown`.

### 5.9 Styling & i18n

- SCSS with CSS custom properties from `src/style/theme.scss` / `index.scss`
  (`--color-btnbackground`, `--color-font1..9`, `--color-tabborder`, `--color-tabbackground`, `--color-white`,
  `--color-background2`, `--font-size16`, …). Element Plus is themed by overriding `.el-*` classes, often in
  non-scoped `<style lang="scss">` blocks (date picker, pagination, dialog) — several of these are global side
  effects worth replacing with a proper Element Plus theme/SCSS variable override in the rebuild.
- Iconfont (`src/style/font-style/iconfont.*`) is loaded globally in `main.js` and used through
  `<i class="iconfont" v-html="meta.icon">` in the sidebar.
- Locale: `App.vue` wraps everything in `<el-config-provider :locale="zhCn">`
  (`element-plus/lib/locale/lang/zh-cn`).
- `App.vue` also seeds the category cache on mount: if `localStorage.categoryTree` is empty it calls
  `getTypeAll({admin:true})`, stores `res.data` as `categoryTree` and builds a flat `categoryMap`
  (`{ [id]: {id, name, parentId?} }`) used by the coupon form to rebuild 3-level cascader paths.

---

## 6. Cannot be replicated without a backend endpoint

These are UI features whose data is **hardcoded, missing, or undefined in the legacy source**, so a faithful rebuild
needs a new (or confirmed) endpoint. Everything else in this document maps to an existing API listed in §3.

| # | Feature | Why it blocks | What is needed |
|---|---|---|---|
| 1 | Course list summary cards — 课程总数量 81 / 上架课程 27 / 下架课程 11 / 待上架课程 12 / 完结课程 31 | Literals in `course/index.vue`; no API call of any kind | A course-statistics endpoint (e.g. counts by status) |
| 2 | Order list summary cards — 累计订单金额 12.56 / 待支付 1.56 / 已关闭 0.56 / 已退款 1.00 / 实收 9.44 (万元) | Literals in `order/index.vue` | An order-amount aggregation endpoint |
| 3 | Dashboard 待办事项 — 退款待审批 `6`, 优惠券待发布 `6` | Hardcoded `6`s; links only | A to-do/count endpoint |
| 4 | Dashboard 关键词TOP10 | Ten hardcoded absolutely-positioned spans | A keyword-ranking endpoint |
| 5 | Dashboard 消息动态 | Hardcoded 5-item array in `main/index.vue`; no message/notification API exists in any `api/*.js` | A notifications/activity-feed endpoint |
| 6 | Course wizard 教师介绍 block (step 1) | Hardcoded demo (武大庆 / 大厂高级前端开发工程师) | `/cs/courses/teachers/{id}` already returns teacher data — reuse it, or remove the block |
| 7 | Dashboard top10 排名 icons | 10 base64 data-URI images embedded in `popularCourses.vue` | Return a rank/icon URL per row, or re-generate the assets |
| 8 | Order detail 订单进度 status artwork | `statusArr` / `refundStatusArr` point at `/src/assets/icon-wzf.png`, `icon-yzf`, `icon-gb`, `icon-ywc`, `icon-ybm`, `icon-dsp`, `icon-qx`, `icon-ty`, `icon-jj`, `icon-cg`, `icon-sb` — **none of these files exist in `src/assets/`** | Supply the artwork, or have the backend return icon URLs |
| 9 | 兑换码导出 (Excel/CSV download) | Only exists as a **commented-out** Blob download (`codeDownload`) in `marketing/components/TableList.vue`; no such API function exists | A coupon-code export endpoint (or drop the feature) |
| 10 | `/video/:id` standalone media page (meta 媒资管理) | `pages/curriculum/media/video.vue` is a **0-byte file** — the route renders nothing | Implement the page (the preview-signature endpoint `getMediasSignature` already exists) |
| 11 | Note list 点赞次数 column | Renders `answerAmount` for a 点赞 column — no likes field in the note payload | A `likedTimes` field on `/ls/admin/notes/page` |
| 12 | Order list 订单金额 column | Renders `price` while `index.vue` formats `orderAmount` — contradictory field names | Confirm the real field on `/ts/order-details/page` |
| 13 | Teacher list 出题数量 / 负责课程数量, student 购课/报名数量 | Fields `examQuestionAmount`, `courseAmount` are read but no page documents their contract | Ensure they are present on `/us/teachers/page` and `/us/students/page` |
| 14 | Course detail header metrics | `enrollNum`, `studyNum`, `refundNum`, `coureScore` (sic), `cataTotalNum`, `createrName`, `updaterName` — read-only consumers | Ensure `/cs/courses/baseInfo/{id}?see=1` returns them |
| 15 | Note detail page | Calls `getCourseOrderData(...)`, which is **not defined or imported** in `note/details.vue` → `ReferenceError` on load. Fields used: `categoryNames`, `chapterName`, `noteMoment`, `usedTimes`, `authorName`, `authorPhone`, `createTime`, `gathers`, `content`, `hidden` | Fix the call and confirm the `/ls/admin/notes/{id}` contract |
| 16 | Comment/answer reply on `/interactive/replies` | `BaseInfoReplie.vue` calls the undefined `getQuestionsReply` → `ReferenceError`; the intended payload is `{content, answerId, anonymity, questionId, isStudent}` | Fix to `saveQuestionsReply`; endpoint already exists |
| 17 | Teacher create/edit | `teacher/components/add.vue` calls undefined `addTeacher` / `editTeacher` → `ReferenceError` | Wire to `saveUser` / `editUser` (`type: 3, roleId: 3`) |
| 18 | Order 发起退款 confirm flow; 保存并继续 on refund approval | `order/components/Result.vue` uses `$emit` without `defineEmits`; `refund/components/Result.vue` navigates to `/order/refundDetails/{null}` because `refundId` is never assigned | Fix; endpoints (`refund`, `refundApproval`, `getNextNoApproval`) exist |
| 19 | Note hide/show success toast | `note/components/Result.vue` references the undeclared `msg` → `ReferenceError` on success | Fix; `setNotesShow` / `setNotesFolded` exist |
| 20 | Roles for back-office users | The front end only knows `roles[].{id,name}` from `GET /as/roles`; no role codes, permission list, or menu-permission mapping appears anywhere in the source, and the role-filtering store action is never invoked | Backend role + permission data if the rebuild adds real RBAC |
| 21 | `lodash` / `debug` imports | `import { get } from "lodash"` in all four dashboard charts and `import { log } from "debug/src/browser"` in the layout header — **neither package is declared in `package.json`** | Replace with `lodash-es`/`?.` and delete the unused `debug` import |

### 6.1 Endpoints that exist but are unused (do not need new backend work)

`deleteMediaAll` (batch media delete, DELETE `/ms/medias`), `phoneLogins` (phone login, POST
`/as/accounts/admin/login` with query params), `addCoupon` / `editCoupon` (`/ps/coupon`, the latter with a literal
`{id}` path), `getSubjectsList` (`/es/questions/listOfBiz` — **broken: its parameter is named `Id` while the URL
template uses an undefined `id`**), `getClassCategorys` (duplicate of `getTypeAll`), `getCourseCatalogue`,
`getSubjectsList` and `getTeachers`-adjacent helpers used only by the wizard.
Also note `request.js` has **no `/api` prefix logic** — the base host must already include whatever prefix the
environment needs.

### 6.2 Response shape assumptions to verify

All success paths assume the envelope `{ code: 200, msg, data }` and that `data` holds the payload. Several error
handlers read `res.data.msg` instead of `res.msg` (e.g. course list, marketing form, order detail) — the two are
used interchangeably in the source, so the rebuild should normalise error extraction.

