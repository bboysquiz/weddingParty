export const weddingTime = Date.parse('2027-07-25T16:00:00+03:00')
export function getCountdown(now = Date.now()) {
  const secondsLeft = Math.max(0, Math.floor((weddingTime - now) / 1000))
  return {
    days: Math.floor(secondsLeft / 86400),
    hours: Math.floor(secondsLeft / 3600) % 24,
    minutes: Math.floor(secondsLeft / 60) % 60,
    seconds: secondsLeft % 60,
  }
}
export type RsvpReply = { fullName: string; attendance: string; submissionId: string }

const rsvpEndpoint = (import.meta.env.VITE_RSVP_ENDPOINT as string | undefined)?.trim()

export async function sendRsvp(reply: RsvpReply) {
  if (!rsvpEndpoint) throw new Error('Missing RSVP endpoint')

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 20000)
  try {
    const response = await fetch(rsvpEndpoint, {
      method: 'POST',
      body: new URLSearchParams(reply),
      signal: controller.signal,
      credentials: 'omit',
    })
    if (!response.ok || (await response.json())?.ok !== true) throw new Error('RSVP was not saved')
  } finally {
    clearTimeout(timeout)
  }
}
