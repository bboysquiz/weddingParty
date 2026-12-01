export type Bounds = [number, number, number, number]
export interface DesignTarget {
  id: string
  kind: string
  text: string
  fontSize: number
  originalText?: string
  bounds: Bounds
  circle: Bounds | null
  line: Bounds | null
  stroke?: string | null
  strokeWidth?: string | null
}
export interface WeddingVariant {
  frame: number
  minWidth: number
  width: number
  height: number
  svg: string
  timerLabels: { fontSize: number; baseline: number }
  curtains: { index: number; top: number; height: number }[]
  targets: DesignTarget[]
  layers: { index: number; background: boolean; centerY: number }[]
}
