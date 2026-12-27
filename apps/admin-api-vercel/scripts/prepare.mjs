import { resolve } from 'node:path'
import ts from 'typescript'
import { prepareRuntimeGraph } from './runtime-graph.mjs'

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
prepareRuntimeGraph({ root })
