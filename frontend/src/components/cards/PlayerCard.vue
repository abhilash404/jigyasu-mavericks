<script setup lang="ts">
import { computed } from 'vue'
import CardFrame from './CardFrame.vue'
import Avatar from '../Avatar.vue'
import { fmt } from '@/lib/util'
import { ROLES, type Player } from '@/lib/types'

// FIFA-style player card: a big rating, photo and six key numbers.
const props = defineProps<{ player: Player; career: any; recentRuns: number[]; square?: boolean }>()
const rating = computed(() => {
  const c = props.career
  if (!c?.matches) return 50
  return Math.max(40, Math.min(99, Math.round(45 + (c.points / c.matches) * 1.2)))
})
const stats = computed(() => {
  const c = props.career ?? {}
  return [
    ['MAT', c.matches ?? 0],
    ['RUN', c.runs ?? 0],
    ['SR', fmt(c.strikeRate, 0)],
    ['WKT', c.wickets ?? 0],
    ['ECO', fmt(c.economy, 1)],
    ['CT', c.catches ?? 0],
  ]
})
const maxRun = computed(() => Math.max(10, ...props.recentRuns))
</script>

<template>
  <CardFrame label="Player card" :sub="ROLES[player.role] ?? player.role">
    <div class="mx-auto flex w-[760px] flex-1 flex-col rounded-[48px] bg-gradient-to-b from-yellow via-[#f7d98b] to-[#e9a21b] p-10 shadow-2xl">
      <div class="flex items-start gap-8">
        <div class="text-blue">
          <div class="text-[120px] leading-none font-black">{{ rating }}</div>
          <div class="text-[34px] font-black tracking-wider">{{ player.batHand === 'L' ? 'LHB' : 'RHB' }}</div>
        </div>
        <Avatar class="ml-auto border-8 border-white shadow-xl" :pid="player.id" :size="square ? 250 : 300" />
      </div>
      <div class="mt-6 border-b-4 border-blue/20 pb-4 text-center text-[64px] leading-none font-black text-blue uppercase">
        {{ player.nickname || player.name }}
      </div>
      <div class="mt-6 grid grid-cols-3 gap-y-5 text-blue">
        <div v-for="s in stats" :key="s[0]" class="text-center">
          <span class="text-[52px] font-black">{{ s[1] }}</span>
          <span class="ml-2 text-[28px] font-bold opacity-70">{{ s[0] }}</span>
        </div>
      </div>
      <div v-if="!square && recentRuns.length" class="mt-auto">
        <div class="mb-2 text-[22px] font-black tracking-[0.15em] text-blue/70">RUNS · LAST {{ recentRuns.length }}</div>
        <div class="flex h-[120px] items-end gap-3">
          <div v-for="(r, i) in recentRuns" :key="i" class="flex-1 rounded-t-xl bg-red" :style="{ height: `${Math.max(6, (r / maxRun) * 100)}%` }" />
        </div>
      </div>
    </div>
  </CardFrame>
</template>
