<script setup lang="ts">
import { computed } from 'vue'
import type { MatchBrief } from '@/lib/types'
import { oversText } from '@/engine'

const props = defineProps<{ m: MatchBrief; local?: boolean }>()
const s = computed(() => props.m.summary ?? { teams: { A: { name: 'Team A' }, B: { name: 'Team B' } } })
const isLive = computed(() => ['live', 'break', 'tied', 'setup'].includes(props.m.status))
const label = computed(
  () =>
    ({ live: 'LIVE', break: 'INNINGS BREAK', tied: 'TIED · SUPER OVER?', setup: 'STARTING', completed: 'RESULT', abandoned: 'ABANDONED' })[
      props.m.status
    ] ?? props.m.status,
)
</script>

<template>
  <RouterLink :to="`/m/${m.id}`" class="card block p-4">
    <div class="mb-2 flex items-center gap-2">
      <span
        class="rounded-full px-2.5 py-0.5 text-[11px] font-black tracking-wider"
        :class="isLive ? 'bg-red text-white' : m.status === 'abandoned' ? 'bg-line text-muted' : 'bg-teal/10 text-teal'"
      >
        <span v-if="m.status === 'live'" class="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-white align-middle" />{{ label }}
      </span>
      <span v-if="m.title" class="truncate text-sm font-semibold text-muted">{{ m.title }}</span>
      <span v-if="local" class="ml-auto text-[11px] font-bold text-yellow">not uploaded yet</span>
    </div>
    <div v-for="side in ['A', 'B'] as const" :key="side" class="flex items-baseline justify-between py-0.5">
      <span class="font-bold" :class="s.battingSide === side ? 'text-red' : ''">{{ s.teams[side]?.name }}</span>
      <span v-if="s.teams[side]?.batted" class="text-lg font-black">
        {{ s.teams[side].runs }}/{{ s.teams[side].wickets }}
        <span class="text-sm font-semibold text-muted">({{ oversText(s.teams[side].balls ?? 0) }})</span>
      </span>
      <span v-else class="text-sm text-muted">yet to bat</span>
    </div>
    <div v-if="m.result" class="mt-2 text-sm font-bold text-teal">{{ m.result }}</div>
  </RouterLink>
</template>
