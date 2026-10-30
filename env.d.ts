/// <reference types="vite/client" />
/// <reference types="vite-plugin-vue-layouts/client" />
/// <reference types="vue-router/auto" />
// Element Plus 全局组件（`app.use(ElementPlus)` 注册）在模板里的类型来源：
// 不引它的话 `<el-table>` 这类标签在 vue-tsc 下会是"未知组件"，模板里的属性全都拿不到类型。
/// <reference types="element-plus/global" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
  export default component
}
