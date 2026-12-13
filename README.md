# 天机学堂 · 管理端（TJ_Project_Admin）

老后台 `tj-admin`（Vue 3 + Element Plus + Vite 2，纯 JS，集中式路由）的**同功能重构版**：
功能对齐老项目，工程规范对齐已完成的用户端 `TJ_Project_Protal`。

## 技术栈

| 类型      | 技术                                                                                  |
| :-------- | :------------------------------------------------------------------------------------ |
| 前端框架  | Vue 3 + TypeScript（`typescript` 已替换为 **TNB / tsgo**，见下）+ Vite+（`vp`）       |
| 路由      | **文件式路由**（`vue-router/vite`，`src/pages/**` 即路由）+ `vite-plugin-vue-layouts` |
| 状态      | Pinia（setup 语法）+ pinia-plugin-persistedstate                                      |
| UI 与交互 | Element Plus（zh-cn locale）、ECharts（按需注册）、wangEditor、vue-element-plus-x     |
| 网络请求  | Axios + qs（统一响应体 / 刷新令牌 / 登录失效引导）                                    |
| 样式      | UnoCSS（语义色板 + shortcuts）、SCSS（仅复杂选择器）、PostCSS、pxtorem                |
| 性能/复用 | vue-hooks-plus（`useRequest` 等）、dayjs                                              |
| 工程化    | Vite+（oxlint/oxfmt/vitest）、Playwright、GitHub Actions                              |

### TypeScript Native Bridge（TNB）

