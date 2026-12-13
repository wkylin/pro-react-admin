import { useState } from 'react'

const useCycle = <T,>(options: readonly T[], defaultValue?: T) => {
  if (!options.length) throw new Error('useCycle requires at least one option')
  const [index, setIndex] = useState(defaultValue === undefined ? 0 : undefined)
  const next = () => setIndex((i) => ((i ?? -1) + 1) % options.length)

  return [index === undefined && defaultValue !== undefined ? defaultValue : options[index ?? 0], next] as const
}

// const values[] = [398.43, -3243.5, 1435237]
// const [value, cycleValue] = useCycle(values);

export default useCycle
