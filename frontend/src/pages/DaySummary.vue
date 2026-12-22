<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import Avatar from '@/components/Avatar.vue'
import SkelBlock from '@/components/skeleton/SkelBlock.vue'
import SkelRows from '@/components/skeleton/SkelRows.vue'
import ShareSheet from '@/components/ShareSheet.vue'
import DayCard from '@/components/cards/DayCard.vue'
import { cachedApi } from '@/lib/api'
import { buildDay } from '@/lib/day'
import { useSync } from '@/stores/sync'
import { useData } from '@/stores/data'
import { useAuth } from '@/stores/auth'
import { prettyDate, fmt } from '@/lib/util'
import { oversText, type MatchDoc } from '@/engine'
import type { FullMatch } from '@/lib/matches'

const route = useRoute()
const data = useData()
const auth = useAuth()
const sync = useSync()
const date = route.params.date as string
const docs = ref<MatchDoc[]>([])
const loading = ref(true)
const sharing = ref(false)

async function load() {
  try {
    await cachedApi<FullMatch[]>(`/days/${date}`, async (list, fromCache) => {
      if (!fromCache) await sync.pruneDeleted()
      await merge(list)
    })
  } catch {
    await merge([])
  }
}

async function merge(list: FullMatch[]) {
  const byId = new Map<string, MatchDoc>()
  for (const m of list) byId.set(m.id, m.doc)
  if (auth.isScorer) {
    for (const id of await sync.localMatchIds()) {
      const d = await sync.getLocalMatch(id)
      if (d && d.date === date && (!byId.has(id) || byId.get(id)!.rev < d.rev)) byId.set(id, d)
    }
  }
  docs.value = [...byId.values()]
  loading.value = false
}
let timer: ReturnType<typeof setInterval>
onMounted(() => {
  if (!data.loaded) data.load()
  load()
  timer = setInterval(load, 20000)
})
onUnmounted(() => clearInterval(timer))

const day = computed(() => buildDay(docs.value, data.settings.points))
const n = (pid?: string) => data.name(pid)
const sr = (r: number, b: number) => (b ? (r / b) * 100 : 0)
const ec = (r: number, b: number) => (b ? (r / b) * 6 : 0)

const performers = computed(() => {
  const d = day.value
  return [
    d.topRuns && { label: 'Top run-scorer', pid: d.topRuns.pid, value: `${d.topRuns.runs} runs` },
    d.topWickets && { label: 'Top wicket-taker', pid: d.topWickets.pid, value: `${d.topWickets.wickets} wickets` },
    d.topSixes && { label: 'Most sixes', pid: d.topSixes.pid, value: `${d.topSixes.sixes} sixes` },
    d.bestSR && { label: 'Best strike rate', pid: d.bestSR.pid, value: `${fmt(sr(d.bestSR.runs, d.bestSR.balls), 0)} (${d.bestSR.balls} balls)` },
    d.bestEcon && { label: 'Best economy', pid: d.bestEcon.pid, value: `${fmt(ec(d.bestEcon.bowlRuns, d.bestEcon.bowlBalls), 2)} (${oversText(d.bestEcon.bowlBalls)} ov)` },
  ].filter(Boolean) as { label: string; pid: string; value: string }[]
})
</script>

