import type { WeddingVariant } from './design/variant-types'
import { photoParallaxOffset } from './parallax'
import { curtainTrim, curtainTrimShift, type SectionLayout } from './section-spacing'

const ns = 'http://www.w3.org/2000/svg'
const heroSelector = 'rect[id*="12_27_59"]'
const dateCurtainSelector = 'rect[id*="13_20_55"]'
const giftsCurtainSelector = 'rect[id*="16_37_30"][transform]'
const timerCurtainSelector = 'rect[id$="16_37_30 2"]'
const portraitSelector = 'rect[id="Group 424 1"], rect[id="Group 461 1"], rect[id="5656 1"]'
const heroSeamColor = '#700202'
const seamColor = '#290201'
const overlap = 2

const curtainFades = [
  { selector: dateCurtainSelector, id: 'date-curtain-fade', topColor: heroSeamColor, bottomColor: '#fde2e1' },
  { selector: 'rect[id$="16_37_30 1"]', id: 'dress-curtain-fade', topColor: '#fd9999', bottomColor: seamColor },
  { selector: timerCurtainSelector, id: 'timer-curtain-fade', topColor: '#fc9b9c', bottomColor: seamColor },
]

export const sectionBackgroundSelector = [
  heroSelector, giftsCurtainSelector, portraitSelector, ...curtainFades.map(fade => fade.selector),
].join(', ')

type GradientStop = [offset: number, color: string, opacity?: number]
type CurtainFade = { id: string; width: number; top: number; bottom: number; topColor: string; bottomColor: string }

function element<K extends keyof SVGElementTagNameMap>(doc: Document, tag: K, attributes: Record<string, string | number>) {
  const node = doc.createElementNS(ns, tag)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value))
  return node
}

export function gradient(defs: Element, id: string, attributes: Record<string, string | number>, stops: GradientStop[]) {
  const doc = defs.ownerDocument
  const fill = element(doc, 'linearGradient', { id, ...attributes })
  for (const [offset, color, opacity = 1] of stops) {
    fill.append(element(doc, 'stop', { offset, 'stop-color': color, 'stop-opacity': opacity }))
  }
  defs.append(fill)
  return `url(#${id})`
}

function sceneLayer(scene: Element, node: Element) {
  return node.parentElement === scene ? node : node.parentElement!
}

function blendCurtain(defs: Element, after: Element, { id, width, top, bottom, topColor, bottomColor }: CurtainFade) {
  const fill = gradient(defs, id, { gradientUnits: 'userSpaceOnUse', x2: 0, y1: top, y2: bottom }, [
    [0, topColor], [0.035, topColor], [0.09, topColor, 0.45], [0.16, topColor, 0],
    [0.73, bottomColor, 0], [0.81, bottomColor, 0.16], [0.88, bottomColor, 0.55],
    [0.96, bottomColor, 0.96], [0.99, bottomColor], [1, bottomColor],
  ])
  // Place the fade above both the static curtain and its displaced copy.
  const fade = element(defs.ownerDocument, 'rect', {
    y: top - overlap, width, height: bottom - top + 2 * overlap, fill,
  })
  after.after(fade)
  return fade
}

function scaleSection(top: number, height: number, adjustment: number, shift: number) {
  const scale = (height + adjustment) / height
  return `translate(0 ${top + shift}) scale(1 ${scale}) translate(0 ${-top})`
}

