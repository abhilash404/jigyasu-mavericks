<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Sheet from '@/components/Sheet.vue'
import { useSync } from '@/stores/sync'
import Avatar from '@/components/Avatar.vue'
import SkelBlock from '@/components/skeleton/SkelBlock.vue'
import SkelRows from '@/components/skeleton/SkelRows.vue'
import ChartBox from '@/components/ChartBox.vue'
import ShareSheet from '@/components/ShareSheet.vue'
import MatchResultCard from '@/components/cards/MatchResultCard.vue'
import PerformersCard from '@/components/cards/PerformersCard.vue'
import { slug } from '@/lib/share'
import WagonWheel from '@/components/WagonWheel.vue'
import type { ChartConfiguration } from 'chart.js'
import {
  ballLabel,
  currentOverBalls,
  deriveMatch,
  economy,
  oversText,
  playerMatchStats,
  playerOfMatch,
  pointsBreakdown,
  strikeRate,
  type MatchDoc,
  type MatchState,
} from '@/engine'
import { pointsInputOf } from '@/engine/stats'
import { api, cachedApi } from '@/lib/api'
import { loadMatch, type FullMatch } from '@/lib/matches'
import { pointsFor } from '@/lib/matchPayload'
import { dismissalText, wormPoints } from '@/lib/scorecard'
import { fmt, prettyDate } from '@/lib/util'
import { useAuth } from '@/stores/auth'
import { useData } from '@/stores/data'

const route = useRoute()
const auth = useAuth()
const data = useData()
const id = route.params.id as string

const doc = ref<MatchDoc | null>(null)
const meta = ref<FullMatch | null>(null)
const notFound = ref(false)
const tab = ref<'score' | 'charts' | 'awards'>('score')
const innIdx = ref<number | null>(null)
const sharing = ref<null | 'result' | 'perf'>(null)
const confirmDelete = ref(false)
const router = useRouter()
async function deleteMatch() {
  try {
    await api(`/matches/${id}`, { method: 'DELETE' })
  } catch {
    /* not on the server yet */
  }
  await useSync().forgetMatch(id)
  router.replace('/matches')
}

async function load() {
  if (auth.isScorer) {
    const m = await loadMatch(id)
    if (m) {
      doc.value = m.doc
      meta.value = m.server ?? null
    } else notFound.value = true
    return
  }
  try {
    // first load shows the saved copy at once; live polling always goes to the server
    const fetchOnce = async () => {
      meta.value = await api<FullMatch>(`/matches/${id}`)
      doc.value = meta.value.doc
    }
    if (doc.value) await fetchOnce()
    else
      await cachedApi<FullMatch>(`/matches/${id}`, (m) => {
        meta.value = m
        doc.value = m.doc
      })
  } catch {
    if (!doc.value) notFound.value = true
  }
}

let timer: ReturnType<typeof setInterval>
onMounted(async () => {
  if (!data.loaded) data.load()
  await load()
  timer = setInterval(() => {
    if (state.value && !finished.value) load()
  }, 5000)
})
onUnmounted(() => clearInterval(timer))

const state = computed<MatchState | null>(() => (doc.value ? deriveMatch(doc.value) : null))
const finished = computed(() => state.value?.status === 'completed' || state.value?.status === 'abandoned')
const name = (pid?: string | null) => data.short(pid ?? undefined)
const teamName = (s: 'A' | 'B') => doc.value?.teams[s].name ?? s

const mainInnings = computed(() => state.value?.innings ?? [])
const shownInn = computed(() => {
  const list = mainInnings.value
  if (!list.length) return null
  return list[innIdx.value ?? list.length - 1] ?? list[list.length - 1]
})
const cur = computed(() => (state.value?.status === 'live' ? state.value.current : null))

function teamLine(side: 'A' | 'B') {
  const inns = mainInnings.value.filter((i) => i.batting === side && !i.superOver)
  if (!inns.length) return null
  const i = inns[0]
  return { runs: i.runs, wickets: i.wickets, overs: oversText(i.legalBalls) }
}
const recentBalls = computed(() => (cur.value ? cur.value.balls.slice(-12) : []))
const chase = computed(() => {
  const i = cur.value
  if (!i || i.target === undefined) return null
  const need = Math.max(i.target - i.runs, 0)
  const left = Math.max(i.maxBalls - i.legalBalls, 0)
  return { need, left, rrr: left ? ((need / left) * 6).toFixed(2) : '–' }
})

