const path = require('node:path')
const aliases = require('../../config/path-aliases.json')
const aliasMappings = Object.fromEntries(
  Object.entries(aliases)
    .sort(([left], [right]) => right.length - left.length)
    .flatMap(([alias, target]) => {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return [
        [`^${escaped}$`, `<rootDir>/${target}`],
        [`^${escaped}/(.*)$`, `<rootDir>/${target}/$1`],
      ]
    })
)

module.exports = {
  rootDir: path.resolve(__dirname, '../..'),
  testEnvironment: 'jsdom',
  maxWorkers: 1,
  collectCoverage: false,
  coverageProvider: 'v8',
  coverageDirectory: '<rootDir>/tests/reports/unit/coverage',
  coverageReporters: ['text-summary', 'json-summary', 'lcov'],
  collectCoverageFrom: [
    'packages/app-shell/src/**/*.{js,jsx,ts,tsx}',
    'packages/theme/src/**/*.{js,jsx,ts,tsx}',
    'packages/i18n/src/**/*.{js,jsx,ts,tsx}',
    'packages/auth/src/**/*.{js,jsx,ts,tsx}',
    'packages/data/src/**/*.{js,jsx,ts,tsx}',
    'apps/admin/src/**/*.{js,jsx,ts,tsx}',
    'apps/showcase/src/**/*.{js,jsx,ts,tsx}',
    'apps/shell/src/**/*.{js,jsx,ts,tsx}',
    'apps/project-a/src/**/*.{js,jsx,ts,tsx}',
    'apps/project-b/src/**/*.{js,jsx,ts,tsx}',
    'packages/wui-react/src/**/*.{js,jsx,ts,tsx}',
    '!**/*.{test,spec,stories}.{js,jsx,ts,tsx}',
    '!**/*.d.ts',
  ],
  // Protect the authorization and data contracts used by every business module.
  // Floors are below the measured 2026-10-27 baseline; the many demo pages are not a global release gate.
  coverageThreshold: {
    './apps/admin/src/features/administration/api/accessRequests.ts': { lines: 75 },
    './apps/admin/src/features/administration/model/resources.ts': { lines: 75 },
    './packages/auth/src/accessDecision.ts': { lines: 60 },
    './packages/auth/src/browser/model/policy.ts': { lines: 90 },
    './packages/auth/src/browser/model/session.ts': { lines: 85 },
    './packages/auth/src/browser/services/authService.ts': { lines: 50 },
    './packages/auth/src/browser/services/permissionService.ts': { lines: 70 },
    './packages/data/src/cache.ts': { lines: 85 },
    './packages/data/src/restProvider.ts': { lines: 80 },
  },
  reporters: ['default', '<rootDir>/tests/unit/report.cjs'],
  transform: {
    '^.+\\.(t|j)sx?$': '<rootDir>/tests/unit/transform.cjs',
  },
  // When the package is ESM ("type": "module"), treat these extensions as ESM for Jest
  extensionsToTreatAsEsm: ['.ts', '.tsx'],
  // The local esbuild transformer does not use Babel globals.
  moduleFileExtensions: ['ts', 'tsx', 'js', 'json'],
  moduleNameMapper: {
    '\\.(css|less|scss)$': '<rootDir>/tests/unit/styleMock.js',
    ...aliasMappings,
    '^@pro-react-admin/business-ui$': '<rootDir>/packages/business-ui/src/index.ts',
    '^@pro-react-admin/app-shell$': '<rootDir>/packages/app-shell/src/index.ts',
    '^@pro-react-admin/theme$': '<rootDir>/packages/theme/src/index.ts',
    '^@pro-react-admin/i18n$': '<rootDir>/packages/i18n/src/index.ts',
    '^@pro-react-admin/data$': '<rootDir>/packages/data/src/index.ts',
    '^@pro-react-admin/data/browser$': '<rootDir>/packages/data/src/browser.ts',
    '^@pro-react-admin/platform$': '<rootDir>/packages/platform/src/index.ts',
    '^@pro-react-admin/auth$': '<rootDir>/packages/auth/src/index.ts',
    '^@pro-react-admin/auth/browser$': '<rootDir>/packages/auth/src/browser.ts',
    '^@pro-react-admin/auth/browser/(.*)$': '<rootDir>/packages/auth/src/browser/$1',
    '^isomorphic-dompurify$': '<rootDir>/node_modules/isomorphic-dompurify/dist/browser.js',
  },
  // Ignore built/distribution files to avoid haste name collisions
  modulePathIgnorePatterns: [
    '<rootDir>/packages/.*/dist/',
    '<rootDir>/apps/.*/dist/',
    '<rootDir>/.delta/',
    '<rootDir>/(?:.*/)?\\.vercel/',
  ],
  testPathIgnorePatterns: ['/tests/e2e/', '/tests/reports/', '/.delta/', '/scripts/', '/packages/.*/dist/', '/apps/.*/dist/'],
  setupFilesAfterEnv: ['<rootDir>/tests/unit/setupTests.js'],
}
