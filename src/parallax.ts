import type { WeddingVariant } from './design/variant-types'

const ns = 'http://www.w3.org/2000/svg'
const maxOffset = 64
const smoothing = 12

// Move existing Figma foreground layers; preserve their original transforms,
// responsive centering, and the background/filter coordinate systems.
export function animateTextParallax(svg: SVGSVGElement, canvas: HTMLElement, variant: WeddingVariant) {
  const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width
  const canvasTop = canvas.getBoundingClientRect().top
  const formTargets = variant.targets.filter(target => ['name', 'attendance', 'submit'].includes(target.kind))
  const formTop = Math.min(...formTargets.map(target => target.bounds[1]))
  const formBottom = Math.max(...formTargets.map(target => target.bounds[1] + target.bounds[3]))
  const timerTargets = variant.targets.filter(target => target.kind.startsWith('timer-'))
  const timerAnchor = timerTargets.reduce((sum, target) => sum + target.bounds[1] + target.bounds[3] / 2, 0) / timerTargets.length
  const layers = variant.layers.filter(layer => !layer.background).map(layer => {
    const node = svg.querySelector<SVGGraphicsElement>(`[data-variant-layer="${layer.index}"]`)!
    // An empty editable SVG text has a zero-origin bounding box. Measure the
    // exported placeholder instead so entering a name cannot change the anchor.
    const box = (node.querySelector('[data-name-placeholder]') || node).getBoundingClientRect()
    let anchor = (box.top + box.height / 2 - canvasTop) / scale
    // Keep the input, underline, radio buttons and submit label together.
    if (anchor >= formTop - 2 && anchor <= formBottom + 2) anchor = (formTop + formBottom) / 2
    if (node.hasAttribute('data-countdown') || node.querySelector('[data-countdown]') || /^(days|hours|minutes|seconds|:\w*)$/.test(node.id)) anchor = timerAnchor
    const wrapper = document.createElementNS(ns, 'g')
    wrapper.dataset.parallaxLayer = String(layer.index)
    node.before(wrapper)
    wrapper.append(node)
    return { node, wrapper, anchor, current: 0, controls: [] as HTMLElement[] }
  })
  for (const control of canvas.querySelectorAll<HTMLElement>('[data-parallax-target]')) {
    const artwork = svg.querySelector(`[id="${CSS.escape(control.dataset.parallaxTarget!)}"]`)
    const wrapper = artwork?.closest('[data-parallax-layer]')
    layers.find(layer => layer.wrapper === wrapper)?.controls.push(control)
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0
  let previousTime = 0
  function paint(now: number, immediate = false) {
    frame = 0
    const top = canvas.getBoundingClientRect().top
    const viewportCenter = window.innerHeight / 2
    const travel = viewportCenter + 200 * scale
    const elapsed = previousTime ? Math.min((now - previousTime) / 1000, 0.1) : 1 / 60
    const blend = immediate ? 1 : 1 - Math.exp(-smoothing * elapsed)
    previousTime = now
    let moving = false
    for (const layer of layers) {
      const progress = Math.max(-1, Math.min(1, (viewportCenter - top - layer.anchor * scale) / travel))
      // Scrolling down increases progress: move the foreground upward.
      const target = reducedMotion.matches ? 0 : -progress * maxOffset
      layer.current += (target - layer.current) * blend
      if (Math.abs(target - layer.current) < 0.01) layer.current = target
      else moving = true
      const offset = layer.current.toFixed(3)
      layer.wrapper.setAttribute('transform', `translate(0 ${offset})`)
      for (const control of layer.controls) control.style.transform = `translateY(${offset}px)`
    }
    if (moving && !document.hidden) frame = requestAnimationFrame(paint)
    else previousTime = 0
  }
  function schedule() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(paint)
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
  window.addEventListener('resize', schedule)
  document.addEventListener('visibilitychange', changeVisibility)
  reducedMotion.addEventListener('change', changeMotion)
  paint(performance.now(), true)

  return () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', schedule)
    document.removeEventListener('visibilitychange', changeVisibility)
    reducedMotion.removeEventListener('change', changeMotion)
    for (const layer of layers) {
      for (const control of layer.controls) control.style.removeProperty('transform')
      layer.wrapper.replaceWith(layer.node)
    }
  }
}
