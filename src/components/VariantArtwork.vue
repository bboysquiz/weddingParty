<script setup lang="ts">
import { nextTick, onUnmounted, ref, watch } from 'vue'
import { animateAurora } from '../aurora'
import { animateTextParallax } from '../parallax'
import { blendSectionBackgrounds, gradient, sectionBackgroundSelector } from '../section-backgrounds'
import type { SectionLayout } from '../section-spacing'
import type { WeddingVariant } from '../design/variant-types'
import type { getCountdown } from '../invitation'

const props = defineProps<{
  variant: WeddingVariant
  layout: SectionLayout
  canvasWidth: number
  scale: number
  countdown: ReturnType<typeof getCountdown>
  fullName: string
  nameScroll: number
}>()
const host = ref<HTMLDivElement>()
const markup = ref('')
const cache = new Map<string, Promise<string>>()
let renderVersion = 0
let stopAurora = () => {}
let stopParallax = () => {}
const ns = 'http://www.w3.org/2000/svg'
const readPixelScale = () => window.devicePixelRatio * Math.min(1, window.innerWidth / 320)
const rasterScale = ref(readPixelScale())
const updateRasterScale = () => { rasterScale.value = readPixelScale() }
window.addEventListener('resize', updateRasterScale)
onUnmounted(() => {
  renderVersion++
  stopAurora()
  stopParallax()
  window.removeEventListener('resize', updateRasterScale)
})

function updateCountdown() {
  const svg = host.value?.querySelector('svg')
  if (!svg) return
  for (const text of svg.querySelectorAll<SVGTextElement>('[data-countdown]')) {
    const unit = text.dataset.countdown as keyof typeof props.countdown
    const tspan = text.querySelector('tspan')
    const value = String(props.countdown[unit]).padStart(unit === 'days' ? 3 : 2, '0')
    if (tspan && tspan.textContent !== value) tspan.textContent = value
  }
}

function updateGuestName() {
  const svg = host.value?.querySelector('svg')
  if (!svg) return
  const placeholder = svg.querySelector<SVGElement>('[data-name-placeholder]')
  const enteredName = svg.querySelector<SVGTextElement>('[data-entered-name]')
  if (placeholder) placeholder.style.visibility = props.fullName.length ? 'hidden' : ''
  if (enteredName) {
    const tspan = enteredName.querySelector('tspan')
    if (tspan && tspan.textContent !== props.fullName) tspan.textContent = props.fullName
    enteredName.setAttribute('transform', `translate(${-props.nameScroll} 0)`)
  }
}

function formatCountdown(scene: Element, defs: Element, variant: WeddingVariant, width: number) {
  // Match the visible height of the digits within the SVG text box.
  const fill = gradient(defs, 'countdown-digits', {
    gradientUnits: 'objectBoundingBox', x1: 0, x2: 0, y1: 0.15, y2: 0.8,
  }, [[0, '#ffffff'], [1, '#ff8585']])
  for (const text of scene.querySelectorAll('[data-countdown]')) text.setAttribute('fill', fill)

  const targets = variant.targets.filter(target => target.kind.startsWith('timer-'))
  const bounds = targets.map(target => target.bounds)
  const center = variant.width / 2
  const halfWidth = Math.max(...bounds.map(([left, , digitWidth]) => Math.max(center - left, left + digitWidth - center)))
  const digitScale = Math.min(1, (width / 2 - 16) / halfWidth)
  const top = Math.min(...bounds.map(bounds => bounds[1]))
  if (digitScale < 1) {
    const transform = `translate(${center} ${top}) scale(${digitScale}) translate(${-center} ${-top})`
    for (const part of scene.querySelectorAll('[data-countdown], [id=":"], [id=":_2"], [id=":_3"]')) {
      part.setAttribute('transform', `${transform} ${part.getAttribute('transform') || ''}`.trim())
    }
  }

  const { fontSize, baseline } = variant.timerLabels
  const labelScale = variant.targets.find(target => target.kind === 'attendance')!.fontSize / fontSize
  if (digitScale === 1 && labelScale === 1) return

  // Keep the outlined labels under the fitted digits and size them like the form choices.
  const y = top + (baseline - top) * digitScale
  for (const { kind, bounds: [left, , digitWidth] } of targets) {
    const label = scene.querySelector(`[id="${kind.slice(6)}"]`)
    if (!label) continue
    const columnCenter = left + digitWidth / 2
    const x = center + (columnCenter - center) * digitScale
    const transform = `translate(${x} ${y}) scale(${labelScale}) translate(${-columnCenter} ${-baseline})`
    label.setAttribute('transform', `${transform} ${label.getAttribute('transform') || ''}`.trim())
  }
}

