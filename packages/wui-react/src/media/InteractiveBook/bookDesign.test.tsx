import { resolveBookDesign, resolveBookDesignFields } from './bookDesign'
import { resolveBookJacketArtwork } from './BookDustJacket'
import type { InteractiveBookProps } from './index'

test('public props expose only the unified design for book appearance', () => {
  type OldAppearanceKeys = Extract<
    keyof InteractiveBookProps,
    'coverImage' | 'backCoverImage' | 'binding' | 'dustJacket' | 'frontMatter' | 'backMatter' | 'pageBackground'
  >
  const onlyUnifiedDesign: OldAppearanceKeys extends never ? true : false = true
  expect(onlyUnifiedDesign).toBe(true)
})

test('unified design resolves named parts and lets each binding page override shared defaults', () => {
  const props = resolveBookDesign({
    pages: [],
    design: {
      frontCover: { image: '/front.jpg', title: '封面标题', color: '#112233', textured: true },
      backCover: { image: '/back.jpg', title: '封底标题' },
      spine: { title: '书脊', background: 'url(spine.jpg)' },
      paper: { background: 'url(paper.jpg)', thickness: 36 },
      binding: { spine: 'flat', overhang: 4 },
      bindingPages: {
        defaults: { background: 'url(default.jpg)', color: '#123456', pattern: 'grid' },
        frontInsideCover: { title: '前内封', backgroundColor: '#abcdef', content: null },
        backInsideCover: { title: '后内封', background: 'url(back-inside.jpg)' },
      },
      jacket: { artwork: '/jacket.jpg', height: '35%', frontFlap: { title: '前勒口' } },
    },
  })
  expect(props.coverImage).toBe('/front.jpg')
  expect(props.coverTitle).toBe('封面标题')
  expect(props.coverColor).toBe('#112233')
  expect(props.backCoverImage).toBe('/back.jpg')
  expect(props.spineTitle).toBe('书脊')
  expect(props.pageBackground).toBe('url(paper.jpg)')
  expect(props.binding).toEqual({ spine: 'flat', overhang: 4 })
  expect(props.frontMatter && props.frontMatter.insideCover).toEqual({
    title: '前内封',
    content: null,
    backgroundColor: '#abcdef',
    color: '#123456',
    pattern: 'grid',
  })
  expect(props.backMatter && props.backMatter.insideCover).toMatchObject({
    title: '后内封',
    background: 'url(back-inside.jpg)',
  })
  expect(props.dustJacket && props.dustJacket.artwork).toBe('/jacket.jpg')
})

test('unified design can disable front matter, back matter and jacket', () => {
  const props = resolveBookDesign({ pages: [], design: { frontMatter: false, backMatter: false, jacket: false } })
  expect(props.frontMatter).toBe(false)
  expect(props.backMatter).toBe(false)
  expect(props.dustJacket).toBe(false)
})

test('disabled binding pages stay absent when other pages inherit shared styling', () => {
  const props = resolveBookDesign({
    design: {
      bindingPages: {
        defaults: { color: '#123456' },
        frontEndpaper: false,
        backInsideCover: false,
      },
    },
  })
  expect(props.frontMatter).toMatchObject({ insideCover: { color: '#123456' }, endpaper: false })
  expect(props.backMatter).toMatchObject({ insideCover: false, endpaper: { color: '#123456' } })
})

test('old top-level appearance fields no longer configure the renderer', () => {
  const oldInput = {
    pages: [],
    coverImage: '/old.jpg',
    dustJacket: { color: 'red' },
  } as unknown as InteractiveBookProps
  const props = resolveBookDesign(oldInput)
  expect(props.coverImage).toBeUndefined()
  expect(props.dustJacket).toBeUndefined()
})

test('a single jacket artwork is split across all five surfaces', () => {
  const artwork = resolveBookJacketArtwork({ artwork: '/jacket.jpg', artworkOverlay: 'rgba(0,0,0,.2)' })!
  for (const background of Object.values(artwork)) {
    expect(background).toContain('url("/jacket.jpg")')
    expect(background).toContain('linear-gradient(rgba(0,0,0,.2), rgba(0,0,0,.2))')
    expect(background).toContain('var(--page-width)')
  }
  expect(new Set(Object.values(artwork)).size).toBe(5)
  expect(resolveBookJacketArtwork({})).toBeUndefined()
})

test('paper gutter lighting options resolve from design.paper', () => {
  const props = resolveBookDesign({
    pages: [],
    design: { paper: { curvature: 0.8, gutterDepth: 0.4 } },
  })
  expect(props.paperCurvature).toBe(0.8)
  expect(props.paperGutterDepth).toBe(0.4)
  expect(resolveBookDesign({ pages: [] }).paperCurvature).toBeUndefined()
})

test('design resolution can be memoized independently from interaction props', () => {
  const design = { paper: { fontSize: 18 }, spine: { jointArtwork: 'cover' as const } }
  const fields = resolveBookDesignFields(design)
  expect(fields).not.toHaveProperty('pages')
  expect(fields.paperColor).toBeUndefined()
  expect(fields.spineJointArtwork).toBe('cover')
  const resolved = resolveBookDesign({ pages: [], design })
  expect(resolved.spineJointArtwork).toBe('cover')
})
