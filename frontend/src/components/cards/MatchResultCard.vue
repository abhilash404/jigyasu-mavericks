<script setup lang="ts">
import { computed } from 'vue'
import CardFrame from './CardFrame.vue'
import Avatar from '../Avatar.vue'
import { oversText, type MatchDoc, type MatchState } from '@/engine'
import { useData } from '@/stores/data'
import { prettyDate } from '@/lib/util'

const props = defineProps<{ doc: MatchDoc; state: MatchState; pom?: { pid: string; points: number } | null; square?: boolean }>()
const data = useData()
const line = (side: 'A' | 'B') => props.state.innings.find((i) => i.batting === side && !i.superOver)
const winner = computed(() => props.state.result?.winner)
</script>

<template>
  <CardFrame label="Match result" :sub="prettyDate(doc.date)">
    <div class="mt-4 space-y-5">
      <div
        v-for="side in ['A', 'B'] as const"
        :key="side"
        class="flex items-center justify-between rounded-[36px] px-12 shadow-xl"
        :class="[winner === side ? 'bg-ink text-white' : 'bg-white', square ? 'py-7' : 'py-10']"
      >
        <div class="text-[52px] leading-none font-black">{{ doc.teams[side].name }}</div>
        <div v-if="line(side)" class="text-right">
          <span class="text-[84px] leading-none font-black">{{ line(side)!.runs }}/{{ line(side)!.wickets }}</span>
          <span class="ml-3 text-[34px] font-bold opacity-60">({{ oversText(line(side)!.legalBalls) }})</span>
        </div>
      </div>
    </div>
    <div class="mt-8 text-center text-[50px] leading-tight font-black text-red">{{ state.result?.text ?? 'In progress' }}</div>
    <div class="mt-auto grid gap-6" :class="pom && doc.fav ? 'grid-cols-2' : 'grid-cols-1'">
      <div v-if="pom" class="flex items-center gap-6 rounded-[32px] bg-white p-7 shadow-xl">
        <Avatar :pid="pom.pid" :size="square ? 110 : 140" />
        <div>
          <div class="text-[22px] font-black tracking-[0.15em] text-teal">PLAYER OF THE MATCH</div>
          <div class="text-[42px] leading-tight font-black">{{ data.short(pom.pid) }}</div>
          <div class="text-[26px] font-bold text-muted">{{ pom.points }} points</div>
        </div>
      </div>
      <div v-if="doc.fav" class="flex items-center gap-6 rounded-[32px] bg-white p-7 shadow-xl">
        <Avatar :pid="doc.fav" :size="square ? 110 : 140" />
        <div>
          <div class="text-[22px] font-black tracking-[0.15em] text-red">FAVOURITE PLAYER</div>
          <div class="text-[42px] leading-tight font-black">{{ data.short(doc.fav) }}</div>
        </div>
      </div>
    </div>
  </CardFrame>
</template>
