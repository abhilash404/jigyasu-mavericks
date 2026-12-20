<script setup lang="ts">
import { computed } from 'vue'
import { vectorOf } from '@/lib/field'

// Every scoring shot as a line from the batter. Fours yellow, sixes red.
const props = withDefaults(defineProps<{ shots: { a: number; r: number }[]; size?: number; hand?: 'R' | 'L' }>(), {
  size: 260,
})
const lines = computed(() =>
  props.shots.map((s) => {
    const len = s.r >= 6 ? 138 : s.r === 4 ? 130 : 55 + Math.min(s.r, 3) * 18
    const v = vectorOf(s.a)
    return {
      x: 150 + v.x * len,
      y: 150 + v.y * len,
      color: s.r >= 6 ? '#df5d57' : s.r === 4 ? '#fdc24b' : '#ffffff',
      w: s.r >= 4 ? 3 : 2,
    }
  }),
)
// drawn from the umpire's view, like the scoring screen: a right-hander's off side is on the left
const offRight = computed(() => (props.hand ?? 'R') === 'L')
</script>

<template>
  <svg viewBox="0 0 300 300" class="mx-auto block h-auto w-full" :style="{ maxWidth: `${size}px` }">
    <circle cx="150" cy="150" r="146" fill="#2f8f4e" />
    <circle cx="150" cy="150" r="78" fill="none" stroke="#ffffff55" stroke-width="2" stroke-dasharray="6 6" />
    <rect x="143" y="142" width="14" height="40" rx="2" fill="#e8d6a8" />
    <line v-for="(l, i) in lines" :key="i" x1="150" y1="150" :x2="l.x" :y2="l.y" :stroke="l.color" :stroke-width="l.w" stroke-linecap="round" opacity="0.9" />
    <text :x="offRight ? 268 : 32" y="154" text-anchor="middle" fill="#fff" font-size="12" font-weight="700">OFF</text>
    <text :x="offRight ? 32 : 268" y="154" text-anchor="middle" fill="#fff" font-size="12" font-weight="700">LEG</text>
  </svg>
</template>
