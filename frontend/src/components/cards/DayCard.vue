<script setup lang="ts">
import CardFrame from './CardFrame.vue'
import Avatar from '../Avatar.vue'
import type { DaySummaryData } from '@/lib/day'
import { useData } from '@/stores/data'
import { prettyDate } from '@/lib/util'

const props = defineProps<{ day: DaySummaryData; date: string; square?: boolean }>()
const data = useData()
const shown = () => props.day.done.slice(0, props.square ? 3 : 5)
</script>

<template>
  <CardFrame label="Match day" :sub="prettyDate(date)" dark>
    <div class="text-[64px] leading-none font-black">{{ day.done.length }} match{{ day.done.length === 1 ? '' : 'es' }} on the turf</div>
    <div class="mt-8 space-y-3">
      <div v-for="m in shown()" :key="m.doc.id" class="rounded-[24px] bg-white/10 px-8 py-4 text-[30px]">
        <span class="font-black text-yellow">{{ m.state.result?.text }}</span>
      </div>
    </div>
    <div v-for="r in day.rivalries.slice(0, 1)" :key="r.names.join()" class="mt-6 text-center text-[40px] font-black">
      {{ r.names[0] }} {{ r.wins[0] }} – {{ r.wins[1] }} {{ r.names[1] }}
    </div>
    <div class="mt-auto grid grid-cols-2 gap-6">
      <div v-if="day.playerOfDay" class="rounded-[32px] bg-white p-7 text-blue">
        <div class="text-[22px] font-black tracking-[0.15em] text-red">PLAYER OF THE DAY</div>
        <div class="mt-3 flex items-center gap-5">
          <Avatar :pid="day.playerOfDay.pid" :size="110" />
          <div>
            <div class="text-[40px] leading-tight font-black">{{ data.short(day.playerOfDay.pid) }}</div>
            <div class="text-[26px] font-bold text-muted">{{ day.playerOfDay.points }} pts</div>
          </div>
        </div>
      </div>
      <div class="space-y-3 rounded-[32px] bg-white p-7 text-[28px] text-blue">
        <div v-if="day.topRuns"><b>🏏 {{ data.short(day.topRuns.pid) }}</b> {{ day.topRuns.runs }} runs</div>
        <div v-if="day.topWickets"><b>🎯 {{ data.short(day.topWickets.pid) }}</b> {{ day.topWickets.wickets }} wkts</div>
        <div v-if="day.topSixes"><b>💥 {{ data.short(day.topSixes.pid) }}</b> {{ day.topSixes.sixes }} sixes</div>
        <div v-if="day.favOfDay"><b>❤️ {{ data.short(day.favOfDay.pid) }}</b> fan favourite</div>
      </div>
    </div>
  </CardFrame>
</template>
