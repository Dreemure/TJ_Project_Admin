# 持续集成（CI）

> 工作流：[`.github/workflows/ci.yaml`](../.github/workflows/ci.yaml)
> 共用准备步骤（复合 Action）：[`.github/actions/setup/action.yml`](../.github/actions/setup/action.yml)
> 依赖自动更新：[`.github/dependabot.yml`](../.github/dependabot.yml)
> 提交前自检：[`migration-conventions.md`](migration-conventions.md) §8

---

## 1. 触发与全局设置

**触发**：`push` 到 `main` / `master`、所有 `pull_request`、手动 `workflow_dispatch`。

| 配置               | 值                                                                | 为什么                                                                                   |
| :----------------- | :---------------------------------------------------------------- | :--------------------------------------------------------------------------------------- |
| `permissions`      | `contents: read`                                                  | 最小权限。CI 只读代码，多余权限是纯风险面                                                |
| `concurrency`      | `${{ github.workflow }}-${{ github.ref }}` + `cancel-in-progress` | 连续推送时取消上一次未完成的运行                                                         |
| `env.NODE_VERSION` | `24`                                                              | 与 `package.json` 的 `engines`（`^22.18.0` 或 `>=24.12.0`，即 Node 22.18+ / 24.12+）对齐 |
| `env.PNPM_VERSION` | `12.10.1`                                                         | 与 `package.json` 的 `devEngines.packageManager` 对齐                                    |

> ⚠️ **这两个 env 是版本号的唯一来源**，各 job 调复合 Action 时显式传进去。
> Action 里的默认值只是兜底，别让两份值偷偷分叉。

## 2. 六个 job

| Job       | 名称                   | 做什么                                                              | 超时   |
| :-------- | :--------------------- | :------------------------------------------------------------------ | :----- |
| `quality` | 代码质量（格式/Lint/类型） | `pnpm run check`（= `vp check`）→ `pnpm run type-check`（vue-tsc） | 10 min |
| `test`    | 单元测试               | `pnpm run test:unit -- --run`                                       | 15 min |
| `build`   | 生产构建               | `build-only` + 校验 `dist/index.html`、`dist/assets`，**不上传产物** | 15 min |
| `e2e`     | 端到端测试（Playwright） | 装 chromium → 构建 → `pnpm run test:e2e --project=chromium` → 失败传报告 | 20 min |
| `audit`   | 依赖安全审计           | `pnpm audit --audit-level=high`，**只报告不阻断**                    | 10 min |
| `ci-ok`   | **CI 全部通过**        | `needs: [quality, test, build, e2e]` + `if: always()`，汇总结果      | 5 min  |

## 3. 几个刻意的设计

1. **setup 抽成复合 Action**：六个 job 原本各自复制同一套「装 pnpm → 装 Node → 装依赖」，
   改一处要改六处，漏一处就是"本地绿、CI 红"。复合 Action 在**当前仓库**里，
   所以调用方必须先 `actions/checkout`。
2. **`ci-ok` 汇总检查**：分支保护只需要勾**这一个** check，将来加减 job 不用回头改仓库设置。
   用 `if: always()` + 检查 `needs.*.result`，保证「上游被取消」也能正确判定为不通过。
3. **`audit` 不阻断**：`pnpm audit` 会因为上游刚爆出的漏洞而红，那种红与本次改动无关。
   它独立成 job，**不在 `ci-ok` 的 `needs` 里**，且步骤内部显式吞掉退出码、只写日志与
   Job Summary —— 常态化的红叉会训练人忽略红色。
4. **`build` 不上传 `dist`**：GitHub Actions 的产物配额是**账号级**的（500 MB 五个仓库共用），
   `dist/` 单次约 15.5 MB、本仓库约 4.3 次/天，七天稳态就 ~464 MB，会把账号下所有仓库的上传
   一起撑爆。`dist` 是可复现产物，用「校验 `dist/index.html` / `dist/assets` 存在」守住即可。
5. **e2e 只跑 chromium**：`e2e/admin.spec.ts` 的用例全部 `page.route` mock，不碰后端、也不依赖
   内核特性，跨 firefox / webkit 不会给出额外信息，只多下载约 200 MB、跑 3 倍时间。
   **`playwright install` 的参数与 `--project` 必须成对**：只装 chromium 却跑全部 project 会报
   `Executable doesn't exist`（看着像测试失败，其实是浏览器没装）。
   全矩阵仍然可以在本地跑：`pnpm exec playwright install && pnpm run test:e2e`（不带 `--project`）。
6. **`--frozen-lockfile`**：lock 与 `package.json` 不一致时直接失败，而不是悄悄改 lock 后跑出
   一个"本地不会出现"的依赖树。
7. **`persist-credentials: false`**：本工作流不推送任何东西，不把 token 留在 `.git/config`。

## 4. 需要在仓库里配置

- **分支保护**：`Settings → Branches`，必需检查设为 **`CI 全部通过`**（= `ci-ok`）。
- 无需配置任何 Secret：e2e 不连后端（全部 mock 接口）。

## 5. 排查手册

### 5.1 代码质量红在 `TS2550`，本地 `pnpm run type-check` 却是绿的

**根因在测试工程的 tsconfig，不在业务代码。** 2026-12-13 的 run #38 实测：

```txt
##[error]src/config/menu.ts(156,6): error TS2550: Property 'at' does not exist on type
         '{ path: string; code: PermissionCode; }[]'.
         Do you need to change your target library? Try changing the 'lib' compiler option to 'es2022' or later.
```

