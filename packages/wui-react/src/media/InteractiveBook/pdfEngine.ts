import type * as pdfjs from 'pdfjs-dist'

export function configurePdfWorker(engine: typeof pdfjs, workerUrl: string): void {
  const options = engine.GlobalWorkerOptions
  // Configure the same API instance that creates the document; leave host-owned
  // workers and URLs alone.
  if (!options.workerPort && (!options.workerSrc || options.workerSrc === 'pdf.worker.mjs'))
    options.workerSrc = workerUrl
}

// Keep native PDF.js loading outside render and independently mockable in lifecycle tests.
export async function loadPdfEngine(): Promise<typeof pdfjs> {
  // API and worker must resolve from the same package. A wrapper's nested PDF.js
  // can use a different worker protocol even within the same major version.
  const engine = await import('pdfjs-dist')
  configurePdfWorker(engine, new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString())
  return engine
}
