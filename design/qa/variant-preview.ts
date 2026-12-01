import { createApp, h, ref } from 'vue'
import './style.css'
import WeddingInvitation from './components/WeddingInvitation.vue'

createApp({
  setup() {
    const mode = ref<'scale' | 'background'>('scale')
    return () => h('div', [
      h('select', { 'aria-label': 'Preview resize mode', value: mode.value, style: 'position:fixed;right:20px;top:20px;z-index:100', onChange: (event: Event) => { mode.value = (event.target as HTMLSelectElement).value as typeof mode.value } }, [h('option', { value: 'scale' }, 'Scale'), h('option', { value: 'background' }, 'Background')]),
      h(WeddingInvitation, { resizeMode: mode.value }),
    ])
  },
}).mount('#app')
