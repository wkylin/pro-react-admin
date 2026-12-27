import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path'
import ts from 'typescript'

// These are the application entry points, not a hand-maintained module list.
// Walk the emitted imports so a new runtime dependency cannot be silently
// omitted when the enterprise service grows.
export const runtimeEntrypoints = [
  'apps/admin-api/src/bootstrap/vercel.mts',
  'apps/admin-api/src/transport/vercel/resource-stream.mts',
]

function within(root, path) {
  const part = relative(root, path)
  return part !== '..' && !part.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) && !isAbsolute(part)
}

function emittedPath(path) {
  return path.endsWith('.mts') ? path.slice(0, -4) + '.mjs' : path.endsWith('.ts') ? path.slice(0, -3) + '.js' : path
}

function relativeDependencies(file, content) {
  const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS)
  const dependencies = new Set()
  const visit = (node) => {
    let argument
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) argument = node.moduleSpecifier
    else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require')) &&
      node.arguments.length === 1
    )
      argument = node.arguments[0]
    if (argument && ts.isStringLiteralLike(argument) && argument.text.startsWith('.')) dependencies.add(argument.text)
    ts.forEachChild(node, visit)
  }
  visit(source)
  return dependencies
}

function findSource(importer, specifier, originalDependencies) {
  const target = resolve(dirname(importer), specifier)
  // .mts/.ts imports in compiled ESM are rewritten to .mjs/.js. Prefer the
  // actual source even if a stale generated output happens to exist locally.
  const source = target.endsWith('.mjs')
    ? target.slice(0, -4) + '.mts'
    : target.endsWith('.js')
      ? target.slice(0, -3) + '.ts'
      : target
  const original = specifier.endsWith('.mjs')
    ? specifier.slice(0, -4) + '.mts'
    : specifier.endsWith('.js')
      ? specifier.slice(0, -3) + '.ts'
      : specifier
  if (originalDependencies.has(original) && original !== specifier && !existsSync(source)) {
    throw new Error(`Missing runtime source: ${original}`)
  }
  return existsSync(source) ? source : target
}

export function prepareRuntimeGraph({ root, outputRoot = root, entries = runtimeEntrypoints }) {
  root = resolve(root)
  outputRoot = resolve(outputRoot)
  const queue = entries.map((entry) => resolve(root, entry))
  const visited = new Set()
  const generated = []
  while (queue.length) {
    const input = queue.shift()
    if (visited.has(input)) continue
    if (!within(root, input) || !existsSync(input))
      throw new Error(`Missing or invalid runtime source: ${relative(root, input)}`)
    visited.add(input)
    const extension = extname(input)
    const source = readFileSync(input, 'utf8')
    const originalDependencies = relativeDependencies(input, source)
    let content = source
    if (extension === '.mts' || extension === '.ts') {
      const result = ts.transpileModule(source, {
        fileName: input,
        reportDiagnostics: true,
        compilerOptions: {
          target: ts.ScriptTarget.ES2023,
          module: extension === '.mts' ? ts.ModuleKind.NodeNext : ts.ModuleKind.ESNext,
          rewriteRelativeImportExtensions: true,
        },
      })
      const errors = result.diagnostics?.filter((item) => item.category === ts.DiagnosticCategory.Error) ?? []
      if (errors.length)
        throw new Error(`Cannot build ${relative(root, input)}: ${errors.map((item) => item.messageText).join('; ')}`)
      content = result.outputText
      generated.push(relative(root, emittedPath(input)))
    }
    const destination = resolve(outputRoot, relative(root, emittedPath(input)))
    if (!within(outputRoot, destination)) throw new Error('Invalid runtime output path')
    if (input !== destination) {
      mkdirSync(dirname(destination), { recursive: true })
      writeFileSync(destination, content)
    }
    for (const dependency of relativeDependencies(input, content)) {
      // Preserve original CJS imports that still point to a source .mts file.
      // Vercel traces these static require calls; the production router injects
      // the generated BusinessError so the legacy require is not executed.
      const target = findSource(input, dependency, originalDependencies)
      queue.push(target)
      if (dependency.endsWith('.mts') && extension === '.cjs' && outputRoot !== root) {
        const copy = resolve(outputRoot, relative(root, target))
        mkdirSync(dirname(copy), { recursive: true })
        writeFileSync(copy, readFileSync(target))
      }
    }
  }
  return { generated: generated.sort(), sources: [...visited].map((file) => relative(root, file)).sort() }
}
