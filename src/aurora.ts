import { patternImage } from './section-backgrounds'

const ns = 'http://www.w3.org/2000/svg'

function createCurtain(rect: SVGRectElement, index: number, viewport: DOMRect) {
  const source = patternImage(rect)
  const matrix = source?.use.transform.baseVal.consolidate()?.matrix
  if (!source || !matrix) return

  const bounds = rect.getBoundingClientRect()
  const visibleLeft = Math.max(bounds.left, viewport.left)
  const visibleRight = Math.min(bounds.right, viewport.right)
  const visibleWidth = visibleRight - visibleLeft
  if (visibleWidth <= 0 || bounds.height <= 0) return

  // Some mobile frames use a texture wider than the viewport.
  const flipped = rect.transform.baseVal.numberOfItems > 0 && rect.transform.baseVal.getItem(0).matrix.a < 0
  const start = (flipped ? bounds.right - visibleRight : visibleLeft - bounds.left) / bounds.width
  const fraction = visibleWidth / bounds.width
  const designWidth = rect.width.baseVal.value
  // The textures are already soft. A bounded raster keeps the drawing cost
  // stable on high-DPI phones and ultrawide screens.
  const pixelRatio = Math.min(window.devicePixelRatio, 1, 1152 / visibleWidth, 384 / bounds.height)
  const width = Math.max(1, Math.round(visibleWidth * pixelRatio))
  const height = Math.max(2, Math.round(bounds.height * pixelRatio))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.style.cssText = 'display:block;width:100%;height:100%'
  const context = canvas.getContext('2d')
  if (!context) return

  const overlay = document.createElementNS(ns, 'foreignObject')
  for (const attribute of ['y', 'height', 'transform']) {
    const value = rect.getAttribute(attribute)
    if (value !== null) overlay.setAttribute(attribute, value)
  }
  overlay.setAttribute('x', String(rect.x.baseVal.value + start * designWidth))
  overlay.setAttribute('width', String(fraction * designWidth))
  overlay.dataset.auroraRegion = String(index)
  overlay.dataset.auroraActive = 'false'
  overlay.style.display = 'none'
  overlay.append(canvas)
  rect.after(overlay)

  const middle = Math.round(height / 2)
  const strength = Math.min(0.17, 72 / rect.height.baseVal.value) * height
  const count = Math.min(88, Math.ceil(width / 7))
  const strips = Array.from({ length: count }, (_, column) => {
    const left = Math.round(column * width / count)
    const right = Math.round((column + 1) * width / count)
    const position = (start + (left + right) * fraction / (2 * width)) * designWidth
    return { left, width: right - left, position }
  })
  const phase = index * 1.7
  const imageX = (Number(source.pattern.getAttribute('x')) + matrix.e - start) * width / fraction
  const imageY = (Number(source.pattern.getAttribute('y')) + matrix.f) * height
  const imageWidth = source.width * matrix.a * width / fraction
  const imageHeight = source.height * matrix.d * height
  let texture: HTMLCanvasElement | undefined

  function prepare(image: HTMLImageElement) {
    const bitmap = document.createElement('canvas')
    bitmap.width = width
    bitmap.height = height
    const buffer = bitmap.getContext('2d')
    if (!buffer) return false
    buffer.drawImage(image, imageX, imageY, imageWidth, imageHeight)
    texture = bitmap
    return true
  }

  const draw = (now: number) => {
    if (!texture) return

    const time = now / 1000
    const slide = Math.sin(time / 0.8 + phase) * 64 + Math.sin(time / 1.7 + phase * 0.7) * 24
    const lift = 0.18 * Math.sin(time * 1.32 + phase)
    context.clearRect(0, 0, width, height)
    for (const strip of strips) {
      const bend = 0.48 * Math.sin((strip.position + slide) * 0.012 + phase)
        + 0.34 * Math.sin((strip.position - slide * 0.65) * 0.0068 - time * 0.85 + phase) + lift
      const split = Math.min(height - 1, Math.max(1, middle + Math.round(strength * bend)))
      // Move each column as a unit, keeping both edges pinned to the fades.
      context.drawImage(texture, strip.left, 0, strip.width, middle, strip.left, 0, strip.width, split)
      context.drawImage(texture, strip.left, middle, strip.width, height - middle, strip.left, split, strip.width, height - split)
    }
  }

  function dispose() {
    overlay.remove()
    canvas.width = 0
    if (texture) texture.width = 0
  }

  return { rect, overlay, href: source.href, prepare, draw, dispose, visible: false, loading: false, ready: false, active: false }
}

export function animateAurora(svg: SVGSVGElement) {
  const viewport = svg.getBoundingClientRect()
  const regions = Array.from(svg.querySelectorAll<SVGRectElement>('rect[data-variant-layer]'))
    .filter(rect => /16_37_30|13_20_55/.test(rect.id))
    .map((rect, index) => createCurtain(rect, index, viewport))
    .filter(region => region !== undefined)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const images = new Map<string, Promise<HTMLImageElement | null>>()
  let frame = 0
  let stopped = false

  function loadImage(href: string) {
    let loading = images.get(href)
    if (!loading) {
      const image = new Image()
      image.src = href
      loading = image.decode().then(() => image, () => null).finally(() => images.delete(href))
      images.set(href, loading)
    }
    return loading
  }

  function tick(now: number) {
    for (const region of regions) {
      if (region.active) region.draw(now)
    }
    frame = requestAnimationFrame(tick)
  }

  function sync() {
    if (stopped) return
    const enabled = !reducedMotion.matches && !document.hidden
    let running = false
    for (const region of regions) {
      const visible = enabled && region.visible
      if (visible && !region.loading) {
        region.loading = true
        void loadImage(region.href).then(image => {
          if (!image || stopped) return
          region.ready = region.prepare(image)
          sync()
        })
      }

      const active = visible && region.ready
      if (region.active !== active) {
        if (active) region.draw(performance.now())
        region.active = active
        region.overlay.style.display = active ? '' : 'none'
        region.overlay.dataset.auroraActive = String(active)
      }
      running ||= active
    }
    if (running && !frame) frame = requestAnimationFrame(tick)
    else if (!running && frame) {
      cancelAnimationFrame(frame)
      frame = 0
    }
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const region = regions.find(item => item.rect === entry.target)!
      region.visible = entry.isIntersecting
    }
    sync()
  }, { rootMargin: '64px' })
  for (const region of regions) observer.observe(region.rect)
  reducedMotion.addEventListener('change', sync)
  document.addEventListener('visibilitychange', sync)

  return () => {
    stopped = true
    cancelAnimationFrame(frame)
    observer.disconnect()
    reducedMotion.removeEventListener('change', sync)
    document.removeEventListener('visibilitychange', sync)
    for (const region of regions) region.dispose()
    images.clear()
  }
}
