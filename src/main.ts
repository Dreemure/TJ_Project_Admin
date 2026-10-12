import dayjs from 'dayjs'
import duration from 'dayjs/plugin/duration'
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import { createApp } from 'vue'

import App from './App.vue'
import router from './router'

import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import {
  DatasetComponent,
  GridComponent,
  LegendComponent,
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

// dayjs 插件与语言包：日期格式化统一走 dayjs（老项目手写 `time()`）
dayjs.extend(duration)
import 'dayjs/locale/zh-cn'
dayjs.locale('zh-cn')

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
  LineChart,
  BarChart,
  PieChart,
  LabelLayout,
  UniversalTransition,
  CanvasRenderer,
])

app.mount('#app')
