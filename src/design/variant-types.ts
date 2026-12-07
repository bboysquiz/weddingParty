export type Bounds = [number, number, number, number]
type Curtain = { index: number; top: number; height: number }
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
  curtains: [date: Curtain, dress: Curtain, rsvp: Curtain, timer: Curtain]
  sectionText: { venueStart: number; venueEnd: number; rsvpTop: number; dressLayers: number[] }
  targets: DesignTarget[]
  layers: { index: number; background: boolean; centerY: number }[]
}