<template>
  <div class="space-y-4">
    <div>
      <span class="chip">Day summary</span>
      <h1 class="mt-2 text-2xl">{{ prettyDate(date) }}</h1>
      <div v-if="loading" class="skel mt-1 h-4 w-24" />
      <p v-else class="text-muted">
        {{ day.matches.length }} match{{ day.matches.length === 1 ? '' : 'es' }}
        <template v-if="day.matches.length !== day.done.length"> · {{ day.matches.length - day.done.length }} still going</template>
      </p>
    </div>

    <div v-if="loading" class="space-y-4">
      <div class="grid grid-cols-2 gap-3"><SkelBlock :height="110" :title="false" /><SkelBlock :height="110" :title="false" /></div>
      <SkelRows :count="3" :avatar="0" />
      <SkelRows :count="4" :avatar="36" />
    </div>
    <p v-else-if="!day.matches.length" class="card p-6 text-center text-muted">No matches on this day.</p>

    <template v-else>
      <button v-if="day.done.length" class="btn-primary btn-sm w-full" @click="sharing = true">📤 Share the day</button>
      <ShareSheet :open="sharing" title="Day card" :filename="`jigyasu-cricket-${date}`" @close="sharing = false">
        <template #default="{ format }"><DayCard :day="day" :date="date" :square="format === 'square'" /></template>
      </ShareSheet>
      <!-- stars of the day -->
      <section v-if="day.playerOfDay || day.favOfDay" class="grid grid-cols-2 gap-3">
        <div v-if="day.playerOfDay" class="card bg-ink p-4 text-white">
          <div class="text-[11px] font-black tracking-wider text-yellow">PLAYER OF THE DAY</div>
          <Avatar class="mt-2" :pid="day.playerOfDay.pid" :size="48" />
          <div class="mt-2 font-black">{{ n(day.playerOfDay.pid) }}</div>
          <div class="text-sm text-white/70">{{ day.playerOfDay.points }} points</div>
        </div>
        <div v-if="day.favOfDay" class="card p-4">
          <div class="text-[11px] font-black tracking-wider text-red">FAVOURITE OF THE DAY</div>
          <Avatar class="mt-2" :pid="day.favOfDay.pid" :size="48" />
          <div class="mt-2 font-black">{{ n(day.favOfDay.pid) }}</div>
          <div class="text-sm text-muted">{{ day.favOfDay.favs }} pick{{ day.favOfDay.favs === 1 ? '' : 's' }}</div>
        </div>
      </section>

      <!-- results -->
      <section class="card divide-y divide-line">
        <h2 class="px-4 py-3 text-base">Results</h2>
        <RouterLink v-for="(m, k) in day.matches" :key="m.doc.id" :to="`/m/${m.doc.id}`" class="block px-4 py-3">
          <div class="text-xs font-bold text-muted">Match {{ k + 1 }}{{ m.doc.title ? ` · ${m.doc.title}` : '' }}</div>
          <div class="mt-1 text-sm">
            <span v-for="(inn, j) in m.state.innings.filter((i) => !i.superOver)" :key="inn.no">
              <span v-if="j" class="text-muted"> v </span>
              <b>{{ m.doc.teams[inn.batting].name }}</b> {{ inn.runs }}/{{ inn.wickets }}
            </span>
          </div>
          <div class="text-sm font-bold" :class="m.state.result ? 'text-teal' : 'text-red'">
            {{ m.state.result?.text ?? 'In progress' }}
          </div>
        </RouterLink>
      </section>

      <!-- running tally -->
      <section v-for="(r, k) in day.rivalries" :key="k" class="card p-4 text-center">
        <div class="text-[11px] font-black tracking-wider text-teal">SAME TEAMS · TODAY'S TALLY</div>
        <div class="mt-2 flex items-center justify-center gap-4">
          <div class="flex-1 text-right font-bold">{{ r.names[0] }}</div>
          <div class="text-3xl font-black">{{ r.wins[0] }} – {{ r.wins[1] }}</div>
          <div class="flex-1 text-left font-bold">{{ r.names[1] }}</div>
        </div>
        <div v-if="r.ties" class="text-sm text-muted">{{ r.ties }} tied</div>
      </section>

      <!-- performers -->
      <section v-if="performers.length" class="card divide-y divide-line">
        <h2 class="px-4 py-3 text-base">Top of the day</h2>
        <RouterLink v-for="p in performers" :key="p.label" :to="`/players/${p.pid}`" class="flex items-center gap-3 px-4 py-2.5">
          <Avatar :pid="p.pid" :size="36" />
          <div>
            <div class="text-xs font-semibold text-muted">{{ p.label }}</div>
            <div class="font-bold">{{ n(p.pid) }}</div>
          </div>
          <div class="ml-auto text-right text-sm font-black">{{ p.value }}</div>
        </RouterLink>
      </section>

      <!-- highlights -->
      <section class="card p-4">
        <h2 class="mb-2 text-base">Highlights</h2>
        <ul class="space-y-1.5 text-sm">
          <li v-if="day.highlights.highestTotal">
            🏔️ Highest total: <b>{{ day.highlights.highestTotal.doc.teams[day.highlights.highestTotal.side].name }}</b>
            {{ day.highlights.highestTotal.runs }}/{{ day.highlights.highestTotal.wickets }}
          </li>
          <li v-if="day.highlights.closest">🎯 Closest finish: {{ day.highlights.closest.text }}</li>
          <li v-if="day.highlights.bestFigures">
            🔥 Best bowling: <b>{{ n(day.highlights.bestFigures.pid) }}</b>
            {{ day.highlights.bestFigures.wickets }}/{{ day.highlights.bestFigures.runs }}
          </li>
          <li v-if="day.highlights.sixFest">
            💥 Six-fest: {{ day.highlights.sixFest.sixes }} sixes in
            {{ day.highlights.sixFest.doc.teams.A.name }} v {{ day.highlights.sixFest.doc.teams.B.name }}
          </li>
        </ul>
      </section>

      <!-- all players -->
      <section class="card overflow-hidden">
        <h2 class="px-4 py-3 text-base">Everyone's day</h2>
        <table class="w-full text-sm">
          <thead class="text-xs text-muted">
            <tr><th class="px-4 text-left font-semibold">Player</th><th class="px-1 text-right">R</th><th class="px-1 text-right">W</th><th class="pr-4 pl-1 text-right">Pts</th></tr>
          </thead>
          <tbody>
            <tr v-for="t in [...day.totals].sort((a, b) => b.points - a.points)" :key="t.pid" class="border-t border-line">
              <td class="px-4 py-2 font-bold">{{ n(t.pid) }}</td>
              <td class="px-1 text-right">{{ t.runs }}</td>
              <td class="px-1 text-right">{{ t.wickets }}</td>
              <td class="pr-4 pl-1 text-right font-black">{{ t.points }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>
