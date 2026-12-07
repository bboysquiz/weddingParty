<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import VariantArtwork from './VariantArtwork.vue'
import exportedVariants from '../design/variants.json'
import type { Bounds, DesignTarget, WeddingVariant } from '../design/variant-types'
import { getCountdown, sendRsvp, type RsvpReply } from '../invitation'
import { getSectionLayout } from '../section-spacing'

const variants = exportedVariants as unknown as WeddingVariant[]
const viewportWidth = ref(window.innerWidth)
const availableWidth = ref(document.documentElement.clientWidth)
const variant = computed(() => [...variants].reverse().find(item => viewportWidth.value >= item.minWidth) || variants[0]!)
const scale = computed(() => Math.min(1, availableWidth.value / 320))
const canvasWidth = computed(() => availableWidth.value / scale.value)
const layout = computed(() => getSectionLayout(variant.value))
const canvasHeight = computed(() => layout.value.height)
const contentOffset = computed(() => (canvasWidth.value - variant.value.width) / 2)
const fullName = ref('')
const attendance = ref('')
const nameScroll = ref(0)
const countdown = ref(getCountdown())
const replyState = ref<'idle' | 'sending' | 'sent' | 'error'>('idle')
const replyMessages = {
  idle: '',
  sending: 'Отправляем ответ…',
  sent: 'Ответ записан. Спасибо!',
  error: 'Не удалось отправить ответ. Попробуйте ещё раз.',
}
let lastReply: RsvpReply | undefined
let clock: ReturnType<typeof setInterval> | undefined
let observer: ResizeObserver | undefined
let resizeFrame = 0
function resize() {
  viewportWidth.value = window.innerWidth
  availableWidth.value = document.documentElement.clientWidth
}
onMounted(() => {
  resize()
  window.addEventListener('resize', resize)
  observer = new ResizeObserver(() => {
    if (resizeFrame || availableWidth.value === document.documentElement.clientWidth) return
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0
      resize()
    })
  })
  observer.observe(document.documentElement)
  clock = setInterval(() => { countdown.value = getCountdown() }, 1000)
})
onUnmounted(() => {
  window.removeEventListener('resize', resize)
  observer?.disconnect()
  cancelAnimationFrame(resizeFrame)
  if (clock) clearInterval(clock)
})
const target = (kind: string) => variant.value.targets.find(item => item.kind === kind)!
const nameTarget = computed(() => target('name'))
const submitTarget = computed(() => target('submit'))
const options = computed(() => variant.value.targets.filter(item => item.kind === 'attendance'))
const contacts = computed(() => variant.value.targets.filter(item => item.kind === 'telegram'))
function position([x, y, width, height]: Bounds) {
  const top = y + layout.value.shift(y + height / 2)
  return { left: `${x + contentOffset.value}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` }
}
const nameStyle = computed(() => {
  const item = nameTarget.value
  const [x, y, width] = item.line!
  const top = item.bounds[1] - item.fontSize / 2
  return { ...position([x, top, width, y - top]), fontSize: `${item.fontSize}px`, lineHeight: `${item.fontSize * 1.2}px` }
})
const replyMessageStyle = computed(() => {
  const [x, y, width, height] = submitTarget.value.bounds
  const messageWidth = Math.min(440, canvasWidth.value - 32)
  const shift = layout.value.shift(y + height / 2)
  return {
    top: `${y + height + 12 + shift}px`,
    left: `${x + contentOffset.value + (width - messageWidth) / 2}px`,
    width: `${messageWidth}px`,
  }
})
function optionStyle(option: DesignTarget) {
  const [x, y, width, height] = option.circle!
  return { ...position([x, y, Math.max(width, option.bounds[0] + option.bounds[2] - x), height]), '--radio-size': `${width}px`, '--radio-color': option.stroke!, '--radio-stroke': `${option.strokeWidth || 1}px` }
}
async function syncNameScroll(event: Event) {
  await nextTick()
  nameScroll.value = (event.target as HTMLInputElement).scrollLeft
}
watch([fullName, attendance], () => {
  if (replyState.value !== 'sending') replyState.value = 'idle'
})
async function submitReply() {
  if (replyState.value === 'sending' || replyState.value === 'sent') return

  const name = fullName.value.trim()
  const answer = attendance.value
  if (!name || !options.value.some(option => option.text === answer)) return

  if (lastReply?.fullName !== name || lastReply.attendance !== answer) {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    const submissionId = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
    lastReply = { fullName: name, attendance: answer, submissionId }
  }

  replyState.value = 'sending'
  try {
    await sendRsvp(lastReply)
    replyState.value = 'sent'
  } catch {
    replyState.value = 'error'
  }
}
const countdownDescription = computed(() => `${countdown.value.days} дней, ${countdown.value.hours} часов, ${countdown.value.minutes} минут, ${countdown.value.seconds} секунд до свадьбы`)
</script>

