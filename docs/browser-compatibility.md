# 浏览器兼容策略

## 当前构建方式

管理端使用 Vite+、Vue 3 和 Element Plus，构建目标是现代浏览器。仓库没有 Babel 配置、`core-js` 直接依赖或旧浏览器兼容插件，构建产物不会额外注入全局 polyfill。

依赖树里出现的 `@babel/core` 来自 Vue JSX 和开发工具的间接依赖，只服务于工具链，不代表管理端业务代码需要 Babel 转译。

## 为什么当前不加入 Babel 和 core-js

- 管理端运行在常见的现代 Chrome、Edge、Firefox、Safari 及其桌面 WebView 环境。
- 项目没有 IE 或旧版 WebView 的明确支持要求。加入 Babel 和全量 `core-js` 会增加包体、构建时间和全局运行时副作用。
- 管理端页面已经按首屏数据场景使用表格、详情和图表骨架；入口 HTML 另有静态占位，覆盖 Vue 尚未挂载的短暂阶段。

## 以后如果改变支持范围

如果产品明确要求兼容旧版浏览器，再根据最低版本引入 `@vitejs/plugin-legacy` 和按目标生成的 `core-js` 入口，并补充对应浏览器的构建与端到端检查。不要只安装 Babel 或 polyfill 包而不定义目标环境。
