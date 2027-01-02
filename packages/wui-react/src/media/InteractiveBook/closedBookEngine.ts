/** Keep the shared closed-book renderer out of the reader bundle. */
export function loadClosedBookScene() {
  return import('./ClosedBookScene')
}

const CAPTURE_LIMIT = 3
let activeCaptures = 0
const captureWaiters: Array<() => void> = []

let toCanvasLoader: Promise<typeof import('html-to-image').toCanvas> | undefined

function loadToCanvas() {
  toCanvasLoader ??= import('html-to-image').then((module) => module.toCanvas)
  return toCanvasLoader
}

/** Rasterize the front, back and spine together after one loader hit. */
export async function rasterizeClosedBookFaces(nodes: HTMLElement[], pixelRatio: number) {
  const toCanvas = await loadToCanvas()
  return Promise.all(nodes.map((node) => toCanvas(node, { pixelRatio })))
}

/** Capture closed-book faces a few at a time so a full shelf does not stall the main thread. */
export function enqueueClosedBookCapture<T>(task: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const run = () => {
      activeCaptures += 1
      task()
        .then(resolve, reject)
        .finally(() => {
          activeCaptures -= 1
          captureWaiters.shift()?.()
        })
    }
    if (activeCaptures < CAPTURE_LIMIT) run()
    else captureWaiters.push(run)
  })
}