<template>
  <div class="wedding-viewport" :style="{ height: `${canvasHeight * scale}px` }">
    <main class="wedding-canvas" :data-frame="variant.frame" :style="{ width: `${canvasWidth}px`, height: `${canvasHeight}px`, transform: `scale(${scale})` }" aria-label="Свадьба Никиты и Анны">
      <VariantArtwork :variant="variant" :layout="layout" :canvas-width="canvasWidth" :scale="scale" :countdown="countdown" :full-name="fullName" :name-scroll="nameScroll" />
      <h1 class="sr-only">Wedding party — Nikita &amp; Anna</h1>
      <div class="sr-only">
        <p>дорогие друзья и родные! приглашаем вас разделить с нами радость и трепет дня нашей свадьбы</p>
        <p>25.07.27 — сбор гостей в 16:00. Сезоны в Social Club, ул. Рубинштейна, 40/11</p>
      </div>
      <section class="dress-code" data-parallax-content="dress" :style="{ top: `${layout.dressTop}px`, '--edge-gutter': `${15 / scale}px` }" aria-labelledby="dress-code-title">
        <h2 id="dress-code-title">dress code</h2>
        <dl>
          <div>
            <dt>цвет</dt>
            <dd>любой, но без кричащих оттенков</dd>
          </div>
          <div>
            <dt>стиль</dt>
            <dd>минимализм, коктейль, вечерний шик</dd>
          </div>
          <div>
            <dt>исключаем</dt>
            <dd>повседневную/спортивную одежду<br />броские детали и аксессуары</dd>
          </div>
        </dl>
      </section>
      <div class="sr-only">
        <h2>подарки</h2>
        <p>не ломайте голову что подарить и как это довезти — с радостью примем подарки в конвертах с вложенными пожеланиями нашей семье</p>
      </div>
      <a class="wedding-hit" data-parallax-content="venue" :data-parallax-target="target('map').id" :style="position(target('map').bounds)"
        href="https://yandex.ru/maps/?text=Сезоны%20в%20Social%20Club%2C%20Санкт-Петербург%2C%20улица%20Рубинштейна%2C%2040%2F11"
        target="_blank" rel="noopener noreferrer" aria-label="Открыть карту: Сезоны в Social Club, ул. Рубинштейна, 40/11"></a>
      <form class="wedding-form" data-parallax-content="rsvp" aria-label="Подтвердить присутствие на свадьбе" @submit.prevent="submitReply">
        <h2 class="sr-only">планируете ли быть с нами в этот день?</h2>
        <label class="sr-only" for="guest-name">имя и фамилия</label>
        <input id="guest-name" v-model="fullName" class="wedding-name" :data-parallax-target="nameTarget.id" :style="nameStyle"
          name="fullName" autocomplete="name" maxlength="150" required :pattern="'.*\\S.*'" :disabled="replyState === 'sending'"
          @input="syncNameScroll" @scroll="syncNameScroll" />
        <fieldset :disabled="replyState === 'sending'">
          <legend class="sr-only">Планируете ли быть с нами в этот день?</legend>
          <label v-for="option in options" :key="option.id" class="wedding-option" :data-parallax-target="option.id" :style="optionStyle(option)">
            <input v-model="attendance" type="radio" name="attendance" :value="option.text" required />
            <span class="wedding-radio" aria-hidden="true"></span>
            <span class="sr-only">{{ option.text }}</span>
          </label>
        </fieldset>
        <button class="wedding-hit wedding-submit" :data-parallax-target="submitTarget.id" :style="position(submitTarget.bounds)"
          type="submit" :disabled="replyState === 'sending' || replyState === 'sent'" aria-describedby="reply-status"><span class="sr-only">отправить ответ</span></button>
        <p id="reply-status" class="wedding-reply-status" :data-parallax-target="submitTarget.id" :style="replyMessageStyle" role="status">{{ replyMessages[replyState] }}</p>
      </form>
      <nav class="wedding-contacts" data-parallax-content="contacts" aria-label="Связаться с Никитой и Анной">
        <h2 class="sr-only">обращайтесь по любым вопросам</h2>
        <a class="wedding-hit" :data-parallax-target="contacts[0]!.id" :style="position(contacts[0]!.bounds)" href="https://t.me/bboysquiz" target="_blank" rel="noopener noreferrer" aria-label="Никита — телеграм, @bboysquiz"></a>
        <a class="wedding-hit" :data-parallax-target="contacts[1]!.id" :style="position(contacts[1]!.bounds)" href="https://t.me/osa_anne" target="_blank" rel="noopener noreferrer" aria-label="Анна — телеграм, @osa_anne"></a>
      </nav>
      <div class="sr-only" role="timer" :aria-label="countdownDescription"><time datetime="2027-07-25T16:00:00+03:00">25 июля 2027, 16:00 (Москва)</time></div>
    </main>
  </div>
