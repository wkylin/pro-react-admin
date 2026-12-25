import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const knowledgeDir = path.join(root, 'server/src/assistant/knowledge')

export const SECTION_IDS = [
  'choose-entry',
  'tech-stack',
  'architecture-map',
  'quick-start',
  'start-projects',
  'multi-build',
  'pluggable-config',
  'scaffold-project',
  'deploy',
  'quality-checks',
  'boundaries',
  'further-reading',
]

const SECTION_META = {
  'choose-entry': {
    title: '按需求选择入口',
    titleEn: 'Choose an entry',
    aliases: [
      '该启动哪个应用',
      '我要做租户后台',
      '公开演示',
      '微前端',
      'starter',
      'which app should I start',
      'tenant admin',
    ],
    keywords: ['showcase', 'admin', '脚手架', '组件库', 'admin-api', '入口', '选型'],
  },
  'tech-stack': {
    title: '技术栈',
    titleEn: 'Tech stack',
    aliases: ['这个项目用 Vite 还是 Webpack', '用了哪些技术', 'what stack', 'vite or webpack'],
    keywords: ['react', 'antd', 'zustand', 'typescript', 'pnpm', 'node', 'hash'],
  },
  'architecture-map': {
    title: '架构地图',
    titleEn: 'Architecture map',
    aliases: ['新业务应该放在哪个目录', '目录职责', 'where should I put a new module', 'architecture'],
    keywords: ['packages', 'apps', 'features', 'route-policy', '模块装配', '依赖方向'],
  },
  'quick-start': {
    title: '十分钟上手',
    titleEn: 'Quick start',
    aliases: ['本地怎么先跑起来', '怎么启动企业后台', '如何启动企业后台', 'how do I start', 'demo account'],
    keywords: ['安装', 'pnpm install', '演示账号', 'admin@demo.local', '十分钟'],
  },
  'start-projects': {
    title: '启动各个项目',
    titleEn: 'Start each project',
    aliases: [
      '微前端要开几个终端',
      'how do I start admin',
      'storybook',
      'project-a',
      '启动命令',
      'showcase 怎么启动',
      '只启动 showcase',
    ],
    keywords: ['8080', '5200', '6008', 'filter', 'shell', 'showcase', 'admin-api'],
  },
  'multi-build': {
    title: '多构建方式',
    titleEn: 'Multiple builders',
    aliases: ['serve:dist 为什么看不到接口', 'vite 产物', 'webpack 产物', 'BUILD_TOOL'],
    keywords: ['dist-vite', 'dist-enterprise', 'preview:vite', '静态预览', '构建'],
  },
  'pluggable-config': {
    title: '可插拔配置',
    titleEn: 'Pluggable configuration',
    aliases: ['怎样从 Mock 切到真实登录', '注册表', 'route-policy', 'REACT_APP_USE_MOCK'],
    keywords: ['环境变量', 'ENTERPRISE_ENABLED', '模块清单', '真实租户', '配置'],
  },
  'scaffold-project': {
    title: '基于底座搭建工程',
    titleEn: 'Scaffold a project',
    aliases: ['生成项目后先改哪些文件', 'project:create', '新增业务模块', 'enterprise preset'],
    keywords: ['modules.ts', 'features', '脚手架', '扩展', 'orders'],
  },
  deploy: {
    title: '部署路径',
    titleEn: 'Deployment',
    aliases: ['为什么只发布页面还不能真实登录', 'pages', 'vercel', 'neon', 'docker'],
    keywords: ['静态前端', 'sqlite', '部署', 'PUBLIC_URL', 'compose'],
  },
  'quality-checks': {
    title: '二次开发检查',
    titleEn: 'Quality checks',
    aliases: ['加了一个页面后要跑哪些检查', 'typecheck', 'ci:quality', '新增页面'],
    keywords: ['契约', '单测', 'e2e', 'check:route-contract', 'test:coverage'],
  },
  boundaries: {
    title: '当前边界',
    titleEn: 'Current boundaries',
    aliases: ['现在能不能接 OIDC', '运行期插件', '页面模板', 'what is not implemented'],
    keywords: ['oidc', 'sso', '插件市场', 'mock', '尚未实现', '边界'],
  },
  'further-reading': {
    title: '继续阅读',
    titleEn: 'Further reading',
    aliases: ['销售模块该看哪份文档', '下一步看什么', 'which document'],
    keywords: ['getting_started', 'modules.md', 'enterprise.md', '阅读'],
  },
}

const BOUNDARY_FACTS = [
  '页面模板、内存 CRM 和通知目前只装配在 showcase。',
  'admin 真实模式装配 administration、sales 与 assistant；Mock 模式只装配 administration。',
  '当前没有运行期下载第三方插件，也没有插件沙箱。',
  'OIDC、SSO、邀请注册和账号关联尚未实现。',
  '静态 Pages 演示不提供真实助手。',
]

function read(relative) {
  return fs.readFileSync(path.join(root, relative), 'utf8')
}

