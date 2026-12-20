<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import Sheet from './Sheet.vue'
import { CARD_SIZE, downloadBlob, renderCard, shareImage, type CardFormat } from '@/lib/share'

// Preview of a share card plus Share / Download buttons.
// The card in the slot is laid out at its real size (1080 px wide) and shrunk to fit.
const props = defineProps<{ open: boolean; title: string; filename: string }>()
const emit = defineEmits<{ close: [] }>()
const format = ref<CardFormat>('portrait')
const box = ref<HTMLElement | null>(null)
const card = ref<HTMLElement | null>(null)
const width = ref(340)
const busy = ref(false)
const msg = ref('')

const size = computed(() => CARD_SIZE[format.value])
const scale = computed(() => width.value / size.value.w)

function measure() {
  if (box.value) width.value = box.value.clientWidth
}
onMounted(() => window.addEventListener('resize', measure))
onUnmounted(() => window.removeEventListener('resize', measure))
watch(
  () => props.open,
  async (o) => {
    msg.value = ''
    if (o) {
      await nextTick()
      measure()
    }
  },
)

async function make(): Promise<Blob | null> {
  if (!card.value) return null
  busy.value = true
  msg.value = ''
  try {
    return await renderCard(card.value, format.value)
  } catch (e) {
    msg.value = (e as Error).message
    return null
  } finally {
    busy.value = false
  }
}
async function share() {
  const blob = await make()
  if (!blob) return
  const r = await shareImage(blob, `${props.filename}-${format.value}.png`, props.title)
  if (r === 'downloaded') msg.value = 'Saved to your downloads.'
}
async function download() {
  const blob = await make()
  if (blob) downloadBlob(blob, `${props.filename}-${format.value}.png`)
}
</script>

<template>
  <Sheet :open="open" :title="title" @close="emit('close')">
    <div class="mb-3 grid grid-cols-2 gap-1 rounded-full border border-line bg-white p-1">
      <button
        v-for="f in ['portrait', 'square'] as CardFormat[]"
        :key="f"
        class="rounded-full py-1.5 text-sm font-bold capitalize"
        :class="format === f ? 'bg-ink text-white' : 'text-muted'"
        @click="format = f"
      >
        {{ f === 'portrait' ? 'Portrait 4:5' : 'Square 1:1' }}
      </button>
    </div>
    <div ref="box" class="w-full overflow-hidden rounded-xl shadow-md" :style="{ height: `${size.h * scale}px` }">
      <div :style="{ width: `${size.w}px`, height: `${size.h}px`, transform: `scale(${scale})`, transformOrigin: 'top left' }">
        <div ref="card" :style="{ width: `${size.w}px`, height: `${size.h}px` }">
          <slot :format="format" />
        </div>
      </div>
    </div>
    <div class="mt-4 grid grid-cols-2 gap-2">
      <button class="btn-primary" :disabled="busy" @click="share">{{ busy ? 'Making…' : 'Share' }}</button>
      <button class="btn-ghost" :disabled="busy" @click="download">Download</button>
    </div>
    <p v-if="msg" class="mt-2 text-center text-sm font-semibold text-muted">{{ msg }}</p>
  </Sheet>
</template>