function positionSections(scene: Element, variant: WeddingVariant, layout: SectionLayout, fades: Map<number, SVGRectElement>) {
  const [date, dress, rsvp, timer] = variant.curtains
  for (const node of scene.querySelectorAll<SVGElement>('[data-variant-layer]')) {
    const index = Number(node.dataset.variantLayer)
    if (index === 0) {
      node.setAttribute('height', String(layout.height))
      continue
    }

    const curtain = variant.curtains.find(curtain => curtain.index === index)
    let transform: string
    if (curtain) {
      const { top, height } = curtain
      const shift = curtainTrimShift(variant, top) +
        (curtain === date ? 0 : layout.dressOffset) + (curtain === timer ? layout.rsvpOffset + layout.timerOffset : 0)
      transform = scaleSection(top, height, -curtainTrim(variant, curtain), shift)
      fades.get(index)?.setAttribute('transform', transform)
    } else if (node.id === 'Rectangle 47') {
      const top = date.top + date.height
      transform = scaleSection(top, dress.top - top, layout.dressOffset, curtainTrimShift(variant, top))
    } else if (node.id === 'Rectangle 50') {
      const top = rsvp.top + rsvp.height
      transform = scaleSection(top, timer.top - top, layout.rsvpOffset + layout.timerOffset, curtainTrimShift(variant, top) + layout.dressOffset)
    } else {
      const shift = layout.shift(variant.layers[index]!.centerY)
      if (!shift) continue
      transform = `translate(0 ${shift})`
    }

    const layer = sceneLayer(scene, node)
    if (layer === node) {
      const wrapper = element(scene.ownerDocument, 'g', { transform })
      node.before(wrapper)
      wrapper.append(node)
    } else {
      layer.setAttribute('transform', `${transform} ${layer.getAttribute('transform')}`)
    }
  }
}

function imageMask(defs: Element, id: string, x2: number, y2: number, stops: GradientStop[]) {
  const doc = defs.ownerDocument
  const fill = gradient(defs, `${id}-gradient`, { x2, y2 }, stops)
  const mask = element(doc, 'mask', { id, maskContentUnits: 'objectBoundingBox' })
  mask.append(element(doc, 'rect', { width: 1, height: 1, fill }))
  defs.append(mask)
  return `url(#${id})`
}

