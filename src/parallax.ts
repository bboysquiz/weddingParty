import type { WeddingVariant } from './design/variant-types'

const ns = 'http://www.w3.org/2000/svg'
const smoothing = 16
export const photoParallaxOffset = 24

const sectionOffsets = {
  hero: [0, -68],
  intro: [0, -62],
  venue: [44, -44],
  dress: [72, -10],
  gifts: [8, -62],
  rsvp: [56, -18],
  contacts: [12, -56],
  timer: [38, -54],
} as const
type Section = keyof typeof sectionOffsets
type ArtworkBounds = [left: number, top: number, right: number, bottom: number]

interface MotionTrack {
  section: Section
  targets: (HTMLElement | SVGGraphicsElement)[]
  top: number
  bottom: number
  from: number
  to: number
  start: number
  distance: number
  applied: number
}

interface PhotoLayer {
  panel: HTMLDivElement
  sheet: SVGSVGElement
  placement: SVGGElement
  node: SVGGraphicsElement
  parent: SVGGraphicsElement
  behind: boolean
}

export function animateParallax(svg: SVGSVGElement, canvas: HTMLElement, variant: WeddingVariant) {
  const host = svg.parentElement!
  const scene = svg.querySelector(':scope > g')!
  const originalLayers = Array.from(scene.children)
  const viewport = svg.getBoundingClientRect()
  const scale = viewport.width / svg.viewBox.baseVal.width
  const sceneInverse = svg.getScreenCTM()!.inverse()
  const { venueStart, venueEnd, rsvpTop } = variant.sectionText
  const [, submitTop, , submitHeight] = variant.targets.find(target => target.kind === 'submit')!.bounds
  const timer = variant.curtains[3]
  const tracks: MotionTrack[] = []
  const sections = new Map<Section, SVGGraphicsElement[]>()
  const groups: { sheet: SVGSVGElement; layers: Element[] }[] = []
  const photos: PhotoLayer[] = []

  function measure(artwork: Element[]): ArtworkBounds {
    const bounds = artwork.map(node => (node.querySelector('[data-name-placeholder]') || node).getBoundingClientRect())
    return [
      (Math.min(...bounds.map(box => box.left)) - viewport.left) / scale,
      (Math.min(...bounds.map(box => box.top)) - viewport.top) / scale,
      (Math.max(...bounds.map(box => box.right)) - viewport.left) / scale,
      (Math.max(...bounds.map(box => box.bottom)) - viewport.top) / scale,
    ]
  }

  function makeSheet([left, top, right, bottom]: ArtworkBounds, originX = 0, originY = 0) {
    const width = right - left
    const height = bottom - top
    const sheet = document.createElementNS(ns, 'svg')
    sheet.setAttribute('aria-hidden', 'true')
    sheet.setAttribute('fill', svg.getAttribute('fill') ?? 'none')
    sheet.setAttribute('viewBox', `${left} ${top} ${width} ${height}`)
    sheet.setAttribute('width', String(width))
    sheet.setAttribute('height', String(height))
    sheet.style.cssText = `position:absolute;left:${left - originX}px;top:${top - originY}px`
    return sheet
  }

  function photoBounds(node: SVGGraphicsElement, section: Section): ArtworkBounds {
    if (section === 'timer') return measure([svg.querySelector('rect[fill="url(#timer-backdrop)"]')!])
    const frame = node.closest<SVGGraphicsElement>('[clip-path]')!
    const clip = frame.getAttribute('clip-path')!.slice(5, -1)
    const rect = svg.querySelector<SVGRectElement>(`[id="${clip}"] rect`)!
    const matrix = sceneInverse.multiply(frame.getScreenCTM()!)
    const topLeft = new DOMPoint(rect.x.baseVal.value, rect.y.baseVal.value).matrixTransform(matrix)
    const bottomRight = new DOMPoint(rect.x.baseVal.value + rect.width.baseVal.value, rect.y.baseVal.value + rect.height.baseVal.value).matrixTransform(matrix)
    return [topLeft.x, topLeft.y, bottomRight.x, bottomRight.y]
  }

  function sectionFor(node: SVGGraphicsElement, y: number): Section {
    if (node.hasAttribute('data-parallax-from-top')) return 'hero'
    if (y < venueStart) return 'intro'
    if (y <= venueEnd) return 'venue'
    if (y < rsvpTop) return 'gifts'
    if (y <= submitTop + submitHeight) return 'rsvp'
    if (y < timer.top + timer.height / 2) return 'contacts'
    return 'timer'
  }

  function addTrack(section: Section, targets: MotionTrack['targets'], [, top, , bottom]: ArtworkBounds, [from, to]: readonly [number, number]) {
    tracks.push({ section, targets, top: top * scale, bottom: bottom * scale, from, to, start: 0, distance: 1, applied: NaN })
  }

  for (const layer of variant.layers) {
    if (layer.background) continue
    const node = scene.querySelector<SVGGraphicsElement>(`[data-variant-layer="${layer.index}"]`)
    if (!node) continue
    const section = sectionFor(node, layer.centerY)
    if (!sections.has(section)) sections.set(section, [])
    sections.get(section)!.push(node)
  }
  for (const section of Object.keys(sectionOffsets) as Section[]) {
    const artwork = sections.get(section) ?? []
    const targets: MotionTrack['targets'] = Array.from(canvas.querySelectorAll<HTMLElement>(`[data-parallax-content="${section}"]`))
    if (!artwork.length && !targets.length) continue
    const bounds = measure(artwork.length ? artwork : targets)
    if (artwork.length) {
      const [left, top, right, bottom] = bounds
      const sheet = makeSheet([left - 12, top - 12, right + 12, bottom + 12])
      sheet.dataset.parallaxSection = section
      const layers = artwork.map(node => {
        let root: Element = node
        while (root.parentElement !== scene) root = root.parentElement!
        return root
      })
      groups.push({ sheet, layers })
      targets.push(sheet)
    }
    const [from, to] = sectionOffsets[section]
    const offset = section === 'timer' ? 50 / scale : 0
    addTrack(section, targets, bounds, [from + offset, to + offset])
  }
  for (const node of scene.querySelectorAll<SVGGraphicsElement>('[data-parallax-photo]')) {
    const section = node.dataset.parallaxPhoto as Section
    const bounds = photoBounds(node, section)
    const [left, top, right, bottom] = bounds
    const sheet = makeSheet([left, top - photoParallaxOffset, right, bottom + photoParallaxOffset], left, top)
    const panel = document.createElement('div')
    panel.style.cssText = `position:absolute;overflow:hidden;left:${left}px;top:${top}px;width:${right - left}px;height:${bottom - top}px`
    const parent = node.parentNode as SVGGraphicsElement
    const matrix = sceneInverse.multiply(parent.getScreenCTM()!)
    const placement = document.createElementNS(ns, 'g')
    placement.setAttribute('transform', `matrix(${matrix.a} ${matrix.b} ${matrix.c} ${matrix.d} ${matrix.e} ${matrix.f})`)
    photos.push({ panel, sheet, placement, node, parent, behind: section !== 'timer' })
    addTrack(section, [sheet], bounds, [section === 'hero' ? 0 : photoParallaxOffset, -photoParallaxOffset])
  }

  // Move each bounded SVG as a whole so scrolling can reuse the rendered artwork.
  const base = scene.querySelector<SVGRectElement>('rect[data-variant-layer="0"]')!
  host.style.backgroundColor = base.getAttribute('fill')!
  base.style.visibility = 'hidden'
  for (const { panel, sheet, placement, node, behind } of photos) {
    placement.append(node)
    sheet.append(placement)
    panel.append(sheet)
    if (behind) svg.before(panel)
    else host.append(panel)
  }
  for (const { sheet, layers } of groups) {
    sheet.append(...layers)
    host.append(sheet)
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let pageTop = viewport.top + window.scrollY
  let scroll = window.scrollY
  let frame = 0
  let previousTime = 0
  function updateRanges() {
    const viewportHeight = window.innerHeight
    pageTop = canvas.getBoundingClientRect().top + window.scrollY
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - viewportHeight - pageTop)
    for (const track of tracks) {
      const end = Math.max(0, Math.min(maxScroll, track.bottom - (track.section === 'hero' ? 0 : viewportHeight * 0.12)))
      const enter = track.section === 'hero' ? 0 : track.top - viewportHeight * 0.85
      // Even at the bottom of the page, give the countdown room to ease into position.
      const start = track.section === 'timer' ? Math.min(enter, end - viewportHeight * 0.34) : enter
      track.start = Math.max(0, Math.min(start, end))
      track.distance = Math.max(1, end - track.start)
    }
  }

  function paint(now: number, immediate = false) {
    frame = 0
    const goal = window.scrollY
    const elapsed = previousTime ? Math.min((now - previousTime) / 1000, 0.1) : 1 / 60
    scroll += (goal - scroll) * (immediate ? 1 : 1 - Math.exp(-smoothing * elapsed))
    const settled = Math.abs(goal - scroll) < 0.05
    if (settled) scroll = goal
    previousTime = now

    // One smoothed scroll position drives both the artwork and the actual controls.
    for (const track of tracks) {
      const progress = Math.max(0, Math.min(1, (scroll - pageTop - track.start) / track.distance))
      const eased = progress * progress * (3 - 2 * progress)
      const offset = reducedMotion.matches ? 0 : Math.round((track.from + (track.to - track.from) * eased) * 100) / 100
      if (offset === track.applied) continue
      track.applied = offset
      for (const target of track.targets) target.style.transform = `translate3d(0, ${offset}px, 0)`
    }

    if (!settled && !document.hidden && !reducedMotion.matches) frame = requestAnimationFrame(paint)
    else previousTime = 0
  }
  function schedule() {
    if (!frame && !document.hidden && !reducedMotion.matches) frame = requestAnimationFrame(paint)
  }
  function resize() {
    updateRanges()
    schedule()
  }
  function changeMotion() {
    cancelAnimationFrame(frame)
    paint(performance.now(), true)
  }
  function changeVisibility() {
    if (document.hidden) {
      cancelAnimationFrame(frame)
      frame = 0
      previousTime = 0
    } else schedule()
  }
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', changeVisibility)
  reducedMotion.addEventListener('change', changeMotion)
  updateRanges()
  paint(performance.now(), true)

  return () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', resize)
    document.removeEventListener('visibilitychange', changeVisibility)
    reducedMotion.removeEventListener('change', changeMotion)
    for (const track of tracks) {
      for (const target of track.targets) target.style.removeProperty('transform')
    }
    for (const { panel, node, parent } of photos) {
      parent.append(node)
      panel.remove()
    }
    scene.replaceChildren(...originalLayers)
    for (const { sheet } of groups) sheet.remove()
    base.style.removeProperty('visibility')
    host.style.removeProperty('background-color')
  }
}
