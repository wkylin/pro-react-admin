import batchStyles from '../batch-c.module.less'
void batchStyles
import React, { memo, useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import clsx from 'clsx'

export type SparkleColors = {
  first: string
  second: string
}

type SparkleData = {
  id: string
  x: string
  y: string
  color: string
  delay: number
  scale: number
  expiresAt: number
}

export type SparklesTextProps = Omit<React.ComponentPropsWithoutRef<'div'>, 'children'> & {
  text: React.ReactNode
  colors?: SparkleColors
  sparklesCount?: number
}

export type SparkleProps = Omit<SparkleData, 'expiresAt'>

const SparklesText = ({
  text,
  colors = { first: '#9E7AFF', second: '#FE8BBB' },
  className,
  style,
  sparklesCount = 10,
  ...props
}: SparklesTextProps) => {
  const [sparkles, setSparkles] = useState<SparkleData[]>([])
  const nextId = useRef(0)
  const sparkleStyles: React.CSSProperties & Record<'--sparkles-first-color' | '--sparkles-second-color', string> = {
    '--sparkles-first-color': colors.first,
    '--sparkles-second-color': colors.second,
  }

  useEffect(() => {
    const generateStar = (now: number): SparkleData => {
      const starX = `${Math.random() * 100}%`
      const starY = `${Math.random() * 100}%`
      const color = Math.random() > 0.5 ? colors.first : colors.second
      const delay = Math.random() * 2
      const scale = Math.random() * 1 + 0.3
      const expiresAt = now + (Math.random() * 10 + 5) * 1000
      const id = String(++nextId.current)
      return { id, x: starX, y: starY, color, delay, scale, expiresAt }
    }

    let current = Array.from({ length: Math.min(500, Math.max(0, sparklesCount)) }, () => generateStar(Date.now()))
    let timer: ReturnType<typeof setTimeout> | undefined
    const scheduleNext = () => {
      if (!current.length) return
      const nearest = Math.min(...current.map((star) => star.expiresAt))
      timer = setTimeout(
        () => {
          const now = Date.now()
          let changed = false
          current = current.map((star) => {
            if (star.expiresAt > now) return star
            changed = true
            return generateStar(now)
          })
          if (changed) setSparkles(current)
          scheduleNext()
        },
        // Coalesce nearby expirations; a dense set cannot update more than
        // once per 100 ms, matching the maximum rate of the old interval.
        Math.max(100, Math.ceil(nearest - Date.now()))
      )
    }

    setSparkles(current)
    scheduleNext()

    return () => clearTimeout(timer)
  }, [colors.first, colors.second, sparklesCount])

  return (
    <div className={clsx('text', className)} {...props} style={{ ...sparkleStyles, ...style }}>
      <span className="wui-c-d89972fe wui-c-bb0c4bfc">
        {sparkles.map((sparkle) => (
          <Sparkle key={sparkle.id} {...sparkle} />
        ))}
        <i>{text}</i>
      </span>
    </div>
  )
}

const Sparkle = memo(({ x, y, color, delay, scale }: SparkleProps) => {
  return (
    <motion.svg
      aria-hidden="true"
      className="wui-c-a4326536 wui-c-da4dbfbc wui-c-145745bf"
      initial={{ opacity: 0, left: x, top: y }}
      animate={{
        opacity: [0, 1, 0],
        scale: [0, scale, 0],
        rotate: [75, 120, 150],
      }}
      transition={{ duration: 0.8, repeat: Infinity, delay }}
      width="21"
      height="21"
      viewBox="0 0 21 21"
    >
      <path
        d="M9.82531 0.843845C10.0553 0.215178 10.9446 0.215178 11.1746 0.843845L11.8618 2.72026C12.4006 4.19229 12.3916 6.39157 13.5 7.5C14.6084 8.60843 16.8077 8.59935 18.2797 9.13822L20.1561 9.82534C20.7858 10.0553 20.7858 10.9447 20.1561 11.1747L18.2797 11.8618C16.8077 12.4007 14.6084 12.3916 13.5 13.5C12.3916 14.6084 12.4006 16.8077 11.8618 18.2798L11.1746 20.1562C10.9446 20.7858 10.0553 20.7858 9.82531 20.1562L9.13819 18.2798C8.59932 16.8077 8.60843 14.6084 7.5 13.5C6.39157 12.3916 4.19225 12.4007 2.72023 11.8618L0.843814 11.1747C0.215148 10.9447 0.215148 10.0553 0.843814 9.82534L2.72023 9.13822C4.19225 8.59935 6.39157 8.60843 7.5 7.5C8.60843 6.39157 8.59932 4.19229 9.13819 2.72026L9.82531 0.843845Z"
        fill={color}
      />
    </motion.svg>
  )
})

export default SparklesText
