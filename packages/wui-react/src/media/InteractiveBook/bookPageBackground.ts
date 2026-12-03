/** Prefer illustrations not yet used in this book, then avoid the preceding page if exhausted. */
export function resolvePageBackground(
  background: string | readonly string[] | undefined,
  pageIndex: number,
  previousBackground?: string,
  usedBackgrounds?: ReadonlySet<string>
): string | undefined {
  if (typeof background === 'string') return background
  if (!background) return undefined
  if (background.length === 0) return undefined
  const preferred = background[pageIndex % background.length]
  if (usedBackgrounds) {
    const unused = [
      ...background.slice(pageIndex % background.length),
      ...background.slice(0, pageIndex % background.length),
    ].find((item) => !usedBackgrounds.has(item))
    if (unused !== undefined) return unused
  }
  return preferred === previousBackground
    ? (background.find((item) => item !== previousBackground) ?? preferred)
    : preferred
}
