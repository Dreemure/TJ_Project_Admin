# syntax=docker/dockerfile:1
#
# =============================================================================
# 管理后台（Admin）镜像 —— 多阶段：pnpm 构建 → nginx 静态托管
# =============================================================================
#
# 构建：docker build -t tj-admin .
# 或由 compose 统一构建（见 TJ_Project_Api/docker/docker-compose.yaml 的 tj-admin）
#
# ⚠️ 两个基础镜像的选择都有原因，不要随手改：
#
#   1. **构建阶段必须是 glibc 基础镜像**（这里是 Debian 系的 `node:24-bookworm`），
#      **不能换成 alpine**。本项目用 `typescript-native-bridge`（tsgo，Go 写的检查器），
#      它按平台分发二进制，要求 glibc ≥ 2.35；**Alpine / musl 上加载即崩**。
#      `node:24-bookworm` 的 glibc 是 2.36，满足。
#
#   2. **运行阶段可以用 alpine**：那里只有 nginx 托管静态文件，
#      产物是纯 JS/CSS/HTML，与 TNB、与 Node 都无关。
#
# 这个文件与用户端 `TJ_Project_Protal/Dockerfile` 是**同一套做法**（刻意的）：
# 两端是独立仓库、各自构建镜像，所以配置必然有一份副本 ——
# 但两边的选择理由、目录约定、产物校验方式都保持一致，改一处时记得看另一处。

# ---------------------------------------------------------------------------
# 阶段 1：构建
# ---------------------------------------------------------------------------
FROM node:24-bookworm AS build

# pnpm 版本与 package.json 里 devEngines.packageManager 保持一致。
# 这里显式安装而不是用 corepack：corepack 不读 devEngines 字段
# （这也是 CI 里必须显式传版本号的同一个原因）。
ARG PNPM_VERSION=12.10.1
RUN npm i -g pnpm@${PNPM_VERSION}

WORKDIR /app

# 先只拷依赖清单再装依赖 —— 源码改动不会让这一层缓存失效。
# ⚠️ `pnpm-workspace.yaml` 必须一起拷：TNB 的替换（overrides / catalog）
#    与 allowBuilds 白名单都在里面，缺了它 pnpm install 会失败。
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

# 构建期变量。给默认空值，保证"不传参数"时走原有行为
# （即 src/config/proxy.ts 里那张按 MODE 索引的表）。
ARG VITE_API_HOST=""
ENV VITE_API_HOST=${VITE_API_HOST}

# 用 build-only（= `vp build`）而不是 build：后者是
# `run-p type-check "build-only"`，会再跑一遍 vue-tsc。
# 类型检查属于 CI 必须通过的检查的职责（.github/workflows/ci.yaml），镜像构建里不重复跑。
RUN pnpm run build-only

# 产物自检：构建"成功"但产物不全是最难查的一类问题（白屏但构建日志全绿）
RUN test -f dist/index.html || (echo "构建产物缺少 dist/index.html" && exit 1)

# ---------------------------------------------------------------------------
# 阶段 2：运行
# ---------------------------------------------------------------------------
FROM nginx:1.28-alpine AS runtime

# ⚠️ 必须**两个文件一起拷**：nginx 的 `add_header` 是"当前层级只要有一条，
#    就完全不再继承上层"，安全头片段要在每个用了 add_header 的 location 里
#    显式 include。少了片段文件，nginx 会因为 include 找不到文件而**直接启动失败**
#    —— 这是好事，比静默丢头强。
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY security-headers.conf /etc/nginx/snippets/security-headers.conf

# 配置自检：`nginx -t` 在构建期就能拦住语法错误与 include 路径写错
RUN nginx -t

COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null 2>&1 || exit 1
