const ns = 'http://www.w3.org/2000/svg'
const deformationMultiplier = 2
const deformationPasses = Math.ceil(deformationMultiplier)

function element<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string>) {
  const node = document.createElementNS(ns, tag)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
  return node
}

// A one-dimensional field moves each curtain column coherently. Displacement
// returns to zero at both seams. The original supplies only the protected edges
// underneath the opaque animated body, avoiding subpixel filter seams.
export function animateAurora(svg: SVGSVGElement) {
  const defs = svg.querySelector('defs')!
  const definitions: SVGElement[] = []
  const regions = Array.from(svg.querySelectorAll<SVGRectElement>('rect[data-variant-layer]'))
    .filter(rect => /16_37_30|13_20_55/.test(rect.id))
    .map((rect, index) => {
      const id = `aurora-${svg.dataset.renderedFrame}-${index}`
      const filter = element('filter', {
        id, x: '-25%', y: '-15%', width: '150%', height: '130%',
        'color-interpolation-filters': 'sRGB',
      })
      const noise = element('feTurbulence', {
        type: 'fractalNoise', baseFrequency: '0.003 0',
        numOctaves: '1', seed: String(11 + index * 7), result: 'noise',
      })
      const offset = element('feOffset', { in: 'noise', dx: '0', dy: '0', result: 'moving-noise' })
      // Turbulence also generates alpha noise. Make the scalar field opaque
      // before arithmetic, otherwise unpremultiplication changes its values.
      const opaqueNoise = element('feColorMatrix', {
        in: 'moving-noise', type: 'matrix', result: 'opaque-noise',
        values: '1 0 0 0 0  0 0.82 0 0 0.09  0 0 1 0 0  0 0 0 0 1',
      })
      // This is an internal scalar field, never displayed as artwork. Its
      // triangular envelope anchors the top and bottom of the existing image.
      const envelopeSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="512"><defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="black"/><stop offset=".130769" stop-color="black"/><stop offset=".5" stop-color="white"/><stop offset=".869231" stop-color="black"/><stop offset="1" stop-color="black"/></linearGradient></defs><rect width="1" height="512" fill="url(#fade)"/></svg>'
      const x = Number(rect.getAttribute('x'))
      const y = Number(rect.getAttribute('y'))
      const width = Number(rect.getAttribute('width'))
      const height = Number(rect.getAttribute('height'))
      const envelope = element('feImage', {
        href: `data:image/svg+xml,${encodeURIComponent(envelopeSvg)}`,
        x: String(x - width * 0.25), y: String(y - height * 0.15),
        width: String(width * 1.5), height: String(height * 1.3),
        preserveAspectRatio: 'none', result: 'envelope',
      })
      // (noise - 0.5) * envelope + 0.5: neutral at the seams, moving inside.
      const anchored = element('feComposite', {
        in: 'opaque-noise', in2: 'envelope', operator: 'arithmetic',
        k1: '1', k2: '0', k3: '-0.5', k4: '0.5', result: 'anchored-noise',
      })
      // A neutral red channel preserves horizontal texture coordinates.
      const vertical = element('feColorMatrix', {
        in: 'anchored-noise', type: 'matrix', result: 'vertical-wave',
        values: '0 0 0 0 0.5  0 1 0 0 0  0 0 0 0 0.5  0 0 0 0 1',
      })
      const displacements = Array.from({ length: deformationPasses }, (_, pass) => element('feDisplacementMap', {
        in: pass ? `wave-pass-${pass}` : 'SourceGraphic', in2: 'vertical-wave', scale: '0',
        xChannelSelector: 'R', yChannelSelector: 'G', result: `wave-pass-${pass + 1}`,
      }))
      filter.append(noise, offset, opaqueNoise, envelope, anchored, vertical, ...displacements)
      const clip = element('clipPath', { id: `${id}-clip`, clipPathUnits: 'userSpaceOnUse' })
      const shape = rect.cloneNode() as SVGRectElement
      shape.removeAttribute('id')
      shape.removeAttribute('data-variant-layer')
      shape.removeAttribute('fill')
      const edgeInset = Math.min(4, height * 0.02)
      shape.setAttribute('y', String(y + edgeInset))
      shape.setAttribute('height', String(height - edgeInset * 2))
      clip.appendChild(shape)
      definitions.push(filter, clip)
      defs.append(filter, clip)

      const group = element('g', {
        'data-aurora-region': String(index), 'data-aurora-active': 'false',
        'clip-path': `url(#${id}-clip)`,
        'pointer-events': 'none',
      })
      const moving = rect.cloneNode() as SVGRectElement
      moving.removeAttribute('id')
      moving.removeAttribute('data-variant-layer')
      moving.setAttribute('filter', `url(#${id})`)
      group.appendChild(moving)
      rect.after(group)
      return { rect, group, offset, opaqueNoise, displacements, index, visible: false,
        originalVisibility: rect.style.visibility,
        maxAmplitude: Number(rect.getAttribute('height')) * 0.9,
        amplitude: Math.min(258, Number(rect.getAttribute('height')) * 0.71) }
    })

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0
  function updateMotion(now: number) {
    // One continuous clock for every transition, including after scrolling or
    // rebuilding the SVG at another screen width. Never restart from zero.
    const t = now / 1000
    for (const region of regions) {
      if (!region.visible) continue
      const phase = region.index * 1.7
      const dx = Math.sin(t / 0.8 + phase) * 64 + Math.sin(t / 1.7 + phase * 0.7) * 24
      const dy = Math.cos(t / 0.8 + phase) * 24 + Math.sin(t / 1.5 + phase) * 10
      region.offset.setAttribute('dx', dx.toFixed(2))
      // Move the whole column vertically without introducing variation in y.
      const bias = (0.09 + dy / 425).toFixed(5)
      region.opaqueNoise.setAttribute('values', `1 0 0 0 0  0 0.82 0 0 ${bias}  0 0 1 0 0  0 0 0 0 1`)
      // Compose bounded deformations to increase strength without folding the
      // texture. Each pass and their composition preserve vertical pixel order.
      const perPass = region.amplitude * deformationMultiplier / deformationPasses
      const strength = Math.min(perPass, region.maxAmplitude) * (0.88 + Math.sin(t / 3.7 + phase) * 0.12)
      for (const displacement of region.displacements) displacement.setAttribute('scale', strength.toFixed(2))
    }
  }
  function tick(now: number) {
    frame = 0
    updateMotion(now)
    frame = requestAnimationFrame(tick)
  }
  function sync() {
    const enabled = !reducedMotion.matches && !document.hidden
    let running = false
    for (const region of regions) {
      const active = enabled && region.visible
      region.rect.style.visibility = region.originalVisibility
      region.group.style.display = active ? '' : 'none'
      region.group.dataset.auroraActive = String(active)
      running ||= active
    }
    if (running && !frame) {
      updateMotion(performance.now())
      frame = requestAnimationFrame(tick)
    } else if (!running && frame) {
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
  sync()

  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    reducedMotion.removeEventListener('change', sync)
    document.removeEventListener('visibilitychange', sync)
    for (const region of regions) {
      region.rect.style.visibility = region.originalVisibility
      region.group.remove()
    }
    for (const definition of definitions) definition.remove()
  }
}
