<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import type { ChartConfiguration } from 'chart.js'
import Avatar from '@/components/Avatar.vue'
import SkelBlock from '@/components/skeleton/SkelBlock.vue'
import ChartBox from '@/components/ChartBox.vue'
import WagonWheel from '@/components/WagonWheel.vue'
import PlayerForm from '@/components/PlayerForm.vue'
import ShareSheet from '@/components/ShareSheet.vue'
import PlayerCard from '@/components/cards/PlayerCard.vue'
import { slug } from '@/lib/share'
import { cachedApi } from '@/lib/api'
import { fmt, prettyDate } from '@/lib/util'
import { ROLES, type Player } from '@/lib/types'
import { WICKET_LABEL, oversText, type PlayerMatchStats, type WicketType } from '@/engine'
import { useAuth } from '@/stores/auth'
import { useData } from '@/stores/data'

interface LogRow {
  matchId: string
  date: string
  title?: string
  result?: string
  side: 'A' | 'B'
  teamName?: string
  outcome: string
  teammates: string[]
  opponents: string[]
  isPom: boolean
  isFav: boolean
  stats: PlayerMatchStats
}
interface Profile {
  player: Player
  career: any
  log: LogRow[]
  inLiveMatch: boolean
}

const route = useRoute()
const auth = useAuth()
const data = useData()
const id = computed(() => route.params.id as string)
const season = ref<'all' | 'current'>('all')
const prof = ref<Profile | null>(null)
const offline = ref(false)
const editing = ref(false)
const shotFilter = ref<'all' | '4' | '6'>('all')
const openLineup = ref<string | null>(null)
const sharing = ref(false)

async function load() {
  try {
    await cachedApi<Profile>(`/players/${id.value}/profile?season=${season.value}`, (d) => (prof.value = d))
    offline.value = false
  } catch {
    offline.value = true
  }
}
onMounted(load)
watch([season, id], load)

const player = computed(() => prof.value?.player ?? data.byId.get(id.value) ?? null)
const c = computed(() => prof.value?.career)
const chrono = computed(() => [...(prof.value?.log ?? [])].reverse())
const labels = computed(() => chrono.value.map((r) => r.date.slice(5).replace('-', '/')))

const RED = '#df5d57'
const TEAL = '#007598'
const BLUE = '#342d6f'
const YELLOW = '#fdc24b'

function rolling(values: number[], n = 3) {
  return values.map((_, i) => {
    const s = values.slice(Math.max(0, i - n + 1), i + 1)
    return Math.round((s.reduce((a, b) => a + b, 0) / s.length) * 10) / 10
  })
}

