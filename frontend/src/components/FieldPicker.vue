<script setup lang="ts">
import { ref } from 'vue'
import { angleFromPoint, vectorOf, zoneName } from '@/lib/field'

// Top-down field from the umpire's view (batter at the top). The scorer taps where the ball went.
const props = defineProps<{ hand?: 'R' | 'L'; runs: number }>()
const emit = defineEmits<{ pick: [number]; skip: [] }>()
const svg = ref<SVGSVGElement | null>(null)
const tapped = ref<number | null>(null)
const C = 150 // centre (batter)

function tap(e: PointerEvent) {
  const box = svg.value!.getBoundingClientRect()
  const x = ((e.clientX - box.left) / box.width) * 300 - C
  const y = ((e.clientY - box.top) / box.height) * 300 - C
  const a = angleFromPoint(x, y)
  tapped.value = a
  setTimeout(() => emit('pick', a), 180)
}
// umpire's view: a right-hander's off side is on the left
const offRight = () => (props.hand ?? 'R') === 'L'
</script>

<template>
  <div>
    <svg
      ref="svg"
      viewBox="0 0 300 300"
      class="mx-auto block w-full max-w-[340px] touch-none select-none"
      @pointerdown="tap"
    >
      <circle cx="150" cy="150" r="146" fill="#2f8f4e" />
      <circle cx="150" cy="150" r="146" fill="none" stroke="#fff" stroke-width="3" />
      <circle cx="150" cy="150" r="78" fill="none" stroke="#ffffff88" stroke-width="2" stroke-dasharray="6 6" />
      <rect x="141" y="138" width="18" height="52" rx="2" fill="#e8d6a8" />
      <circle cx="150" cy="144" r="5" fill="#141031" />
      <text x="150" y="26" text-anchor="middle" fill="#ffffffaa" font-size="11" font-weight="700">BEHIND</text>
      <text :x="offRight() ? 262 : 38" y="154" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">OFF</text>
      <text :x="offRight() ? 38 : 262" y="154" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">LEG</text>
      <text x="150" y="286" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">STRAIGHT</text>
      <line
        v-if="tapped !== null"
        x1="150"
        y1="150"
        :x2="150 + vectorOf(tapped).x * 140"
        :y2="150 + vectorOf(tapped).y * 140"
        stroke="#fdc24b"
        stroke-width="5"
        stroke-linecap="round"
      />
    </svg>
    <p class="mt-2 h-6 text-center font-bold">
      {{ tapped !== null ? zoneName(tapped, hand) : 'Tap where the ball went' }}
    </p>
    <button class="btn-ghost mt-2 w-full" @click="emit('skip')">Skip</button>
  </div>
</template>
