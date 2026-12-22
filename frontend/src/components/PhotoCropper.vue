<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import Sheet from './Sheet.vue'

// Crop a photo to a square before upload. Drag to move, pinch or use the
// slider to zoom. The circle shows how it will look as a profile picture.
const props = defineProps<{ file: File | null }>()
const emit = defineEmits<{ done: [Blob]; cancel: [] }>()

const OUT = 800 // saved size (px), sharp enough for the enlarged view
const V = 288 // on-screen crop box (px)

const url = ref<string | null>(null)
const img = ref<HTMLImageElement | null>(null)
const nat = ref({ w: 1, h: 1 })
const zoom = ref(1)
const pos = ref({ x: 0, y: 0 }) // image centre offset from the box centre, screen px
const busy = ref(false)

const baseScale = computed(() => Math.max(V / nat.value.w, V / nat.value.h))
const scale = computed(() => baseScale.value * zoom.value)

watch(
  () => props.file,
  (f) => {
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = f ? URL.createObjectURL(f) : null
    zoom.value = 1
    pos.value = { x: 0, y: 0 }
  },
  { immediate: true },
)
onUnmounted(() => {
  if (url.value) URL.revokeObjectURL(url.value)
})

function onLoad() {
  if (!img.value) return
  nat.value = { w: img.value.naturalWidth || 1, h: img.value.naturalHeight || 1 }
}

/** keep the image covering the whole box */
function clamp(p: { x: number; y: number }) {
  const mx = Math.max(0, (nat.value.w * scale.value - V) / 2)
  const my = Math.max(0, (nat.value.h * scale.value - V) / 2)
  return { x: Math.min(mx, Math.max(-mx, p.x)), y: Math.min(my, Math.max(-my, p.y)) }
}
watch(zoom, () => (pos.value = clamp(pos.value)))

// ---- drag and pinch ----
const pointers = new Map<number, { x: number; y: number }>()
let pinchStart = 0
let zoomStart = 1

function down(e: PointerEvent) {
  ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    pinchStart = Math.hypot(a.x - b.x, a.y - b.y)
    zoomStart = zoom.value
  }
}
function move(e: PointerEvent) {
  const prev = pointers.get(e.pointerId)
  if (!prev) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 1) {
    pos.value = clamp({ x: pos.value.x + e.clientX - prev.x, y: pos.value.y + e.clientY - prev.y })
  } else if (pointers.size === 2 && pinchStart) {
    const [a, b] = [...pointers.values()]
    const d = Math.hypot(a.x - b.x, a.y - b.y)
    zoom.value = Math.min(4, Math.max(1, (zoomStart * d) / pinchStart))
  }
}
function up(e: PointerEvent) {
  pointers.delete(e.pointerId)
  if (pointers.size < 2) pinchStart = 0
}
function wheel(e: WheelEvent) {
  zoom.value = Math.min(4, Math.max(1, zoom.value - e.deltaY * 0.002))
}

async function save() {
  if (!img.value) return
  busy.value = true
  const s = scale.value
  const side = V / s // size of the crop in image pixels
  const cx = nat.value.w / 2 - pos.value.x / s
  const cy = nat.value.h / 2 - pos.value.y / s
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = OUT
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img.value, cx - side / 2, cy - side / 2, side, side, 0, 0, OUT, OUT)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.88))
  busy.value = false
  if (blob) emit('done', blob)
}
</script>

<template>
  <Sheet :open="!!file" title="Crop photo" @close="emit('cancel')">
    <div
      class="relative mx-auto touch-none overflow-hidden rounded-2xl bg-ink select-none"
      :style="{ width: `${V}px`, height: `${V}px` }"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="up"
      @wheel.prevent="wheel"
    >
      <img
        v-if="url"
        ref="img"
        :src="url"
        alt=""
        draggable="false"
        class="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
        :style="{
          width: `${nat.w * scale}px`,
          height: `${nat.h * scale}px`,
          transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`,
        }"
        @load="onLoad"
      />
      <!-- circle preview: darken everything outside it -->
      <div class="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_9999px_rgba(20,16,49,0.55)] ring-2 ring-white/80" />
    </div>
    <p class="mt-2 text-center text-sm text-muted">Drag to move · pinch or slide to zoom</p>
    <input v-model.number="zoom" type="range" min="1" max="4" step="0.01" class="mt-3 w-full accent-red" aria-label="Zoom" />
    <div class="mt-4 grid grid-cols-2 gap-2">
      <button type="button" class="btn-ghost" @click="emit('cancel')">Cancel</button>
      <button type="button" class="btn-primary" :disabled="busy" @click="save">Use photo</button>
    </div>
  </Sheet>
</template>