const runsChart = computed<ChartConfiguration>(() => {
  const runs = chrono.value.map((r) => r.stats.runs)
  return {
    type: 'bar',
    data: {
      labels: labels.value,
      datasets: [
        { type: 'bar', label: 'Runs', data: runs, backgroundColor: RED, borderRadius: 4 },
        { type: 'line', label: '3-match average', data: rolling(runs), borderColor: BLUE, pointRadius: 0, tension: 0.3 },
      ],
    },
    options: { plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true } } },
  } as ChartConfiguration
})
const srChart = computed<ChartConfiguration>(() => ({
  type: 'line',
  data: {
    labels: labels.value,
    datasets: [
      {
        label: 'Strike rate',
        data: chrono.value.map((r) => (r.stats.balls ? Math.round((r.stats.runs / r.stats.balls) * 100) : null)),
        borderColor: TEAL,
        backgroundColor: 'rgba(0,117,152,0.12)',
        fill: true,
        tension: 0.3,
        spanGaps: true,
      },
    ],
  },
  options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } },
}))
const bowlChart = computed<ChartConfiguration>(() => ({
  type: 'bar',
  data: {
    labels: labels.value,
    datasets: [
      { type: 'bar', label: 'Wickets', data: chrono.value.map((r) => r.stats.wickets), backgroundColor: '#7b3fb5', borderRadius: 4, yAxisID: 'y' },
      {
        type: 'line',
        label: 'Economy',
        data: chrono.value.map((r) => (r.stats.bowlBalls ? Math.round((r.stats.bowlRuns / r.stats.bowlBalls) * 60) / 10 : null)),
        borderColor: YELLOW,
        spanGaps: true,
        tension: 0.3,
        yAxisID: 'y1',
      },
    ],
  },
  options: {
    plugins: { legend: { position: 'bottom' } },
    scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } }, y1: { beginAtZero: true, position: 'right', grid: { display: false } } },
  },
} as ChartConfiguration))
const overChart = computed<ChartConfiguration>(() => {
  const sums: number[] = []
  const counts: number[] = []
  for (const r of chrono.value)
    (r.stats.overs ?? []).forEach((v, i) => {
      if (v === null || v === undefined) return
      sums[i] = (sums[i] ?? 0) + v
      counts[i] = (counts[i] ?? 0) + 1
    })
  return {
    type: 'bar',
    data: {
      labels: sums.map((_, i) => `Over ${i + 1}`),
      datasets: [{ label: 'Avg runs conceded', data: sums.map((s, i) => Math.round((s / counts[i]) * 10) / 10), backgroundColor: TEAL, borderRadius: 4 }],
    },
    options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } },
  }
})
const dismissChart = computed<ChartConfiguration | null>(() => {
  const d = c.value?.dismissals ?? {}
  const keys = Object.keys(d)
  if (!keys.length) return null
  return {
    type: 'doughnut',
    data: {
      labels: keys.map((k) => WICKET_LABEL[k as WicketType] ?? k),
      datasets: [{ data: keys.map((k) => d[k]), backgroundColor: [RED, TEAL, YELLOW, BLUE, '#1f8a5b', '#7b3fb5', '#e9a21b', '#999'] }],
    },
    options: { plugins: { legend: { position: 'right' } } },
  }
})
const split = computed(() => {
  const p = data.settings.points
  let bat = 0
  let bowl = 0
  let field = 0
  for (const r of chrono.value) {
    const s = r.stats
    bat += s.runs * p.run + s.fours * p.four + s.sixes * p.six + (s.runs >= 50 ? p.milestone50 : s.runs >= 25 ? p.milestone25 : 0)
    bowl += s.wickets * p.wicket + (s.bowlDots ?? 0) * p.dot + s.maidens * p.maiden
    field += s.catches * p.catch + s.runOuts * p.runOut + s.stumpings * p.stumping
  }
  const total = Math.max(bat + bowl + field, 1)
  return [
    { label: 'Batting', v: bat, pct: Math.round((bat / total) * 100), color: RED },
    { label: 'Bowling', v: bowl, pct: Math.round((bowl / total) * 100), color: '#7b3fb5' },
    { label: 'Fielding', v: field, pct: Math.round((field / total) * 100), color: TEAL },
  ]
})
const shots = computed(() => {
  const all = chrono.value.flatMap((r) => r.stats.shots ?? [])
  if (shotFilter.value === '4') return all.filter((s) => s.r === 4)
  if (shotFilter.value === '6') return all.filter((s) => s.r >= 6)
  return all
})
function form(n: number) {
  const rows = (prof.value?.log ?? []).slice(0, n)
  const runs = rows.reduce((s, r) => s + r.stats.runs, 0)
  const outs = rows.filter((r) => r.stats.out).length
  return {
    n: rows.length,
    runs,
    avg: outs ? runs / outs : null,
    wkts: rows.reduce((s, r) => s + r.stats.wickets, 0),
    wins: rows.filter((r) => r.outcome === 'W').length,
    scores: rows.map((r) => `${r.stats.runs}${r.stats.batted && !r.stats.out ? '*' : ''}`).join(', '),
  }
}
const badges = computed(() => {
  const k = c.value
  if (!k) return []
  const b: string[] = []
  if (k.pom) b.push(`🏅 ${k.pom}× Player of the Match`)
  if (k.fav) b.push(`❤️ ${k.fav}× Favourite`)
  if (k.fifties) b.push(`⭐ ${k.fifties}× 50+`)
  if (k.hauls3 + k.hauls5) b.push(`🔥 ${k.hauls3 + k.hauls5}× 3+ wickets`)
  if (k.sixes >= 10) b.push(`💥 ${k.sixes} sixes`)
  return b
})
</script>

