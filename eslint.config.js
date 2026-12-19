// eslint.config.js
// 2025 年最佳实践：Flat Config
// 适合 React 19 + TypeScript 6 + Webpack 5 + Storybook 的应用与组件库

import js from '@eslint/js'
import typescriptEslint from '@typescript-eslint/eslint-plugin'
import typescriptParser from '@typescript-eslint/parser'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import importPlugin from 'eslint-plugin-import'
import unicorn from 'eslint-plugin-unicorn'
import storybook from 'eslint-plugin-storybook'
import prettierConfig from 'eslint-config-prettier/flat' // <--- 关键：使用 /flat 入口
import globals from 'globals'

export default [
  // 忽略文件/目录
  {
    ignores: [
      'node_modules/',
      /* Build output and tool caches: generated, minified bundles produce
         thousands of meaningless warnings when the whole repo is linted. */
      'dist*/',
      'packages/wui-react/dist/',
      'packages/contracts/dist/',
      'packages/auth/dist/',
      'packages/data/dist/',
      'packages/platform/dist/',
      'apps/starter/dist/',
      'build/',
      'coverage/',
      'tests/reports/',
      'storybook-static*/',
      '.vite-cache/',
      '**/.vite-cache/',
      'artifacts/',
      '.cache/',
      '.vercel/',
      '**/.vercel/',
      '.delta/',
      '.github/modernize/.runtime/',
      'CHANGELOG.md',
      'package-lock.json',
    ],
  },

  // 基础推荐规则
  js.configs.recommended,
  ...storybook.configs['flat/recommended'],
  // 注意：不要直接 include 插件的 `configs.*`，它们可能使用 legacy "extends"。
  // 在 flat config 中我们直接注册插件并选择必要的规则。

  // 主项目配置
  {
    files: ['**/*.{js,jsx,ts,tsx,mjs,cjs}'],
    plugins: {
      'react-hooks': reactHooks,
      import: importPlugin,
      unicorn: unicorn,
      react: react,
      '@typescript-eslint': typescriptEslint,
    },
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2021,
        React: 'readonly',
        EventListener: 'readonly',
      },
      parser: typescriptParser,
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
    settings: {
      react: {
        version: 'detect',
      },
      'import/resolver': {
        typescript: true,
        node: true,
      },
    },
    rules: {
      // React Hooks 基础检查。React Compiler 相关规则对当前存量代码过于激进，
      // 先保留 hooks 正确性规则，避免升级依赖后出现大面积非行为性报错。
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',

      // 现代 React 实践
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',

      // Unicorn 宽松处理
      'unicorn/prevent-abbreviations': 'off',

      // 支持路径别名
      'import/no-unresolved': 'off',

      // 未使用变量仅警告
      'no-undef': 'off',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      'no-useless-assignment': 'warn',

      // avoid hard failure on empty blocks
      'no-empty': 'warn',
      'no-unused-disable-directive': 'off',
    },
  },

  {
    files: [
      'packages/app-shell/src/**/*.{js,jsx,ts,tsx}',
      'apps/admin/src/**/*.{js,jsx,ts,tsx}',
      'apps/showcase/src/**/*.{js,jsx,ts,tsx}',
      'apps/shell/src/**/*.{js,jsx,ts,tsx}',
      'apps/project-a/src/**/*.{js,jsx,ts,tsx}',
      'apps/project-b/src/**/*.{js,jsx,ts,tsx}',
    ],
    ignores: [
      'packages/app-shell/src/platform/config/env.ts',
      'packages/**/*.test.{js,jsx,ts,tsx}',
      'packages/**/*.spec.{js,jsx,ts,tsx}',
      'apps/**/*.test.{js,jsx,ts,tsx}',
      'apps/**/*.spec.{js,jsx,ts,tsx}',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.name='process'][property.name='env']",
          message: 'Read browser configuration through @platform/config/env.',
        },
        {
          selector: "MemberExpression[object.type='MetaProperty'][property.name='env']",
          message: 'Read browser configuration through @platform/config/env.',
        },
      ],
    },
  },

  {
    files: ['**/*.stories.{js,jsx,mjs,ts,tsx}'],
    rules: {
      // Shared stories use renderer-neutral types so both Storybook builders can compile them.
      'storybook/no-renderer-packages': 'off',
      'no-restricted-imports': [
        'error',
        { paths: [{ name: '@storybook/react', allowTypeImports: true, message: 'Use this package for types only.' }] },
      ],
    },
  },

  {
    files: ['**/*.d.ts'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2021,
      },
      parser: typescriptParser,
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
    rules: {
      'no-undef': 'off',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },

  {
    files: ['build/sw.ts'],
    languageOptions: {
      globals: {
        ...globals.serviceworker,
      },
    },
  },

  // Legacy JS/JSX files: keep linting signal focused and avoid noisy non-actionable warnings.
  {
    files: ['**/*.{js,jsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
      'react-hooks/exhaustive-deps': 'off',
      'no-empty': 'off',
      'storybook/no-redundant-story-name': 'off',
    },
  },

  // Jest globals for test files
  {
    files: ['**/*.test.{js,jsx,ts,tsx}', '**/*.spec.{js,jsx,ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.jest,
      },
    },
  },

  // Prettier 放在最后（Flat 兼容入口）
  prettierConfig,
]