function positionHeroDateAndTitle(svg: SVGSVGElement, frameWidth: number, scale: number) {
  const day = svg.querySelector<SVGGraphicsElement>('[id="25"]')
  const month = svg.querySelector<SVGGraphicsElement>('[id="07"]')
  const heart = svg.querySelector('g[filter] > path[fill="#B2181F"]')?.closest<SVGGElement>('g')
  if (!day || !month || !heart) return

  const dayBox = day.getBBox()
  const heartBox = heart.getBBox()
  const monthBox = month.getBBox()
  const center = frameWidth / 2
  const rowHeight = Math.max(dayBox.height, heartBox.height, monthBox.height)
  const rowCenter = 40 / scale + rowHeight / 2
  const gap = 21
  const parts = [
    { node: day, box: dayBox, x: center - heartBox.width / 2 - gap - dayBox.width / 2 },
    { node: heart, box: heartBox, x: center },
    { node: month, box: monthBox, x: center + heartBox.width / 2 + gap + monthBox.width / 2 },
  ]
  for (const { node, box, x } of parts) {
    const dx = x - box.x - box.width / 2
    const dy = rowCenter - box.y - box.height / 2
    node.setAttribute('transform', `translate(${dx} ${dy})`)
    node.closest('[data-variant-layer]')?.setAttribute('data-static-position', '')
  }

  const title = svg.querySelector<SVGGElement>('g[id="Group 419"], g[id="Group 471"]')
  if (title) {
    const top = rowCenter + rowHeight / 2 + 37 / scale
    title.setAttribute('transform', `translate(0 ${top - title.getBBox().y})`)
    title.setAttribute('data-static-position', '')
  }
}

function positionHeroNames(svg: SVGSVGElement, frameWidth: number, scale: number) {
  const nikita = svg.querySelector<SVGGraphicsElement>('[id="Nikita &"]')
  const anna = svg.querySelector<SVGGraphicsElement>('[id="Anna"]')
  if (!nikita || !anna) return

  const first = nikita.getBBox()
  const last = anna.getBBox()
  const gap = Math.round(first.height * 0.4)
  const left = (frameWidth - first.width - gap - last.width) / 2
  const lift = 30 / scale
  const rowCenter = last.y + last.height / 2 - lift
  nikita.setAttribute('transform', `translate(${left - first.x} ${rowCenter - first.y - first.height / 2})`)
  anna.setAttribute('transform', `translate(${left + first.width + gap - last.x} ${-lift})`)
  // Keep the names clear of the title's descenders when scrolling.
  for (const name of [nikita, anna]) {
    name.closest('[data-variant-layer]')?.setAttribute('data-static-position', '')
  }
}