<template>
  <div v-if="!player && offline" class="card p-8 text-center text-muted">You're offline.</div>
  <div v-else-if="!player" class="space-y-4" aria-busy="true">
    <div class="card overflow-hidden">
      <div class="flex items-center gap-4 bg-ink p-4">
        <div class="h-[76px] w-[76px] shrink-0 animate-pulse rounded-full bg-white/15" />
        <div class="flex-1 space-y-2"><div class="h-6 w-2/3 animate-pulse rounded bg-white/15" /><div class="h-4 w-1/2 animate-pulse rounded bg-white/10" /></div>
      </div>
      <div class="grid grid-cols-4 gap-3 p-3"><div v-for="i in 4" :key="i" class="skel h-10" /></div>
    </div>
    <SkelBlock :height="120" />
    <SkelBlock :height="200" />
  </div>
  <div v-else class="space-y-4">
    <!-- header -->
    <section class="card overflow-hidden">
      <div class="flex items-center gap-4 bg-ink p-4 text-white">
        <Avatar :pid="player.id" :size="76" zoomable />
        <div class="min-w-0">
          <h1 class="truncate text-2xl !text-white">{{ player.name }}</h1>
          <div class="text-sm text-white/70">
            <template v-if="player.nickname">"{{ player.nickname }}" · </template>{{ ROLES[player.role] ?? player.role }}
          </div>
          <div class="text-sm text-white/70">{{ player.batHand === 'L' ? 'Left' : 'Right' }}-hand bat · {{ player.bowlStyle }}</div>
        </div>
      </div>
      <div v-if="!prof && !offline" class="grid grid-cols-4 gap-3 p-3"><div v-for="i in 4" :key="i" class="skel h-10" /></div>
      <div v-else class="grid grid-cols-4 divide-x divide-line text-center">
        <div class="py-3"><div class="text-xl font-black">{{ c?.matches ?? 0 }}</div><div class="text-xs text-muted">Matches</div></div>
        <div class="py-3"><div class="text-xl font-black">{{ c?.runs ?? 0 }}</div><div class="text-xs text-muted">Runs</div></div>
        <div class="py-3"><div class="text-xl font-black">{{ c?.wickets ?? 0 }}</div><div class="text-xs text-muted">Wickets</div></div>
        <div class="py-3"><div class="text-xl font-black">{{ c?.winPct ?? 0 }}%</div><div class="text-xs text-muted">Won</div></div>
      </div>
    </section>

    <div v-if="badges.length" class="flex flex-wrap gap-2">
      <span v-for="b in badges" :key="b" class="rounded-full bg-beige px-3 py-1 text-xs font-bold">{{ b }}</span>
    </div>

    <div class="flex items-center gap-2">
      <div class="grid flex-1 grid-cols-2 gap-1 rounded-full border border-line bg-white p-1">
        <button v-for="s in ['all', 'current'] as const" :key="s" class="rounded-full py-1.5 text-sm font-bold" :class="season === s ? 'bg-ink text-white' : 'text-muted'" @click="season = s">
          {{ s === 'all' ? 'Career' : 'This season' }}
        </button>
      </div>
      <button class="btn-ghost btn-sm" @click="sharing = true">📤 Card</button>
      <button v-if="auth.isScorer" class="btn-ghost btn-sm" @click="editing = true">Edit</button>
    </div>

    <div v-if="!prof && !offline" class="space-y-4">
      <SkelBlock :height="120" />
      <SkelBlock :height="120" />
      <SkelBlock :height="200" />
    </div>
    <p v-if="offline" class="text-sm text-muted">Offline: stats need a connection.</p>
    <p v-else-if="c && !c.matches" class="card p-6 text-center text-muted">No completed matches yet.</p>

    <template v-if="c && c.matches">
      <!-- batting / bowling numbers -->
      <section class="card p-4">
        <h2 class="mb-2 text-base">Batting</h2>
        <div class="grid grid-cols-4 gap-y-3 text-center">
          <div v-for="s in [
            ['Inns', c.innings], ['Runs', c.runs], ['Avg', fmt(c.average, 1)], ['SR', fmt(c.strikeRate, 0)],
            ['High', `${c.highest}${c.highestNotOut ? '*' : ''}`], ['30s/50s', `${c.thirties}/${c.fifties}`], ['4s/6s', `${c.fours}/${c.sixes}`], ['Ducks', c.ducks],
            ['Not out', c.notOuts], ['Dot %', c.balls ? Math.round((c.dotsFaced / c.balls) * 100) + '%' : '–'], ['Bound. %', c.runs ? Math.round(((c.fours * 4 + c.sixes * 6) / c.runs) * 100) + '%' : '–'], ['Balls', c.balls],
          ]" :key="s[0]">
            <div class="font-black">{{ s[1] }}</div><div class="text-[11px] text-muted">{{ s[0] }}</div>
          </div>
        </div>
      </section>
      <section class="card p-4">
        <h2 class="mb-2 text-base">Bowling & fielding</h2>
        <div class="grid grid-cols-4 gap-y-3 text-center">
          <div v-for="s in [
            ['Overs', oversText(c.bowlBalls)], ['Wkts', c.wickets], ['Econ', fmt(c.economy, 2)], ['Best', c.bestW ? `${c.bestW}/${c.bestR}` : '–'],
            ['Avg', fmt(c.bowlAverage, 1)], ['SR', fmt(c.bowlStrikeRate, 1)], ['Maidens', c.maidens], ['Wd/Nb', `${c.wides}/${c.noballs}`],
            ['Catches', c.catches], ['Run-outs', c.runOuts], ['Stumpings', c.stumpings], ['Points', c.points],
          ]" :key="s[0]">
            <div class="font-black">{{ s[1] }}</div><div class="text-[11px] text-muted">{{ s[0] }}</div>
          </div>
        </div>
      </section>

      <!-- form -->
      <section class="grid grid-cols-2 gap-3">
        <div v-for="n in (prof!.log.length > 5 ? [5, 10] : [5])" :key="n" class="card p-3" :class="{ 'col-span-2': prof!.log.length <= 5 }">
          <div class="text-xs font-bold uppercase tracking-wider text-teal">Last {{ form(n).n }}</div>
          <div class="mt-1 text-lg font-black">{{ form(n).runs }} runs · {{ form(n).wkts }} wkts</div>
          <div class="text-xs text-muted">Avg {{ fmt(form(n).avg, 1) }} · {{ form(n).wins }} wins</div>
          <div class="mt-1 truncate text-xs text-muted">{{ form(n).scores }}</div>
        </div>
      </section>

      <!-- graphs -->
      <section class="card p-4">
        <h2 class="mb-2 text-base">Runs per match</h2>
        <ChartBox :config="runsChart" />
      </section>
      <section class="card p-4">
        <h2 class="mb-2 text-base">Strike rate</h2>
        <ChartBox :config="srChart" :height="170" />
      </section>
      <section v-if="c.bowlBalls" class="card p-4">
        <h2 class="mb-2 text-base">Wickets & economy</h2>
        <ChartBox :config="bowlChart" />
      </section>
      <section class="card p-4">
        <div class="mb-2 flex items-center justify-between">
          <h2 class="text-base">Wagon wheel</h2>
          <div class="flex gap-1">
            <button v-for="f in [{ k: 'all', l: 'All' }, { k: '4', l: '4s' }, { k: '6', l: '6s' }] as const" :key="f.k" class="rounded-full px-3 py-1 text-xs font-bold" :class="shotFilter === f.k ? 'bg-ink text-white' : 'bg-beige'" @click="shotFilter = f.k">
              {{ f.l }}
            </button>
          </div>
        </div>
        <WagonWheel :shots="shots" :hand="player.batHand" />
        <p class="mt-1 text-center text-xs text-muted">{{ shots.length }} shots recorded</p>
      </section>
      <section v-if="dismissChart" class="card p-4">
        <h2 class="mb-2 text-base">How they get out</h2>
        <ChartBox :config="dismissChart" :height="170" />
      </section>
      <section class="card p-4">
        <h2 class="mb-3 text-base">Contribution (points)</h2>
        <div class="flex h-5 overflow-hidden rounded-full bg-line">
          <div v-for="s in split" :key="s.label" :style="{ width: `${s.pct}%`, background: s.color }" />
        </div>
        <div class="mt-2 flex justify-between text-xs font-bold">
          <span v-for="s in split" :key="s.label" :style="{ color: s.color }">{{ s.label }} {{ s.pct }}%</span>
        </div>
      </section>
      <section v-if="c.bowlBalls" class="card p-4">
        <h2 class="mb-2 text-base">Runs conceded by over</h2>
        <ChartBox :config="overChart" :height="170" />
      </section>

      <!-- match log & lineups -->
      <section class="card overflow-hidden">
        <h2 class="px-4 py-3 text-base">Match log</h2>
        <div v-for="r in prof!.log" :key="r.matchId" class="border-t border-line">
          <button class="flex w-full items-center gap-3 px-4 py-2.5 text-left" @click="openLineup = openLineup === r.matchId ? null : r.matchId">
            <span
              class="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-black"
              :class="r.outcome === 'W' ? 'bg-green text-white' : r.outcome === 'L' ? 'bg-red text-white' : 'bg-line'"
              >{{ r.outcome || '–' }}</span
            >
            <div class="min-w-0 text-sm">
              <div class="font-bold">
                {{ r.stats.batted ? `${r.stats.runs}${r.stats.out ? '' : '*'} (${r.stats.balls})` : 'DNB' }}
                <template v-if="r.stats.bowlBalls"> · {{ r.stats.wickets }}/{{ r.stats.bowlRuns }} ({{ oversText(r.stats.bowlBalls) }})</template>
                <span v-if="r.isPom"> 🏅</span><span v-if="r.isFav"> ❤️</span>
              </div>
              <div class="truncate text-xs text-muted">{{ prettyDate(r.date) }} · {{ r.teamName }} · {{ r.result }}</div>
            </div>
            <span class="ml-auto text-sm font-black">{{ r.stats.points }}<span class="text-xs font-semibold text-muted"> pts</span></span>
          </button>
          <div v-if="openLineup === r.matchId" class="bg-beige/50 px-4 py-3 text-sm">
            <div><b>With:</b> {{ r.teammates.join(', ') || '—' }}</div>
            <div class="mt-1"><b>Against:</b> {{ r.opponents.join(', ') }}</div>
            <RouterLink :to="`/m/${r.matchId}`" class="mt-2 inline-block font-bold text-teal">Scorecard ›</RouterLink>
          </div>
        </div>
      </section>
    </template>

    <ShareSheet :open="sharing" title="Player card" :filename="slug(player.name)" @close="sharing = false">
      <template #default="{ format }">
        <PlayerCard :player="player" :career="c" :recent-runs="chrono.slice(-10).map((r) => r.stats.runs)" :square="format === 'square'" />
      </template>
    </ShareSheet>
    <PlayerForm :open="editing" :player="player" :locked-style="prof?.inLiveMatch" @close="editing = false" @saved="load" />
  </div>
</template>
