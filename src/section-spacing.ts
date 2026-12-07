import type { WeddingVariant } from './design/variant-types'

const transitionGap = 28

export function curtainTrim(variant: WeddingVariant, curtain: WeddingVariant['curtains'][number]) {
  const trim = curtain === variant.curtains[3] ? 0.7 : 0.45
  return Math.round(curtain.height * trim)
}

export function curtainTrimShift(variant: WeddingVariant, y: number) {
  // Artwork entering the lower half of a transition moves with the next block.
  return variant.curtains.reduce((shift, curtain) => {
    return y < curtain.top + curtain.height / 2 ? shift : shift - curtainTrim(variant, curtain)
  }, 0)
}

export function getSectionLayout(variant: WeddingVariant) {
  const [date, dress, rsvp, timer] = variant.curtains
  const { venueStart, venueEnd, rsvpTop } = variant.sectionText
  const venueOffset = Math.max(0, Math.ceil(date.top + date.height + transitionGap - venueStart))
  const dressOffset = Math.max(venueOffset, Math.ceil(venueEnd + venueOffset + transitionGap - dress.top))
  const rsvpOffset = Math.max(0, Math.ceil(rsvp.top + rsvp.height + transitionGap - rsvpTop))
  const contactsBottom = Math.max(...variant.targets.filter(target => target.kind === 'telegram')
    .map(({ bounds: [, y, , height] }) => y + height))
  const timerOffset = Math.ceil(contactsBottom + 24 - timer.top)
  // Shorten the dark lead-in while keeping the portrait and timer aligned.
  const timerTopTrim = Math.min(32, Math.round((variant.height - timer.top - timer.height) * 0.045))
  const isVenue = (y: number) => y >= venueStart && y <= venueEnd

  function shift(y: number) {
    const trimmed = curtainTrimShift(variant, y)
    if (y >= timer.top + timer.height / 2) return trimmed + dressOffset + rsvpOffset + timerOffset - timerTopTrim
    if (y >= rsvpTop) return trimmed + dressOffset + rsvpOffset
    if (isVenue(y)) return trimmed + venueOffset
    return trimmed + (y > venueEnd ? dressOffset : 0)
  }

  const dressEnd = dress.top + dress.height
  return {
    shift,
    isVenue,
    dressOffset,
    rsvpOffset,
    timerOffset,
    timerTopTrim,
    dressTop: dressEnd + curtainTrimShift(variant, dressEnd) + dressOffset,
    venueAnchor: (venueStart + shift(venueStart) + venueEnd + shift(venueEnd)) / 2,
    height: variant.height + shift(variant.height),
  }
}

export type SectionLayout = ReturnType<typeof getSectionLayout>
