<script setup lang="ts">
import { computed } from 'vue'
import CardFrame from './CardFrame.vue'
import { oversText, type MatchDoc, type MatchState } from '@/engine'
import { useData } from '@/stores/data'

// Top two batters and bowlers of each side.
const props = defineProps<{ doc: MatchDoc; state: MatchState; square?: boolean }>()
const data = useData()
const n = computed(() => (props.square ? 1 : 2))
const sides = computed(() =>
  props.state.innings
    .filter((i) => !i.superOver)
    .map((i) => ({
      name: props.doc.teams[i.batting].name,
      score: `${i.runs}/${i.wickets} (${oversText(i.legalBalls)})`,
      bat: [...i.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls).slice(0, n.value),
      bowl: [...(props.state.innings.find((x) => x.no !== i.no && x.batting === i.bowling && !x.superOver)?.bowlers ?? [])]
        .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
        .slice(0, n.value),
    })),
)
</script>

<template>
  <CardFrame label="Top performers" :sub="state.result?.text">
    <div class="space-y-6">
      <div v-for="s in sides" :key="s.name" class="rounded-[32px] bg-white p-8 shadow-xl">
        <div class="mb-4 flex items-baseline justify-between border-b-4 border-line pb-3">
          <span class="text-[44px] font-black">{{ s.name }}</span>
          <span class="text-[36px] font-black text-red">{{ s.score }}</span>
        </div>
        <div class="grid grid-cols-2 gap-8 text-[32px]">
          <div>
            <div class="mb-2 text-[22px] font-black tracking-[0.15em] text-teal">BATTING</div>
            <div v-for="b in s.bat" :key="b.pid" class="flex justify-between font-bold">
              <span>{{ data.short(b.pid) }}</span><span class="font-black">{{ b.runs }}{{ b.out ? '' : '*' }} <span class="text-[24px] text-muted">({{ b.balls }})</span></span>
            </div>
          </div>
          <div>
            <div class="mb-2 text-[22px] font-black tracking-[0.15em] text-teal">BOWLING</div>
            <div v-for="b in s.bowl" :key="b.pid" class="flex justify-between font-bold">
              <span>{{ data.short(b.pid) }}</span><span class="font-black">{{ b.wickets }}/{{ b.runs }} <span class="text-[24px] text-muted">({{ oversText(b.balls) }})</span></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </CardFrame>
</template>