`pnpm-workspace.yaml` 用 workspace 级 `overrides` 把 `typescript` 换成了
[`typescript-native-bridge`](https://github.com/johnsoncodehk/typescript-native-bridge)：
对外仍是经典 `typescript` 包，内核换成 Microsoft 用 Go 重写的 **tsgo（TypeScript 7 内核）**。
做法、验证方式与已知坑（循环类型推断导致的 `formatResult` 泛型问题）与用户端完全一致，
详见 `TJ_Project_Protal/docs/typescript-native-bridge.md`。确认是否生效：

```bash
pnpm --config.verify-deps-before-run=false run type-check
# stderr 应出现：▎ TNB ACTIVE — `typescript` is the tsgo-backed fork
```

> TNB 的原生二进制要求 **glibc ≥ 2.35**（Windows x64 / Linux x64 均支持，Alpine/musl 不支持），
> 所以 CI 的类型检查跑在 `ubuntu-latest`（24.04）上。

## 功能模块

菜单与路由一一对应，均由 `src/config/menu.ts`（侧边栏）与 `src/pages/**`（路由）驱动：

| 模块     | 页面（URL）                                                                                                                                     |
| :------- | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| 工作台   | `/main`（统计卡 + 交易趋势/课程 TOP10 图表）                                                                                                    |
| 课程管理 | `/curriculum/course`（列表 + 上下架/删除）、`/curriculum/course/add`（五步向导）、`/curriculum/type`（分类树）、`/curriculum/media`（媒资库）   |
| 题目管理 | `/title`（列表）、`/title/add`（新增/编辑）、`/title/detail`（详情）                                                                            |
| 营销中心 | `/marketing`（优惠券列表）、`/marketing/add`、`/marketing/details`                                                                              |
| 互动问答 | `/interactive`（问答管理）、`/interactive/details`、`/interactive/commentDetails`、`/interactive/note`（笔记管理）、`/interactive/note/details` |
| 用户管理 | `/userlist/student`（学员）、`/userlist/teacher`（教师）、`/userlist/user`（后台账号）                                                          |
| 订单管理 | `/order`（订单列表）、`/order/details`、`/refund`（退款管理）、`/refund/details`（审批）                                                        |
| 个人中心 | `/my`                                                                                                                                           |
| 其它     | `/login`（登录，blank 布局）、`/result/404`                                                                                                     |

## 目录结构

```txt
src
├── api                 # 接口层：按模块一文件（course/order/refund/marketing/question/qa/note/media/user/data/auth）
│   ├── prefix.ts       # 网关前缀常量（与 docker/nacos/gateway-service.yaml 逐条对齐）
│   └── types.ts        # ApiResponse / PageDTO / Id / sameId / 金额换算（纯声明，可单测）
├── assets              # 老项目搬过来的图片资源 + base.scss（主题色板/reset/语义类）
├── config              # global（存储键名）、proxy（各环境 host）、menu（侧边栏菜单表）
├── layouts             # index.vue（后台主框架）、blank.vue（登录/404）
├── pages               # 文件式路由：pages/** 即 URL；**/components/** 不当路由
├── router              # index.ts（组装）+ build-routes.ts（纯函数，可单测）
├── stores              # user（登录态）、tabs-router（页签）
├── utils               # request（axios 封装）、refreshToken、format（dayjs/金额/文本）、progress
├── __tests__           # vitest 单测
├── App.vue
├── main.ts
└── permission.ts       # 路由守卫（登录校验 + 进度条 + 文档标题）
```

## 常用命令

```bash
pnpm install
pnpm dev            # 开发（默认 5173）
pnpm build          # 类型检查 + 构建（并行）
pnpm build-only     # 只构建
pnpm preview        # 预览构建产物（4173）
pnpm type-check     # vue-tsc + TNB（依次检查 app / node / vitest 三个 tsconfig 工程）
pnpm check          # vp check：格式 + lint + 类型（与 CI 的 quality job 第一步一致）
pnpm lint
pnpm format
pnpm test:unit      # vitest
pnpm build-only && pnpm test:e2e --project=chromium   # E2E（与 CI 同款：先 build，preview 在 4173）
pnpm exec playwright install && pnpm test:e2e         # E2E 全量三内核（chromium / firefox / webkit）
```

> CI 的 e2e 只装、只跑 chromium（用例全部 mock，跨内核没有额外信息，见
> [`docs/continuous-integration.md`](docs/continuous-integration.md)）。本地想跑全矩阵，
> 先 `pnpm exec playwright install`，再 `pnpm run test:e2e`（**不带** `--project`）。
> ⚠️ 写 `pnpm run test:e2e -- --project=chromium` 是无效的：pnpm 12 会把 `--` 原样转发，
> Playwright 因此忽略 `--project`，仍然跑三个内核。

> 本地如果遇到 pnpm 的"运行脚本前先校验依赖"导致的报错（仓库外的 store 锁），加
> `--config.verify-deps-before-run=false` 即可，例如
> `pnpm --config.verify-deps-before-run=false run type-check`。

## 环境变量

只列变量名、默认值与用途，不包含任何真实密钥。

| 变量            | 默认值                                                                                                                                                                       | 说明                                 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `VITE_API_HOST` | 按 `MODE` 取 `src/config/proxy.ts`：`local` 为 `http://localhost:10010`，`development` 为 `http://api.tianji.com`，`test`/`product` 为 `https://tjxt-user-t.itheima.net/api` | 构建期覆盖网关地址，末尾斜杠会被去掉 |

> 本项目没有 `.env` 入库；本地需要覆盖时新建 `.env.local`，不要提交。

## 接口与联调

### 本地学习环境登录

打开 [管理端登录页](http://localhost:5173/login)（`pnpm dev` 默认端口；若端口被占用以终端输出为准）。

| 项目   | 默认值        |
| ------ | ------------- |
| 用户名 | `admin`       |
| 手机号 | `13500010002` |
| 密码   | `admin`       |

通过 `deploy.ps1 -DemoAccounts` 或 `kubectl apply -k k8s/local-apps` 启用本机演示配置后，用户服务会在没有员工账号时创建演示管理员。已有账号及修改过的密码会保留。
登录时填写页面图片上的四位验证码，点击图片可刷新。验证码由浏览器生成和校验，用于演示表单交互。
服务器部署默认关闭演示配置，通过 `tj-bootstrap-admin` Secret 设置首个管理员。详见后端的 Kubernetes 部署手册。

- 后端网关 `tj-gateway` 端口 **10010**（`TJ_Project_Api/docker/nacos/gateway-service.yaml`），
  路由规则 `Path=/<服务名>/** + StripPrefix=1`，因此请求地址形如 `http://localhost:10010/course/v2/...`。
- 登录：`POST /auth/v2/accounts/admin/login` 返回**访问令牌字符串**，刷新令牌在名为
  `admin-refresh` 的 **HttpOnly Cookie** 里（因此 axios 必须 `withCredentials: true`）；
  用户资料要另调 `GET /user/v2/users/me`。
- 管理端会话：access token 剩余不足 2 分钟时主动续期；并发请求只复用一次 refresh。
  个人中心可查看 IP / 客户端 / 登录时间 / 最近活跃 / 到期时间，并支持撤销单端、
  退出其他设备和退出全部设备。服务端撤销后，下一请求立即失效。
- **id 是雪花号**（后端只保留 fastjson2 的 `BrowserCompatible`）：JSON 里是**字符串**，
  一律当字符串处理，比较用 `sameId`，**不要** `Number(id)`（会静默截断）。
- **金额单位是分**：展示用 `decimalsReplenish` / `fenToYuan`。
- 后端未启动时所有请求都会失败：每个页面都有 loading + 空状态 + 安全兜底，不会白屏。

## 迁移规范与参考资料

- `docs/migration-conventions.md` —— **改代码前必读**：代码风格、路由映射、接口契约、页面骨架、已知坑
- `docs/tj-admin-inventory.md` —— 老后台的完整功能清单（路由树 / 每个页面的列与动作 / 枚举字典 / 跨切面行为）
- `docs/api-controllers.md` —— `TJ_Project_Api` 的真实接口清单（含网关前缀、审计结论、缺失能力）

## 持续集成

`.github/workflows/ci.yaml`：代码质量（`vp check` + `vue-tsc` 两个工程步骤）→ 单测 → 构建 → E2E（Playwright）→
依赖审计（只报告不阻断），最后由 `ci-ok` 汇总检查（分支保护只需要勾这一个 check）。
`.github/actions/setup` 统一了 Node/pnpm/依赖安装，`.github/dependabot.yml` 负责依赖与 Actions 的自动升级。

E2E 在 CI 里**只装、只跑 chromium**：用例全部 `page.route` mock，跨 firefox / webkit 不会给出额外信息，
却要 3 倍时间；`playwright install` 的参数与 `--project` **必须成对**（只装 chromium 却跑全部 project 会报
`Executable doesn't exist`）。排查手册、job 表、本地复现命令见
[`docs/continuous-integration.md`](docs/continuous-integration.md) ——
其中 §5.1 记录了 2026-12-13 那次 `TS2550`：`tsconfig.vitest.json` 的 `"lib": []` 在 TNB（tsgo）下等于
「一个 lib 都不加载」，测试间接引入的 `src/**` 会失去 ES2022 内置类型，而 `vp check` 不报这个工程。

## 已知限制

- **后端未随仓库启动**：e2e 只覆盖不依赖后端的冒烟用例（登录页 / 守卫重定向 / 布局 / 404）。
- 老项目里那些**跑不通或写死**的东西没有照搬：`addTeacher/editTeacher`/`getQuestionsReply` 等未定义函数、
  工作台与订单页写死的统计数字、0 字节的 `video.vue` 路由等（清单见 `docs/tj-admin-inventory.md` §6）。
- 老项目文档中不存在的管理能力（审批流、导出、题库批量导入、优惠券定向发放等）**没有臆造接口**，
  对应入口一律降级或省略，并在代码注释里写明原因。

## 许可

本项目采用 [MIT License](LICENSE) 开源。

Copyright (c) 2026 TJ Project contributors

本项目最初用于学习与技术研究，部分业务场景复刻自黑马程序员「天机学堂」课程项目；第三方依赖、课程素材与商标仍归各自权利人所有。

## 安全

漏洞报告方式与支持版本见 [SECURITY.md](SECURITY.md)。