export function patternImage(rect: SVGRectElement) {
  const doc = rect.ownerDocument
  const patternId = rect.getAttribute('fill')?.match(/^url\(#(.+)\)$/)?.[1]
  const pattern = patternId ? doc.getElementById(patternId) : null
  const use = pattern?.querySelector<SVGUseElement>('use')
  const imageId = use && (use.getAttribute('href') || use.getAttribute('xlink:href'))?.slice(1)
  const source = imageId && doc.getElementById(imageId)
  const href = source && (source.getAttribute('href') || source.getAttribute('xlink:href'))
  if (!pattern || !use || !source || !href) return
  return { pattern, use, href, width: Number(source.getAttribute('width')), height: Number(source.getAttribute('height')) }
}

function photoClip(defs: Element, id: string, x: number, y: number, width: number, height: number) {
  const doc = defs.ownerDocument
  const clip = element(doc, 'clipPath', { id })
  clip.append(element(doc, 'rect', { x, y, width, height }))
  defs.append(clip)
  return `url(#${id})`
}

function coverHero(scene: Element, defs: Element, hero: SVGRectElement, width: number, frameWidth: number) {
  const source = patternImage(hero)
  const transform = source?.use.transform.baseVal.consolidate()?.matrix
  if (!source || !transform) return

  const doc = defs.ownerDocument
  const rectWidth = Number(hero.getAttribute('width'))
  const rectHeight = Number(hero.getAttribute('height'))
  const rectY = Number(hero.getAttribute('y'))
  const bottom = rectY + rectHeight
  const baseWidth = rectWidth * transform.a * source.width
  const baseHeight = baseWidth * source.height / source.width
  const baseX = Number(hero.getAttribute('x')) + transform.e * rectWidth
  const baseY = rectY + transform.f * rectHeight
  const photoBottom = bottom + overlap + photoParallaxOffset
  const zoom = Math.max(1, (width + 2 * overlap) / baseWidth, photoBottom / baseHeight)
  const imageWidth = baseWidth * zoom
  const imageHeight = baseHeight * zoom
  const centerY = rectY + rectHeight / 2
  // Use the exported framing as the starting point and keep both sides covered
  // as the image grows across the viewport.
  const left = width / 2 + (baseX - frameWidth / 2) * zoom
  const top = centerY + (baseY - centerY) * zoom
  const x = Math.min(-overlap, Math.max(width + overlap - imageWidth, left))
  const y = Math.min(0, Math.max(photoBottom - imageHeight, top))

  const layer = element(doc, 'g', {
    'data-variant-layer': hero.dataset.variantLayer!,
    'clip-path': photoClip(defs, 'hero-photo-clip', 0, 0, width, bottom + overlap),
  })
  layer.append(element(doc, 'image', {
    id: hero.id, 'data-parallax-photo': 'hero',
    href: source.href, x, y, width: imageWidth, height: imageHeight,
  }))
  sceneLayer(scene, hero).replaceWith(layer)
}

function prepareDressPhoto(scene: Element, defs: Element) {
  const photo = scene.querySelector<SVGRectElement>('rect[id="Rectangle 57"]')
  if (!photo) return

  const x = photo.x.baseVal.value
  const y = photo.y.baseVal.value
  const width = photo.width.baseVal.value
  const height = photo.height.baseVal.value
  const centerX = x + width / 2
  const centerY = y + height / 2
  const zoom = 1 + 2 * photoParallaxOffset / height
  const clip = photoClip(defs, 'dress-photo-clip', x, y, width, height)
  const layer = element(defs.ownerDocument, 'g', {
    'clip-path': clip, 'data-variant-layer': photo.dataset.variantLayer!,
  })
  const image = element(defs.ownerDocument, 'g', {
    'data-parallax-photo': 'dress',
    transform: `translate(${centerX} ${centerY}) scale(${zoom}) translate(${-centerX} ${-centerY})`,
  })
  photo.replaceWith(layer)
  photo.removeAttribute('data-variant-layer')
  image.append(photo)
  layer.append(image)

  const shade = scene.querySelector('rect[id="Rectangle 49"]')
  shade?.setAttribute('fill', gradient(defs, 'paint-dress-shade', { x2: 0, y2: 1 }, [
    [0, seamColor], [0.29, seamColor, 0.98], [0.44, '#230201', 0.94],
    [0.58, '#2c0503', 0.78], [0.72, '#4a0a09', 0.3], [0.85, '#921f1e', 0.5], [1, '#9f1816'],
  ]))
}

function extendHeroShade(scene: Element, curtainTop: number) {
  const shade = scene.querySelector('rect[id="Rectangle 20"]')
  const gradientId = shade?.getAttribute('fill')?.match(/^url\(#(.+)\)$/)?.[1]
  const lastStop = gradientId && scene.ownerDocument.getElementById(gradientId)?.lastElementChild
  if (!shade || !lastStop) return

  // The shade becomes opaque before the photo ends and continues to the curtain.
  lastStop.setAttribute('offset', '0.97')
  lastStop.setAttribute('stop-color', heroSeamColor)
  lastStop.removeAttribute('stop-opacity')
  shade.setAttribute('height', String(curtainTop - Number(shade.getAttribute('y')) + overlap))

  const intro = scene.querySelector<SVGRectElement>('rect[id="Rectangle 59"]')
  if (intro) sceneLayer(scene, intro).remove()
}

function fitPortrait(scene: Element, defs: Element, portrait: SVGRectElement, width: number, top: number, height: number, trimTop: number) {
  const source = patternImage(portrait)
  if (!source) return

  const doc = defs.ownerDocument
  // Leave room on both sides of the portrait's scroll movement.
  const contentHeight = height - trimTop
  const margin = photoParallaxOffset + 2 * overlap
  const scale = Math.min(width / source.width, (contentHeight - 2 * margin) / source.height)
  const imageWidth = source.width * scale
  const imageHeight = source.height * scale
  const imageTop = top + trimTop + (contentHeight - imageHeight) / 2
  const imageBottom = imageTop + imageHeight
  // Match the colors along the edges of the original portraits so the backdrop
  // extends across the screen while the couple stays at a consistent scale.
  const fill = gradient(defs, 'timer-backdrop', { gradientUnits: 'userSpaceOnUse', x2: 0, y1: imageTop, y2: imageBottom }, [
    [0, seamColor], [0.1, '#350505'], [0.25, '#460a0a'], [0.5, '#641415'],
    [0.74, '#7f1d1c'], [0.87, '#8e2222'], [1, '#9e2727'],
  ])
  const verticalMask = imageMask(defs, 'timer-portrait-vertical', 0, 1, [
    [0, 'white', 0], [0.025, 'white', 0.25], [0.085, 'white'],
    [0.88, 'white'], [0.96, 'white', 0.35], [0.995, 'white', 0],
  ])
  const horizontalMask = imageMask(defs, 'timer-portrait-horizontal', 1, 0, [
    [0, 'white', 0], [0.05, 'white', 0.35], [0.12, 'white'],
    [0.88, 'white'], [0.95, 'white', 0.35], [1, 'white', 0],
  ])
  const layer = element(doc, 'g', { id: portrait.id, 'data-variant-layer': portrait.dataset.variantLayer! })
  const imageGroup = element(doc, 'g', { mask: horizontalMask, 'data-parallax-photo': 'timer' })
  imageGroup.append(element(doc, 'image', {
    href: source.href, x: (width - imageWidth) / 2, y: imageTop, width: imageWidth, height: imageHeight, mask: verticalMask,
  }))
  layer.append(element(doc, 'rect', { y: top + trimTop - overlap, width, height: height - trimTop + 2 * overlap, fill }), imageGroup)
  sceneLayer(scene, portrait).replaceWith(layer)
}

export function blendSectionBackgrounds(scene: Element, defs: Element, width: number, variant: WeddingVariant, layout: SectionLayout) {
  const hero = scene.querySelector<SVGRectElement>(heroSelector)
  if (hero) coverHero(scene, defs, hero, width, variant.width)
  prepareDressPhoto(scene, defs)
  const dateCurtain = scene.querySelector(dateCurtainSelector)
  if (dateCurtain) extendHeroShade(scene, Number(dateCurtain.getAttribute('y')))

  const fades = new Map<number, SVGRectElement>()
  for (const fade of curtainFades) {
    const curtain = scene.querySelector<SVGRectElement>(fade.selector)
    if (!curtain) continue
    const top = Number(curtain.getAttribute('y'))
    const bottom = top + Number(curtain.getAttribute('height'))
    const overlay = blendCurtain(defs, sceneLayer(scene, curtain), { ...fade, width, top, bottom })
    fades.set(Number(curtain.dataset.variantLayer), overlay)
  }

  const giftsCurtain = scene.querySelector<SVGRectElement>(giftsCurtainSelector)
  const gifts = scene.querySelector<SVGRectElement>('rect[id="Rectangle 58"]')
  if (giftsCurtain && gifts) {
    // The exported curtain is rotated 180 degrees. The gifts rectangle
    // overlaps it in the widest frame, so blend from the visible edge.
    const bottom = Number(giftsCurtain.getAttribute('y'))
    const giftsBottom = Number(gifts.getAttribute('y')) + Number(gifts.getAttribute('height'))
    const top = Math.max(giftsBottom, bottom - Number(giftsCurtain.getAttribute('height')))
    const overlay = blendCurtain(defs, sceneLayer(scene, gifts), {
      id: 'gifts-curtain-fade', width, top, bottom, topColor: gifts.getAttribute('fill')!, bottomColor: '#fda2a1',
    })
    fades.set(Number(giftsCurtain.dataset.variantLayer), overlay)
  }

  const timerCurtain = scene.querySelector<SVGRectElement>(timerCurtainSelector)
  const portrait = scene.querySelector<SVGRectElement>(portraitSelector)
  if (timerCurtain && portrait) {
    const top = Number(timerCurtain.getAttribute('y')) + Number(timerCurtain.getAttribute('height'))
    fitPortrait(scene, defs, portrait, width, top, variant.height - top, layout.timerTopTrim)
  }
  positionSections(scene, variant, layout, fades)
}
