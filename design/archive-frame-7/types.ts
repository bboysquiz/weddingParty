export interface DesignLayer {
  index: number
  id: string
  text: string
  background: boolean
  blend: string | null
  bounds: { x: number; y: number; width: number; height: number }
  file: string
  originalText: string | null
}
