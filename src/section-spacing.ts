import type { WeddingVariant } from './design/variant-types'

export function curtainTrim(height: number) {
  return Math.round(height * 0.45)
}

export function sectionShift(variant: WeddingVariant, y: number) {
  // Artwork entering the lower half of a transition moves with the next block.
  return variant.curtains.reduce((shift, curtain) => {
    return y < curtain.top + curtain.height / 2 ? shift : shift - curtainTrim(curtain.height)
  }, 0)
}