function extractCommands(text, scripts) {
  const found = new Set()
  for (const match of text.matchAll(/`([^`]+)`/g)) {
    const value = match[1].trim()
    if (
      value.startsWith('pnpm ') ||
      value.startsWith('pnpm --filter') ||
      value.startsWith('pnpm exec ') ||
      value.startsWith('node ')
    )
      found.add(value)
  }
  for (const match of text.matchAll(/^(pnpm .+)$/gm)) found.add(match[1].trim())
  return [...found].filter((command) => {
    const script = /^pnpm run ([a-zA-Z0-9:_-]+)/.exec(command)?.[1]
    if (script) return script in scripts
    return true
  })
}

function extractPaths(text) {
  return [...new Set([...text.matchAll(/`((?:apps|packages|config|docs|server|scripts)\/[^`]+)`/g)].map((match) => match[1]))]
}

function extractDocs(text) {
  return [...new Set([...text.matchAll(/\(([^)]+\.md)(?:#[^)]+)?\)/g)].map((match) => match[1].replace(/^\.\.\//, 'docs/')))]
}

function splitFoundation(markdown) {
  const sections = new Map()
  const matches = [...markdown.matchAll(/^## (\d+)\. (.+)$/gm)]
  for (let index = 0; index < matches.length; index += 1) {
    const start = matches[index].index + matches[index][0].length
    const end = index + 1 < matches.length ? matches[index + 1].index : markdown.length
    sections.set(Number(matches[index][1]), {
      heading: matches[index][2].trim(),
      body: markdown.slice(start, end).trim(),
    })
  }
  return sections
}

export function buildAssistantKnowledge() {
  const foundation = read('docs/FOUNDATION.md')
  const reference = read('docs/reference/PROJECT_REFERENCE.md')
  const registry = JSON.parse(read('config/project-registry.json'))
  const routePolicy = JSON.parse(read('config/route-policy.json'))
  const enterprisePolicy = JSON.parse(read('config/route-policy.enterprise.json'))
  const scripts = JSON.parse(read('package.json')).scripts
  const parsed = splitFoundation(foundation)
  if (parsed.size !== 12) throw new Error(`FOUNDATION.md must contain 12 numbered sections, found ${parsed.size}`)

  const sections = SECTION_IDS.map((id, index) => {
    const source = parsed.get(index + 1)
    const meta = SECTION_META[id]
    if (!source) throw new Error(`Missing FOUNDATION section ${index + 1}`)
    const commands = extractCommands(source.body, scripts)
    return {
      id,
      title: meta.title,
      titleEn: meta.titleEn,
      questions: meta.aliases,
      aliases: meta.aliases,
      keywords: meta.keywords,
      summary: source.body.replace(/\s+/g, ' ').trim(),
      commands,
      paths: extractPaths(source.body),
      docs: extractDocs(source.body),
    }
  })

  const commands = [
    ...new Set([
      ...extractCommands(foundation, scripts),
      ...extractCommands(reference, scripts),
      ...Object.keys(scripts)
        .filter((name) => /^(dev|build|serve|preview|typecheck|check|test|api|project|ci)/.test(name))
        .map((name) => `pnpm run ${name}`),
    ]),
  ]
    .sort()
    .map((command) => ({ command, source: 'repository' }))

  return {
    foundation: { version: 1, sections },
    commands: { version: 1, commands },
    boundaries: {
      version: 1,
      facts: BOUNDARY_FACTS,
      section: sections.find((section) => section.id === 'boundaries'),
    },
    reading: {
      version: 1,
      section: sections.find((section) => section.id === 'further-reading'),
      projects: Object.keys(registry.projects),
      routes: {
        showcase: Object.keys(routePolicy),
        enterprise: Object.keys(enterprisePolicy),
      },
    },
  }
}

export function writeAssistantKnowledge(targetDir = knowledgeDir) {
  const pack = buildAssistantKnowledge()
  fs.mkdirSync(targetDir, { recursive: true })
  const files = {
    'foundation.json': pack.foundation,
    'commands.json': pack.commands,
    'boundaries.json': pack.boundaries,
    'reading.json': pack.reading,
  }
  for (const [name, value] of Object.entries(files)) {
    fs.writeFileSync(path.join(targetDir, name), `${JSON.stringify(value, null, 2)}\n`)
  }
  return pack
}

export function checkAssistantKnowledge(targetDir = knowledgeDir) {
  const pack = buildAssistantKnowledge()
  const expected = {
    'foundation.json': pack.foundation,
    'commands.json': pack.commands,
    'boundaries.json': pack.boundaries,
    'reading.json': pack.reading,
  }
  const issues = []
  for (const [name, value] of Object.entries(expected)) {
    const file = path.join(targetDir, name)
    if (!fs.existsSync(file)) {
      issues.push(`missing ${name}`)
      continue
    }
    const actual = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (JSON.stringify(actual) !== JSON.stringify(value)) issues.push(`${name} is stale`)
  }
  const ids = pack.foundation.sections.map((section) => section.id)
  if (JSON.stringify(ids) !== JSON.stringify(SECTION_IDS)) issues.push('foundation section ids are incomplete')
  return issues
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invoked) {
  if (process.argv.includes('--check')) {
    const issues = checkAssistantKnowledge()
    if (issues.length) {
      console.error(`[assistant-knowledge]\n${issues.join('\n')}`)
      process.exitCode = 1
    } else console.log('[assistant-knowledge] knowledge pack matches source contracts.')
  } else {
    writeAssistantKnowledge()
    console.log('[assistant-knowledge] wrote server/src/assistant/knowledge')
  }
}
