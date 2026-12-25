import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ts from 'typescript'

const root = resolve(import.meta.dirname, '../../..')
const tsconfigPath = resolve(root, 'apps/admin-api-vercel/tsconfig.json')
const configFile = ts.readConfigFile(tsconfigPath, ts.sys.readFile)
if (configFile.error) throw new Error(ts.flattenDiagnosticMessageText(configFile.error.messageText, '\n'))
const config = ts.parseJsonConfigFileContent(configFile.config, ts.sys, resolve(root, 'apps/admin-api-vercel'))
const program = ts.createProgram(config.fileNames, { ...config.options, noEmit: true })
const diagnostics = [...config.errors, ...ts.getPreEmitDiagnostics(program)]
if (diagnostics.length) {
  process.stderr.write(
    ts.formatDiagnosticsWithColorAndContext(diagnostics, {
      getCanonicalFileName: (file) => file,
      getCurrentDirectory: () => root,
      getNewLine: () => '\n',
    })
  )
  process.exit(1)
}
const sources = [
  'server/src/enterprise/postgres-runtime.mts',
  'server/src/enterprise/postgres-store.mts',
  'server/src/enterprise/postgres-schema.mts',
  'server/src/enterprise/postgres-service.mts',
  'server/src/enterprise/postgres-events.mts',
  'server/src/enterprise/domain.mts',
  'server/src/enterprise/crm.mts',
  'server/src/enterprise/crm-schema.mts',
  'server/src/enterprise/assistant-schema.mts',
  'server/src/enterprise/totp.mts',
  'packages/auth/src/accessDecision.ts',
  'apps/admin-api/src/bootstrap/vercel.mts',
  'apps/admin-api/src/transport/vercel/resource-stream.mts',
]

for (const source of sources) {
  const input = resolve(root, source)
  const output = input.replace(/\.mts$/, '.mjs').replace(/\.ts$/, '.js')
  const result = ts.transpileModule(readFileSync(input, 'utf8'), {
    fileName: input,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2023,
      module: source.endsWith('.mts') ? ts.ModuleKind.NodeNext : ts.ModuleKind.ESNext,
      rewriteRelativeImportExtensions: true,
    },
  })
  const errors = result.diagnostics?.filter((item) => item.category === ts.DiagnosticCategory.Error) ?? []
  if (errors.length) throw new Error(`Cannot build ${source}: ${errors.map((item) => item.messageText).join('; ')}`)
  writeFileSync(output, result.outputText)
}
