import { throttle } from 'lodash'

export type PreviewFitScaleValue = {
  width: number
  height: number
}

export type PreviewFitScaleController = {
  calcRate: () => void
  windowResize: () => void
  unWindowResize: () => void
}

const previewFitScale = (
  width: number,
  height: number,
  scaleDom: HTMLElement | null,
  callback?: (scale: PreviewFitScaleValue) => void
): PreviewFitScaleController => {
  const baseWidth = width
  const baseHeight = height

  const scale: PreviewFitScaleValue = {
    width: 1,
    height: 1,
  }

  const baseProportion = Number.parseFloat((baseWidth / baseHeight).toFixed(5))
  const calcRate = (): void => {
    const currentRate = Number.parseFloat((window.innerWidth / window.innerHeight).toFixed(5))
    if (scaleDom) {
      if (currentRate > baseProportion) {
        scale.width = Number.parseFloat(((window.innerHeight * baseProportion) / baseWidth).toFixed(5))
        scale.height = Number.parseFloat((window.innerHeight / baseHeight).toFixed(5))
        scaleDom.style.transform = `scale(${scale.width > 1 ? 1 : scale.width}, ${scale.height > 1 ? 1 : scale.height})`
      } else {
        scale.height = Number.parseFloat((window.innerWidth / baseProportion / baseHeight).toFixed(5))
        scale.width = Number.parseFloat((window.innerWidth / baseWidth).toFixed(5))
        scaleDom.style.transform = `${scale.width > 1 ? 1 : scale.width}, ${scale.height > 1 ? 1 : scale.height}`
      }
      if (callback) callback(scale)
    }
  }

  const resize = throttle(() => {
    calcRate()
  }, 200)

  const windowResize = (): void => {
    window.addEventListener('resize', resize)
  }

  const unWindowResize = (): void => {
    window.removeEventListener('resize', resize)
  }

  return {
    calcRate,
    windowResize,
    unWindowResize,
  }
}

export default previewFitScale
