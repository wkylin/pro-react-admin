import fs from 'node:fs/promises'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import type { Plugin } from 'vite'

export function buildStats(filename: string, project: string): Plugin {
  return {
    name: 'vite-build-stats',
    async generateBundle(_options, bundle) {
      const initial = new Set<string>()
      const visit = (name: string) => {
        if (initial.has(name)) return
        initial.add(name)
        const chunk = bundle[name]
        if (chunk?.type !== 'chunk') return
        chunk.imports.forEach(visit)
        chunk.viteMetadata?.importedCss.forEach((css: string) => initial.add(css))
      }
      Object.values(bundle)
        .filter((item) => item.type === 'chunk' && item.isEntry)
        .forEach((item) => visit(item.fileName))
      const assets = Object.values(bundle).map((item) => {
        const contents = item.type === 'chunk' ? item.code : item.source
        return {
          name: item.fileName,
          size: Buffer.byteLength(contents),
          ...(initial.has(item.fileName) && /\.(?:js|css)$/i.test(item.fileName)
            ? { gzipSize: gzipSync(contents).byteLength }
            : {}),
        }
      })
      const destination = path.resolve(filename)
      await fs.mkdir(path.dirname(destination), { recursive: true })
      await fs.writeFile(destination, JSON.stringify({ project, assets, initialAssets: [...initial] }, null, 2) + '\n')
    },
  }
}