watch([() => props.variant, () => props.canvasWidth, () => props.scale, rasterScale], async () => {
  const version = ++renderVersion
  stopAurora()
  stopParallax()
  const variant = props.variant
  const layout = props.layout
  if (!cache.has(variant.svg)) cache.set(variant.svg, fetch(variant.svg).then(response => {
    if (!response.ok) throw new Error(`Unable to load Figma frame ${variant.frame}`)
    return response.text()
  }))
  const source = await cache.get(variant.svg)!
  if (version !== renderVersion) return
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
  const svg = doc.documentElement
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('data-rendered-frame', String(variant.frame))
  const height = layout.height
  svg.setAttribute('width', String(props.canvasWidth))
  svg.setAttribute('height', String(height))
  svg.setAttribute('viewBox', `0 0 ${props.canvasWidth} ${height}`)
  const ratio = props.canvasWidth / variant.width
  const scene = Array.from(svg.children).find(node => node.localName === 'g')!
  const defs = svg.querySelector('defs')!
  const frameClip = scene.getAttribute('clip-path')?.match(/url\(#(.+)\)/)?.[1]
  const frameClipRect = frameClip ? doc.getElementById(frameClip)?.querySelector('rect') : null
  frameClipRect?.setAttribute('width', String(props.canvasWidth))
  frameClipRect?.setAttribute('height', String(height))
  for (const index of variant.sectionText.dressLayers) {
    scene.querySelector(`[data-variant-layer="${index}"]`)?.remove()
  }
  formatCountdown(scene, defs, variant, props.canvasWidth)

  // The name is dynamic SVG text at Figma's exact baseline. A real HTML input
  // supplies keyboard, selection, autocomplete and form validation.
  const name = variant.targets.find(target => target.kind === 'name')!
  const placeholder = scene.querySelector('[data-name-placeholder]')!
  const enteredName = new DOMParser().parseFromString(name.originalText!, 'image/svg+xml').documentElement
  enteredName.removeAttribute('id')
  enteredName.setAttribute('data-entered-name', '')
  enteredName.querySelector('tspan')!.textContent = ''
  const clipId = `entered-name-clip-${variant.frame}`
  const clip = doc.createElementNS(ns, 'clipPath')
  clip.id = clipId
  const clipRect = doc.createElementNS(ns, 'rect')
  const [x, y, width] = name.line!
  clipRect.setAttribute('x', String(x))
  clipRect.setAttribute('y', String(y - name.fontSize * 2.5))
  clipRect.setAttribute('width', String(width))
  clipRect.setAttribute('height', String(name.fontSize * 3))
  clip.appendChild(clipRect)
  defs.appendChild(clip)
  const nameWrapper = doc.createElementNS(ns, 'g')
  nameWrapper.setAttribute('clip-path', `url(#${clipId})`)
  nameWrapper.appendChild(doc.importNode(enteredName, true))
  const nameArtwork = doc.createElementNS(ns, 'g')
  placeholder.before(nameArtwork)
  nameArtwork.append(placeholder, nameWrapper)
  if (placeholder.hasAttribute('data-variant-layer')) {
    nameArtwork.setAttribute('data-variant-layer', placeholder.getAttribute('data-variant-layer')!)
    placeholder.removeAttribute('data-variant-layer')
  }

  if (ratio !== 1) {
    for (const layer of Array.from(scene.children)) {
      const index = layer.hasAttribute('data-variant-layer') ? Number(layer.getAttribute('data-variant-layer')) : -1
      const background = variant.layers.find(item => item.index === index)?.background
      const wrapper = doc.createElementNS(ns, 'g')
      wrapper.setAttribute('transform', background ? `scale(${ratio} 1)` : `translate(${(props.canvasWidth - variant.width) / 2} 0)`)
      layer.before(wrapper)
      wrapper.appendChild(layer)
      // These backgrounds keep their own photo and curtain framing.
      if (!background || layer.matches(sectionBackgroundSelector)) continue
      const patternId = layer.getAttribute('fill')?.match(/url\(#(pattern[^)]+)\)/)?.[1]
      const pattern = patternId && Array.from(defs.querySelectorAll('pattern')).find(node => node.id === patternId)
      const use = pattern && pattern.querySelector('use')
      if (!use) continue
      const transform = use.getAttribute('transform')?.match(/(matrix|scale)\(([^)]*)\)/)
      if (!transform) continue
      const values = transform[2]!.trim().split(/[ ,]+/).map(Number)
      const matrix = transform[1] === 'scale' ? [values[0]!, 0, 0, values[1] ?? values[0]!, 0, 0] : values
      const imageId = (use.getAttribute('xlink:href') || use.getAttribute('href'))?.slice(1)
      const image = Array.from(defs.querySelectorAll('image')).find(node => node.id === imageId)
      const rotated = /rotate\(-?90\b/.test(layer.getAttribute('transform') || '')
      const capacity = Math.abs(rotated ? matrix[3]! * Number(image?.getAttribute('height')) : matrix[0]! * Number(image?.getAttribute('width')))
      const imageScale = Math.max(1, ratio / capacity)
      const xScale = rotated ? imageScale : imageScale / ratio
      const yScale = rotated ? imageScale / ratio : imageScale
      matrix[0]! *= xScale; matrix[3]! *= yScale
      matrix[4] = 0.5 + (matrix[4]! - 0.5) * xScale
      matrix[5] = 0.5 + (matrix[5]! - 0.5) * yScale
      use.setAttribute('transform', `matrix(${matrix.join(' ')})`)
    }
  }
  blendSectionBackgrounds(scene, defs, props.canvasWidth, variant, layout)
  // At fractional device scales, guard against filtering across tile borders.
  const pixelScale = rasterScale.value
  const fractionalScale = !Number.isInteger(pixelScale)
  if (fractionalScale) {
    // Keep the opposite edge of an image tile out of the sampling footprint.
    // Compensate the tile origin so the Figma image coordinates stay unchanged.
    for (const pattern of defs.querySelectorAll('pattern[patternContentUnits="objectBoundingBox"]')) {
      pattern.setAttribute('y', '-0.01')
      pattern.setAttribute('height', '1.02')
      const use = pattern.querySelector('use')
      if (use) use.setAttribute('transform', `translate(0 0.01) ${use.getAttribute('transform') || ''}`)
    }
  }
  // Gradient bleed covers partially rendered seams at fractional scales.
  // The section backgrounds also need to reach both sides at 1x.
  for (const layer of variant.layers.filter(layer => layer.background)) {
    const rect = svg.querySelector(`rect[data-variant-layer="${layer.index}"]`)
    if (!rect) continue
    const flatSection = rect.id === 'Rectangle 58'
    const gradient = /url\(#paint/.test(rect.getAttribute('fill') || '')
    if (!flatSection && !gradient) continue
    if (fractionalScale || flatSection || rect.id === 'Rectangle 49') {
      rect.setAttribute('x', String(Number(rect.getAttribute('x')) - 2))
      rect.setAttribute('width', String(Number(rect.getAttribute('width')) + 4))
    }
    if (gradient && (fractionalScale || rect.id === 'Rectangle 50')) {
      rect.setAttribute('y', String(Number(rect.getAttribute('y')) - 2))
      rect.setAttribute('height', String(Number(rect.getAttribute('height')) + 4))
    }
  }
  markup.value = new XMLSerializer().serializeToString(svg)
  await nextTick()
  if (version !== renderVersion) return
  updateCountdown()
  updateGuestName()
  const renderedSvg = host.value!.querySelector('svg')!
  positionHeroDateAndTitle(renderedSvg, variant.width, props.scale)
  positionHeroNames(renderedSvg, variant.width, props.scale)
  stopAurora = animateAurora(renderedSvg)
  stopParallax = animateTextParallax(renderedSvg, host.value!.closest<HTMLElement>('.wedding-canvas')!, variant, layout)
}, { immediate: true })
watch(() => props.countdown, updateCountdown, { flush: 'post' })
watch([() => props.fullName, () => props.nameScroll], updateGuestName, { flush: 'post' })
</script>

<template><div ref="host" class="variant-artwork" v-html="markup"></div></template>