- `tsconfig.vitest.json` 原本写 `"lib": []`。TypeScript 把空数组当"没设置"、回落到 target 默认 lib；
  但 **TNB（tsgo 内核）把空数组当成"一个 lib 都不加载"**，于是测试间接 import 到的 `src/**`
  全部失去 ES2022 内置类型（`Array.prototype.at()`、`toSorted()`、`Object.groupBy()` 等）。
- app / node 工程 extends 了 `@vue/tsconfig`（lib 含 ES2022）所以不报，**只有 vitest 工程报**。
  这也是"本地只跑 `-p tsconfig.app.json` 就绿"的原因。

本地精确复现（不用等 CI）：

```bash
pnpm exec vue-tsc --noEmit -p tsconfig.app.json     # 绿
pnpm exec vue-tsc --noEmit -p tsconfig.vitest.json  # 红：TS2550
```

**已修**：`tsconfig.vitest.json` 显式声明 `"lib": ["ES2022", "DOM", "DOM.Iterable"]`。
教训：**不要用"空数组 = 默认值"这种隐式约定**，TNB 与 tsc 在这里行为不同。

### 5.2 `vp check` 报绿，`vue-tsc` 却红

`vp check` 的"类型检查"是 oxlint 的类型感知 Lint（app 工程 + 它自己的类型引擎），
不等于 `vue-tsc`：后者才会按 `tsconfig.app.json` / `tsconfig.node.json` / `tsconfig.vitest.json`
三个工程逐个检查，并覆盖模板里的类型推断。**两步都不能省**，也正因为如此 quality job 里是两条独立命令。

### 5.3 e2e 红，但报的是元素缺失 / `waitForRequest` 超时

先确认登录态是否"看起来登录成功、其实没有权限"。管理端菜单与路由都走权限过滤
（`src/config/menu.ts` + 路由守卫），用例注入的 token 必须能被前端**解码出 roleId 与权限码**，
否则表现为：

- `page.waitForRequest(...)` 超时 —— `/order` 这类页面被守卫重定向，页面根本没发请求；
- `expect(locator).toBeVisible() failed / element(s) not found` —— 侧边栏里没有「订单管理」。

2026-12-13 的 run #38 就是这两条 × 三个内核一起红（18 passed / 6 failed，7.1 分钟）。
修法是用可解码的 JWT（`roleId=1`）当种子 token —— 这是 e2e 用例的事，但**排障时先看这个**，
不要先去怀疑浏览器或 preview。

### 5.4 e2e 报 `Executable doesn't exist ... /firefox-...` 或 `/webkit-...`

浏览器没装（不是测试挂了）。`playwright install` 的参数必须与 `test:e2e` 的 `--project` 一致。
CI 只装 chromium 且只跑 `--project=chromium`；本地想跑全矩阵先 `pnpm exec playwright install`。

**并且先确认参数真的传进去了**（本项目踩过）：

```bash
pnpm run test:e2e -- --project=chromium   # ✗ pnpm 12 会把 `--` 原样转发
#   → 实际执行：playwright test -- --project=chromium
#   → Playwright 把 `--` 当分隔符，忽略后面的 --project，仍然跑全部三个 project
#   → firefox / webkit 没装 → 全红，报「Executable doesn't exist」

pnpm run test:e2e --project=chromium      # ✓ 参数直接跟在脚本名后面（不带 `--`）
```

判断方法：看日志里回显的命令行，`$ playwright test -- --project=chromium` 里那个 `--` 就是问题。

### 5.5 e2e 报 404 / 白屏 / 标题不对

`playwright.config.ts` 在 CI 下把 `webServer` 切成 `pnpm run preview`（4173），
`preview` 服务的是 `dist/` —— **必须先 `pnpm run build-only`**，否则 404 或空页面。
本地非 CI 环境用 `pnpm run dev`（5173），所以"本地好好的、CI 白屏"多半是构建期差异
（`MODE` 取值、`getApiHost()` 回退等）。

### 5.6 只想快速复现 CI 做了什么

```bash
pnpm install --frozen-lockfile                        # 与 CI 的 setup 等价
pnpm run check                                        # quality 第一步
pnpm run type-check                                   # quality 第二步（三个 tsconfig 工程）
pnpm run test:unit --run                              # test
pnpm run build-only                                   # build
CI=true pnpm run test:e2e --project=chromium          # e2e（先 build，webServer 起 preview 4173）
```

> `CI=true` 会切换 `playwright.config.ts` 的三处行为：baseURL 变 `http://localhost:4173`（preview）、
> webServer 变 `pnpm run preview`、headless 打开、失败重试 2 次。
> 只装了 chromium 时**务必带 `--project=chromium`**（见 §5.4）。

## 6. 本次修复的证据链（2026-12-13）

| Run                                                        | Commit    | 结果             | 说明                                                       |
| :--------------------------------------------------------- | :-------- | :--------------- | :--------------------------------------------------------- |
| [#38](https://github.com/Dreemure/TJ_Project_Admin/actions/runs/49126516681) | `c9077f0` | ❌ 代码质量 / e2e | quality 红在 `TS2550`；e2e 红在 2 条登录态用例 × 3 内核 |
| [#39](https://github.com/Dreemure/TJ_Project_Admin/actions/runs/49128808700) | `27787d4` | ✅ 全绿           | `.at()` 改 `[0]` + 可解码 JWT 种子                          |

本次在此基础上补的两处基础设施改动（防止同类哑弹复发、并缩短 e2e）：

1. `tsconfig.vitest.json`：`"lib": []` → `["ES2022", "DOM", "DOM.Iterable"]`（§5.1 的根因）；
2. `ci.yaml`：e2e 只装 / 只跑 chromium，`install` 与 `--project` 成对（§3 第 5 条）。