const rows = computed(() =>
  doc.value && state.value ? playerMatchStats(doc.value, state.value, pointsFor(doc.value, data.settings.points)) : [],
)
const pom = computed(() => {
  if (!doc.value || state.value?.status !== 'completed') return null
  const pid = doc.value.awards?.pom
  return (pid ? rows.value.find((r) => r.pid === pid) : playerOfMatch(rows.value)) ?? null
})
const pomLines = computed(() =>
  pom.value && doc.value ? pointsBreakdown(pointsInputOf(pom.value), pointsFor(doc.value, data.settings.points)) : [],
)
const COLORS = ['#df5d57', '#007598']
const mains = computed(() => mainInnings.value.filter((i) => !i.superOver))
const manhattan = computed<ChartConfiguration>(() => {
  const overs = Math.max(doc.value?.rules.overs ?? 0, ...mains.value.map((i) => i.overRuns.length))
  return {
    type: 'bar',
    data: {
      labels: Array.from({ length: overs }, (_, i) => String(i + 1)),
      datasets: mains.value.map((i, k) => ({ label: teamName(i.batting), data: i.overRuns, backgroundColor: COLORS[k], borderRadius: 3 })),
    },
    options: { plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true }, x: { title: { display: true, text: 'Over' } } } },
  }
})
const worm = computed<ChartConfiguration>(() => {
  const overs = Math.max(doc.value?.rules.overs ?? 0, ...mains.value.map((i) => i.overRuns.length))
  return {
    type: 'line',
    data: {
      labels: Array.from({ length: overs + 1 }, (_, i) => String(i)),
      datasets: mains.value.map((i, k) => ({ label: teamName(i.batting), data: wormPoints(i), borderColor: COLORS[k], tension: 0.2, pointRadius: 2 })),
    },
    options: { plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true }, x: { title: { display: true, text: 'Over' } } } },
  }
})
const teamShots = (no: number) =>
  (mainInnings.value.find((i) => i.no === no)?.balls ?? [])
    .filter((b) => b.batRuns > 0 && b.angle !== undefined)
    .map((b) => ({ a: b.angle!, r: b.batRuns }))

const pointsTable = computed(() => [...rows.value].sort((a, b) => b.points - a.points))
const yetToBat = computed(() => {
  const i = shownInn.value
  if (!i || !state.value) return []
  const used = new Set(i.batters.map((b) => b.pid))
  return state.value.rosters[i.batting].filter((p) => !used.has(p))
})
</script>

