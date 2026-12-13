import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import { createApp } from 'vue'

import App from './App.vue'
import router from './router'
// 时间工具：**必须在这里被引入**。dayjs 的插件（duration）与语言包（zh-cn）是
// 「import 即注册」的模块级副作用，注册在 `utils/datetime.ts` 里；本文件在任何页面之前，
// 引入它就等于在应用启动时完成注册。这样 `utils/datetime.ts` 是唯一 import dayjs 的地方，
// 不会出现"某个页面单独 import dayjs 却忘了 extend(duration)"的运行时 undefined。
import './utils/datetime'
import { reportError } from './utils/report-error'

import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import {
  DatasetComponent,
  GridComponent,
  LegendComponent,
  LegendScrollComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
  TransformComponent,
} from 'echarts/components'
import * as echarts from 'echarts/core'
import { LabelLayout, UniversalTransition } from 'echarts/features'
import { CanvasRenderer } from 'echarts/renderers'

// Element Plus 的**完整样式**：`ElMessage` / `ElMessageBox` 是命令式调用（在 utils/request.ts 里），
// 按需样式插件只处理模板里出现的组件，命令式 API 的样式不会被注入 ——
// 结果是"接口报错时弹出的提示框没有样式"，很难查。后台管理对包体不敏感，直接整包引入。
import 'element-plus/dist/index.css'
import 'virtual:uno.css'
// 本项目的设计令牌（色板 / reset / 语义类）
import './assets/base.scss'
// Element Plus 的**外观覆盖** —— 必须排在 element-plus/dist/index.css 之后，
// 否则同权重规则会被官方样式盖掉。老后台的观感主要来自这一层，
// 它改写的是输入框、表格、弹窗、日期选择器等组件的外观（见该文件头部说明）。
import './assets/element/index.scss'
// 路由守卫（登录校验 + 顶部进度条 + 文档标题），必须在 router 之后引入
import './permission'

const app = createApp(App)
const pinia = createPinia()

pinia.use(piniaPluginPersistedstate)

app.use(pinia)
app.use(ElementPlus, { locale: zhCn })
app.use(router)

/**
 * ECharts 按需注册。
 *
 * 老项目 `main.js` 里注册的是整个 `echarts`（`import * as echarts from 'echarts'`），
 * 打包体积直接多 700KB+。这里只注册工作台用到的图表类型：
 * 折线（交易趋势）、柱状（销量/用户统计）、饼图（课程分类占比）。
 */
echarts.use([
  TitleComponent,
  TooltipComponent,
  GridComponent,
  DatasetComponent,
  TransformComponent,
  LegendComponent,
  LegendScrollComponent,
  MarkLineComponent,
  LineChart,
  BarChart,
  PieChart,
  LabelLayout,
  UniversalTransition,
  CanvasRenderer,
])

/**
 * 全局错误上报。
 *
 * <p>三个入口覆盖前端能"悄悄出错"的主要路径：</p>
 * <ol>
 *   <li>{@code window.onerror}：同步运行时错误；</li>
 *   <li>{@code window.onunhandledrejection}：没人 catch 的 Promise（接口错误最常见）；</li>
 *   <li>{@code app.config.errorHandler}：Vue 组件渲染 / 生命周期 / watcher 里的异常。</li>
 * </ol>
 *
 * <p>同一 message 1 分钟内只报一次、整体最多 5 条/分钟，且只报 message/stack/url，
 * 详见 `utils/report-error.ts`。这里仍保留 console 输出，方便本地开发直接看到。</p>
 */
window.onerror = (message, _source, _lineno, _colno, error) => {
  reportError(error ?? message)
}

window.onunhandledrejection = (event) => {
  reportError(event.reason)
}

app.config.errorHandler = (error, _instance, info) => {
  console.error(`[vue] ${info}`, error)
  reportError(error)
}

app.mount('#app')
