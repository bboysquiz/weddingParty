<script setup lang="ts">
import { computed } from 'vue'
import type { DesignLayer } from '../design/types'
const props = defineProps<{ layer: DesignLayer; canvasWidth: number; textValue?: string }>()
const artwork = import.meta.glob('../design/artwork/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const transform = computed(() => props.layer.background
  ? `scale(${props.canvasWidth / 518} 1)`
  : `translate(${(props.canvasWidth - 518) / 2} 0)`)
const markup = computed(() => {
  let svg = (artwork[`../design/artwork/${props.layer.file}`] || '').replace(/^<svg\b[^>]*>/, '').replace(/<\/svg>$/, '')
  if (props.textValue !== undefined && props.layer.originalText) {
    const definitions = svg.slice(svg.indexOf('<defs>'))
    svg = props.layer.originalText.replace(/(<tspan\b[^>]*>)[\s\S]*?(<\/tspan>)/, (_, open, close) => `${open}${props.textValue}${close}`) + definitions
  }
  // The canvas grows horizontally. Compensate the image pattern vertically
  // so photographs keep their original proportions and crop about the centre.
  const ratio = props.canvasWidth / 518
  if (props.layer.background && ratio !== 1) {
    svg = svg.replace(/(<use\b[^>]*\btransform=")(matrix|scale)\(([^)]*)\)/g, (_, prefix, type, values) => {
      const n = values.trim().split(/[ ,]+/).map(Number)
      const m = type === 'scale' ? [n[0], 0, 0, n[1] ?? n[0], 0, 0] : n
      if (props.layer.index === 54) {
        m[0] *= ratio; m[4] = 0.5 + ratio * (m[4] - 0.5)
      } else {
        m[3] *= ratio; m[5] = 0.5 + ratio * (m[5] - 0.5)
      }
      return `${prefix}matrix(${m.join(' ')})`
    })
  }
  return svg
})
</script>
<template>
  <g :data-figma-layer="layer.index" :transform="transform" v-html="markup"></g>
</template>