<template>
  <div v-if="notFound" class="card p-8 text-center text-muted">Match not found.</div>
  <div v-else-if="!doc || !state" class="space-y-4" aria-busy="true">
    <div class="card overflow-hidden">
      <div class="space-y-3 bg-ink p-4">
        <div class="h-3 w-32 animate-pulse rounded bg-white/15" />
        <div class="flex justify-between"><div class="h-6 w-24 animate-pulse rounded bg-white/15" /><div class="h-7 w-20 animate-pulse rounded bg-white/15" /></div>
        <div class="flex justify-between"><div class="h-6 w-24 animate-pulse rounded bg-white/15" /><div class="h-7 w-20 animate-pulse rounded bg-white/15" /></div>
      </div>
      <div class="p-3"><div class="skel h-4 w-48" /></div>
    </div>
    <div class="skel h-10 w-full !rounded-full" />
    <SkelRows :count="5" :avatar="0" />
    <SkelBlock :height="140" />
  </div>
  <div v-else class="space-y-4">
    <!-- hero -->
    <section class="card overflow-hidden">
      <div class="bg-ink px-4 py-4 text-white">
        <div class="flex items-center gap-2 text-xs font-bold tracking-wider text-white/70">
          <span v-if="state.status === 'live'" class="rounded-full bg-red px-2 py-0.5 text-white">
            <span class="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-white align-middle" />LIVE
          </span>
          <span>{{ prettyDate(doc.date) }}<template v-if="doc.venue"> · {{ doc.venue }}</template></span>
        </div>
        <div v-if="doc.title" class="mt-1 font-bold">{{ doc.title }}</div>
        <div class="mt-3 space-y-1">
          <div v-for="side in ['A', 'B'] as const" :key="side" class="flex items-baseline justify-between">
            <span class="text-lg font-bold" :class="cur?.batting === side ? 'text-yellow' : ''">{{ teamName(side) }}</span>
            <span v-if="teamLine(side)" class="text-2xl font-black">
              {{ teamLine(side)!.runs }}/{{ teamLine(side)!.wickets }}
              <span class="text-sm font-semibold text-white/60">({{ teamLine(side)!.overs }})</span>
            </span>
            <span v-else class="text-sm text-white/60">yet to bat</span>
          </div>
        </div>
        <div v-for="so in mainInnings.filter((i) => i.superOver)" :key="so.no" class="mt-1 text-sm text-white/80">
          Super over: {{ teamName(so.batting) }} {{ so.runs }}/{{ so.wickets }}
        </div>
      </div>
      <div class="px-4 py-3 text-sm font-bold" :class="state.result ? 'text-teal' : 'text-muted'">
        <template v-if="state.result">{{ state.result.text }}</template>
        <template v-else-if="chase">{{ teamName(cur!.batting) }} need {{ chase.need }} off {{ chase.left }} balls · RRR {{ chase.rrr }}</template>
        <template v-else-if="state.status === 'break'">Innings break · target {{ state.next?.target }}</template>
        <template v-else-if="state.status === 'tied'">Scores level · super over coming</template>
        <template v-else-if="cur">CRR {{ cur.legalBalls ? ((cur.runs / cur.legalBalls) * 6).toFixed(2) : '0.00' }}</template>
      </div>
    </section>

    <button v-if="auth.isAdmin && finished" class="w-full text-sm font-bold text-red" @click="confirmDelete = true">Delete this match (admin)</button>
    <Sheet :open="confirmDelete" title="Delete this match?" @close="confirmDelete = false">
      <p class="text-muted">This removes the match and its stats for everyone. It can't be undone.</p>
      <button class="btn-primary mt-4 w-full" @click="deleteMatch">Delete permanently</button>
    </Sheet>
    <RouterLink v-if="auth.isScorer" :to="`/score/${doc.id}`" class="btn-primary w-full">
      {{ finished ? 'Open in scorer (awards, undo)' : 'Continue scoring' }}
    </RouterLink>

    <div v-if="mainInnings.length" class="grid grid-cols-2 gap-2">
      <button class="btn-ghost btn-sm" @click="sharing = 'result'">📤 Share result</button>
      <button class="btn-ghost btn-sm" @click="sharing = 'perf'">📤 Top performers</button>
    </div>
    <ShareSheet
      :open="!!sharing"
      :title="sharing === 'perf' ? 'Top performers' : 'Match card'"
      :filename="slug(`${doc.teams.A.name}-v-${doc.teams.B.name}-${doc.date}`)"
      @close="sharing = null"
    >
      <template #default="{ format }">
        <MatchResultCard v-if="sharing === 'result'" :doc="doc" :state="state" :pom="pom" :square="format === 'square'" />
        <PerformersCard v-else :doc="doc" :state="state" :square="format === 'square'" />
      </template>
    </ShareSheet>

    <!-- live -->
    <section v-if="cur" class="card p-4">
      <div v-for="pid in [cur.striker, cur.nonStriker]" :key="pid ?? 'x'" class="flex items-center gap-2 py-1">
        <span class="w-3 text-red">{{ pid === cur.striker ? '●' : '' }}</span>
        <span class="font-bold">{{ pid ? name(pid) : '—' }}</span>
        <span v-if="pid" class="ml-auto font-black">
          {{ cur.batters.find((b) => b.pid === pid)?.runs ?? 0 }}
          <span class="text-sm font-semibold text-muted">({{ cur.batters.find((b) => b.pid === pid)?.balls ?? 0 }})</span>
        </span>
      </div>
      <div v-if="cur.bowler" class="mt-1 flex items-center gap-2 border-t border-line pt-2 text-sm">
        <span class="w-3" /><span class="font-bold">{{ name(cur.bowler) }}</span>
        <span class="ml-auto font-semibold text-muted" v-for="b in cur.bowlers.filter((x) => x.pid === cur!.bowler)" :key="b.pid">
          {{ oversText(b.balls) }}-{{ b.maidens }}-{{ b.runs }}-{{ b.wickets }}
        </span>
      </div>
      <div class="mt-3 flex flex-wrap gap-1.5">
        <span class="mr-1 self-center text-xs font-bold uppercase tracking-wider text-muted">This over</span>
        <span
          v-for="(b, k) in currentOverBalls(cur)"
          :key="k"
          class="grid h-8 min-w-8 place-items-center rounded-full px-2 text-xs font-black"
          :class="b.wicket ? 'bg-red text-white' : b.batRuns >= 4 ? 'bg-yellow' : b.extra !== 'none' ? 'bg-teal text-white' : 'border border-line'"
          >{{ ballLabel(b) }}</span
        >
      </div>
      <div v-if="recentBalls.length > 6" class="mt-2 text-xs text-muted">
        Recent: {{ recentBalls.map(ballLabel).join(' · ') }}
      </div>
    </section>

    <!-- tabs -->
    <div class="grid grid-cols-3 gap-1 rounded-full border border-line bg-white p-1">
      <button
        v-for="t in [{ k: 'score', l: 'Scorecard' }, { k: 'charts', l: 'Charts' }, { k: 'awards', l: 'Awards' }] as const"
        :key="t.k"
        class="rounded-full py-2 text-sm font-bold"
        :class="tab === t.k ? 'bg-ink text-white' : 'text-muted'"
        @click="tab = t.k"
      >
        {{ t.l }}
      </button>
    </div>

    <!-- scorecard -->
    <template v-if="tab === 'score'">
      <div v-if="mainInnings.length > 1" class="flex gap-2 overflow-x-auto">
        <button
          v-for="(i, k) in mainInnings"
          :key="i.no"
          class="shrink-0 rounded-full border px-4 py-1.5 text-sm font-bold"
          :class="shownInn?.no === i.no ? 'border-red bg-red text-white' : 'border-line bg-white'"
          @click="innIdx = k"
        >
          {{ i.superOver ? 'Super over · ' : '' }}{{ teamName(i.batting) }}
        </button>
      </div>
      <p v-if="!shownInn" class="card p-6 text-center text-muted">The first ball hasn't been bowled yet.</p>
      <template v-if="shownInn">
        <section class="card overflow-hidden">
          <div class="flex items-baseline justify-between bg-beige/60 px-4 py-2.5">
            <h3 class="font-bold">{{ teamName(shownInn.batting) }} batting</h3>
            <span class="font-black">{{ shownInn.runs }}/{{ shownInn.wickets }} <span class="text-sm text-muted">({{ oversText(shownInn.legalBalls) }})</span></span>
          </div>
          <table class="w-full text-sm">
            <thead class="text-xs text-muted">
              <tr><th class="px-4 py-2 text-left font-semibold">Batter</th><th class="px-1 text-right">R</th><th class="px-1 text-right">B</th><th class="px-1 text-right">4s</th><th class="px-1 text-right">6s</th><th class="pr-4 pl-1 text-right">SR</th></tr>
            </thead>
            <tbody>
              <tr v-for="b in shownInn.batters" :key="b.pid" class="border-t border-line">
                <td class="px-4 py-2">
                  <RouterLink :to="`/players/${b.pid}`" class="font-bold">{{ name(b.pid) }}</RouterLink>
                  <div class="text-xs text-muted">{{ dismissalText(b, name, true) }}</div>
                </td>
                <td class="px-1 text-right font-black">{{ b.runs }}</td>
                <td class="px-1 text-right">{{ b.balls }}</td>
                <td class="px-1 text-right">{{ b.fours }}</td>
                <td class="px-1 text-right">{{ b.sixes }}</td>
                <td class="pr-4 pl-1 text-right">{{ fmt(strikeRate(b.runs, b.balls), 0) }}</td>
              </tr>
            </tbody>
          </table>
          <div class="border-t border-line px-4 py-2 text-sm">
            <b>Extras {{ shownInn.wides + shownInn.noballs }}</b>
            <span class="text-muted"> (wd {{ shownInn.wides }}, nb {{ shownInn.noballs }})</span>
          </div>
          <div v-if="yetToBat.length" class="border-t border-line px-4 py-2 text-sm text-muted">
            Yet to bat: {{ yetToBat.map((p) => name(p)).join(', ') }}
          </div>
          <div v-if="shownInn.fow.length" class="border-t border-line px-4 py-2 text-sm">
            <b>Fall of wickets</b>
            <div class="text-muted">
              {{ shownInn.fow.map((f) => `${f.runs}-${f.n} (${name(f.pid)}, ${oversText(f.legal)})`).join(', ') }}
            </div>
          </div>
        </section>

        <section class="card overflow-hidden">
          <div class="bg-beige/60 px-4 py-2.5"><h3 class="font-bold">{{ teamName(shownInn.bowling) }} bowling</h3></div>
          <table class="w-full text-sm">
            <thead class="text-xs text-muted">
              <tr><th class="px-4 py-2 text-left font-semibold">Bowler</th><th class="px-1 text-right">O</th><th class="px-1 text-right">M</th><th class="px-1 text-right">R</th><th class="px-1 text-right">W</th><th class="pr-4 pl-1 text-right">Econ</th></tr>
            </thead>
            <tbody>
              <tr v-for="b in shownInn.bowlers" :key="b.pid" class="border-t border-line">
                <td class="px-4 py-2">
                  <RouterLink :to="`/players/${b.pid}`" class="font-bold">{{ name(b.pid) }}</RouterLink>
                  <div v-if="b.wides || b.noballs" class="text-xs text-muted">{{ b.wides }} wd, {{ b.noballs }} nb</div>
                </td>
                <td class="px-1 text-right">{{ oversText(b.balls) }}</td>
                <td class="px-1 text-right">{{ b.maidens }}</td>
                <td class="px-1 text-right">{{ b.runs }}</td>
                <td class="px-1 text-right font-black">{{ b.wickets }}</td>
                <td class="pr-4 pl-1 text-right">{{ fmt(economy(b.runs, b.balls), 1) }}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section v-if="shownInn.partnerships.length" class="card p-4">
          <h3 class="mb-2 font-bold">Partnerships</h3>
          <div v-for="(p, k) in shownInn.partnerships" :key="k" class="flex justify-between py-1 text-sm">
            <span>{{ name(p.a) }} & {{ name(p.b) }}</span>
            <span class="font-bold">{{ p.runs }} <span class="font-normal text-muted">({{ p.balls }})</span></span>
          </div>
        </section>
      </template>
    </template>

    <!-- charts -->
    <template v-if="tab === 'charts'">
      <p v-if="!mains.length" class="card p-6 text-center text-muted">Charts appear once the first over is bowled.</p>
      <template v-else>
        <section class="card p-4">
          <h3 class="mb-2 font-bold">Runs per over</h3>
          <ChartBox :config="manhattan" />
        </section>
        <section class="card p-4">
          <h3 class="mb-2 font-bold">Worm</h3>
          <ChartBox :config="worm" />
        </section>
        <section class="grid grid-cols-2 gap-3">
          <div v-for="i in mains" :key="i.no" class="card p-3 text-center">
            <h3 class="mb-2 text-sm font-bold">{{ teamName(i.batting) }}</h3>
            <WagonWheel :shots="teamShots(i.no)" :size="150" />
          </div>
        </section>
      </template>
    </template>

    <!-- awards -->
    <template v-if="tab === 'awards'">
      <section v-if="pom" class="card p-4">
        <div class="text-xs font-bold uppercase tracking-[0.18em] text-teal">Player of the Match</div>
        <div class="mt-2 flex items-center gap-3">
          <Avatar :pid="pom.pid" :size="52" />
          <div>
            <div class="text-lg font-black">{{ data.name(pom.pid) }}</div>
            <div class="text-sm text-muted">{{ pom.points }} points</div>
          </div>
        </div>
        <div class="mt-2 flex flex-wrap gap-1.5">
          <span v-for="l in pomLines" :key="l.label" class="rounded-full bg-beige px-2.5 py-0.5 text-xs font-semibold">
            {{ l.label }}: {{ l.points > 0 ? '+' : '' }}{{ l.points }}
          </span>
        </div>
      </section>
      <section v-if="doc.fav" class="card flex items-center gap-3 p-4">
        <Avatar :pid="doc.fav" :size="44" />
        <div>
          <div class="text-xs font-bold uppercase tracking-[0.18em] text-red">Favourite Player</div>
          <div class="text-lg font-black">{{ data.name(doc.fav) }}</div>
        </div>
      </section>
      <p v-if="!pom && !doc.fav" class="card p-4 text-sm text-muted">Awards appear when the match ends.</p>
      <section class="card overflow-hidden">
        <div class="bg-beige/60 px-4 py-2.5"><h3 class="font-bold">Match points</h3></div>
        <div v-for="r in pointsTable" :key="r.pid" class="flex items-center gap-2 border-t border-line px-4 py-2 text-sm">
          <Avatar :pid="r.pid" :size="28" />
          <span class="font-bold">{{ name(r.pid) }}</span>
          <span class="text-xs text-muted">{{ teamName(r.side) }}</span>
          <span class="ml-auto font-black">{{ r.points }}</span>
        </div>
      </section>
    </template>
  </div>
</template>