</template>

<style scoped>
.wedding-viewport { position: relative; overflow: hidden; }
.wedding-viewport::after {
  content: '';
  position: fixed;
  inset: -12px;
  z-index: 1;
  pointer-events: none;
  background: url('/grain.png') repeat;
  animation: grain-shift 480ms steps(1, end) infinite;
}
@keyframes grain-shift {
  0%, 100% { transform: translate3d(0, 0, 0); }
  12.5% { transform: translate3d(-7px, 4px, 0); }
  25% { transform: translate3d(8px, -5px, 0); }
  37.5% { transform: translate3d(-3px, -9px, 0); }
  50% { transform: translate3d(6px, 9px, 0); }
  62.5% { transform: translate3d(-10px, -2px, 0); }
  75% { transform: translate3d(3px, -7px, 0); }
  87.5% { transform: translate3d(-5px, 8px, 0); }
}
@media (prefers-reduced-motion: reduce) {
  .wedding-viewport::after { animation: none; }
}
.wedding-canvas { position: relative; isolation: isolate; transform-origin: top left; }
.wedding-canvas :deep(.variant-artwork) { position: absolute; inset: 0; pointer-events: none; }
.wedding-canvas :deep(.variant-artwork > svg[data-rendered-frame]) { position: relative; display: block; }
.dress-code {
  position: absolute;
  inset-inline: var(--edge-gutter);
  margin-top: 16px;
  container-type: inline-size;
  text-align: center;
  color: #ff8282;
}
.dress-code h2,
.dress-code dt {
  width: fit-content;
  margin-inline: auto;
  font-weight: 400;
  line-height: 1;
  letter-spacing: -0.04em;
  background: linear-gradient(#ea3030 10%, #951717 46%, #410908 92%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.dress-code h2 {
  margin-block: 0 26px;
  font-size: min(clamp(80px, 10vw, 120px), 21cqi);
  white-space: nowrap;
}
.dress-code dl {
  margin: 0;
  font-size: clamp(12.5px, 1.8vw, 17px);
  line-height: 1.4;
}
.dress-code dt {
  font-size: clamp(39px, 8vw, 60px);
  background-image: linear-gradient(#f04b49 20%, #be302d 90%);
}
.dress-code dd { margin: 11px 0 0; overflow-wrap: anywhere; }
.dress-code dl > div + div::before {
  content: '';
  display: block;
  width: 16px;
  height: 16px;
  margin: 23px auto 13px;
  background: url('/figma/hero-heart.svg') center / contain no-repeat;
}
.wedding-hit, .wedding-name, .wedding-option { position: absolute; pointer-events: auto; }
.wedding-hit { cursor: pointer; }
.wedding-hit:focus-visible { outline: 1px solid #ce2424; outline-offset: 4px; }
.wedding-form, .wedding-contacts { position: absolute; inset: 0; pointer-events: none; }
.wedding-form fieldset { padding: 0; margin: 0; border: 0; }
.wedding-name { font-family: 'Helvetica Neue'; color: transparent; caret-color: #ed6666; background: transparent; border: 0; border-radius: 0; padding: 0; outline: none; }
.wedding-name:focus-visible { border-bottom: 1px solid #ce2424; }
.wedding-option { cursor: pointer; }
.wedding-option input { position: absolute; margin: 0; width: var(--radio-size); height: var(--radio-size); opacity: 0; cursor: pointer; }
.wedding-radio { position: absolute; width: var(--radio-size); height: var(--radio-size); border-radius: 50%; pointer-events: none; }
.wedding-option input:checked + .wedding-radio { background: var(--radio-color); }
.wedding-option input:focus-visible + .wedding-radio { outline: var(--radio-stroke) solid var(--radio-color); outline-offset: 4px; }
.wedding-submit { border: 0; padding: 0; background: transparent; }
.wedding-submit:disabled { cursor: default; }
.wedding-reply-status {
  position: absolute;
  margin: 0;
  color: #8d1616;
  text-align: center;
  text-wrap: balance;
  font-size: clamp(15px, 2vw, 18px);
  line-height: 1.4;
}
</style>
