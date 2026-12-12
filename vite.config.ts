import { fileURLToPath, URL } from 'node:url'

import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import UnoCSS from 'unocss/vite'
import { defineConfig, lazyPlugins } from 'vite-plus'
import Layouts from 'vite-plugin-vue-layouts'
import vueDevTools from 'vite-plugin-vue-devtools'
import VueRouter from 'vue-router/vite'

// 生产构建注入 CSP：开发环境需要内联脚本与 HMR，不能带这份策略。
// connect-src 里保留 http:/https: 是为了本地与生产共用；部署稳定后可收紧为具体 API 域名。
const cspPlugin = {
  name: 'inject-csp',
  apply: 'build' as const,
  transformIndexHtml(html: string) {
    const policy = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https: http:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
    return html.replace(
      '<head>',
      `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
    )
  },
}

// https://vite.dev/config/
export default defineConfig({
  staged: {
    '*': 'vp check --fix',
  },
  fmt: {
    semi: false,
    singleQuote: true,
    // typed-router.d.ts 是 unplugin-vue-router 自动生成的（每次 dev/build 都重写），
    // 排版不受 oxfmt 控制：一旦有人提交构建后的版本，`vp check` 就永远红。
    // 它仍然要留在仓库里（vue-tsc 的类型检查依赖它），只是不参与格式检查。
    // docs/ 下的三份文档是从老项目读出来的参考资料（含老代码片段与窄表格），
    // 同样不做格式检查 —— 否则任何一次 `vp fmt` 都会改写它们，产生无意义的 diff。
    ignorePatterns: ['typed-router.d.ts', 'docs/**'],
  },
  lint: {
    plugins: ['eslint', 'typescript', 'unicorn', 'oxc', 'vue', 'vitest'],
    categories: {
      correctness: 'error',
    },
    env: {
      browser: true,
      builtin: true,
    },
    ignorePatterns: [
      '**/dist/**',
      '**/dist-ssr/**',
      '**/coverage/**',
      // typed-router.d.ts 是生成物，内容不受项目 lint 规则约束
      'typed-router.d.ts',
      // docs 下的迁移清单是从老项目读出来的参考资料（含老代码片段），不参与 lint
      'docs/**',
    ],
    rules: {
      'no-array-constructor': 'error',
      'typescript/ban-ts-comment': 'error',
      'typescript/no-empty-object-type': 'error',
      'typescript/no-explicit-any': 'error',
      'typescript/no-namespace': 'error',
      'typescript/no-require-imports': 'error',
      'typescript/no-unnecessary-type-constraint': 'error',
      'typescript/no-unsafe-function-type': 'error',
      'vite-plus/prefer-vite-plus-imports': 'error',
    },
    overrides: [
      {
        files: ['**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts', '**/*.vue'],
        rules: {
          'constructor-super': 'off',
          'getter-return': 'off',
          'no-class-assign': 'off',
          'no-const-assign': 'off',
          'no-dupe-class-members': 'off',
          'no-dupe-keys': 'off',
          'no-func-assign': 'off',
          'no-import-assign': 'off',
          'no-new-native-nonconstructor': 'off',
          'no-obj-calls': 'off',
          'no-redeclare': 'off',
          'no-setter-return': 'off',
          'no-this-before-super': 'off',
          'no-undef': 'off',
          'no-unreachable': 'off',
          'no-unsafe-negation': 'off',
          'no-var': 'error',
          'no-with': 'off',
          'prefer-const': 'error',
          'prefer-rest-params': 'error',
          'prefer-spread': 'error',
        },
      },
      {
        files: ['e2e/**/*.{test,spec}.{js,ts,jsx,tsx}'],
        rules: {
          'no-empty-pattern': 'off',
          'playwright/missing-playwright-await': 'error',
          'playwright/no-focused-test': 'error',
          'playwright/no-networkidle': 'error',
          'playwright/no-standalone-expect': 'error',
          'playwright/prefer-web-first-assertions': 'error',
          'playwright/valid-describe-callback': 'error',
          'playwright/valid-expect': 'error',
          'playwright/valid-expect-in-promise': 'error',
          'playwright/valid-test-tags': 'error',
          'playwright/valid-title': 'error',
        },
        jsPlugins: ['eslint-plugin-playwright'],
      },
      {
        files: ['src/**/__tests__/*'],
        rules: {
          'vitest/expect-expect': 'error',
          'vitest/no-commented-out-tests': 'error',
          'vitest/no-conditional-expect': 'error',
          'vitest/no-focused-tests': 'error',
          'vitest/no-identical-title': 'error',
          'vitest/no-standalone-expect': 'error',
          'vitest/valid-describe-callback': 'error',
          'vitest/valid-expect': 'error',
          'vitest/valid-title': 'error',
        },
      },
    ],
    options: {
      typeAware: true,
      typeCheck: true,
    },
    jsPlugins: [
      {
        name: 'vite-plus',
        specifier: 'vite-plus/oxlint-plugin',
      },
    ],
  },
  plugins: lazyPlugins(() => [
    cspPlugin,
    VueRouter({
      // 只把「页面」当路由。`src/pages/**/components/` 下放的是页面级组件
      // （老项目 26 个子页面里几乎每个都有 Search.vue / TableList.vue），
      // unplugin-vue-router 默认 exclude 为空，会把它们也生成成路由
      // （例如 /curriculum/course/components/Search），污染路由表与 typed-router.d.ts。
      exclude: ['**/components/**'],
    }),
    Layouts({
      // 布局目录（src/layouts/index.vue 是后台主布局，blank.vue 给登录/404 用）
      layoutsDirs: 'src/layouts',
      defaultLayout: 'index',
    }),
    vue(),
    vueJsx(),
    vueDevTools(),
    UnoCSS(),
  ]),
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
