<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Avatar from '@/components/Avatar.vue'
import PlayerForm from '@/components/PlayerForm.vue'
import OpenersPicker from '@/components/OpenersPicker.vue'
import CoinToss from '@/components/CoinToss.vue'
import { useData } from '@/stores/data'
import { useSync } from '@/stores/sync'
import { deriveMatch, other, type MatchDoc, type Side } from '@/engine'
import { latestMatch, loadMatch } from '@/lib/matches'
import { nowTimeIST, prettyDate, shuffled, todayIST, uid } from '@/lib/util'

const route = useRoute()
const router = useRouter()
const data = useData()
const sync = useSync()

type Step = 'details' | 'players' | 'teams' | 'toss' | 'openers'
const steps: Step[] = ['details', 'players', 'teams', 'toss', 'openers']
const stepTitles: Record<Step, string> = {
  details: 'Match details',
  players: "Who's playing?",
  teams: 'Divide teams',
  toss: 'Toss',
  openers: 'Openers',
}
const step = ref<Step>('details')
const stepNo = computed(() => steps.indexOf(step.value) + 1)

// details
const date = ref(todayIST())
const startTime = ref(nowTimeIST())
const overs = ref(data.settings.rules.overs || 6)
const title = ref('')
const venue = ref('')
const freeHit = ref(data.settings.rules.freeHit)
const blockConsecutive = ref(data.settings.rules.blockConsecutiveOvers)
const showRules = ref(false)

// previous match
const prev = ref<MatchDoc | null>(null)
const prevRosters = ref<Record<Side, string[]> | null>(null)
const usePrev = ref<boolean | null>(null)
const prevIsToday = computed(() => prev.value?.date === todayIST())

// players and teams
const present = ref<string[]>([])
const search = ref('')
const teamA = ref<string[]>([])
const teamB = ref<string[]>([])
const nameA = ref('Team A')
const nameB = ref('Team B')
const captainA = ref<string>('')
const captainB = ref<string>('')
const showAdd = ref(false)

// toss
const tossWinner = ref<Side | null>(null)
const decision = ref<'bat' | 'bowl' | null>(null)

// edit mode: change teams of a match before the first ball
const editing = ref<MatchDoc | null>(null)
const error = ref('')

onMounted(async () => {
  if (!data.loaded) await data.load()
  const editId = route.query.edit as string | undefined
  if (editId) {
    const m = await loadMatch(editId)
    if (!m) return
    if (m.doc.events.some((e) => e.t === 'ball')) {
      error.value = 'Teams can only be changed before the first ball.'
      return
    }
    editing.value = m.doc
    const d = m.doc
    date.value = d.date
    startTime.value = d.startTime ?? ''
    overs.value = d.rules.overs
    title.value = d.title ?? ''
    venue.value = d.venue ?? ''
    freeHit.value = d.rules.freeHit
    blockConsecutive.value = d.rules.blockConsecutiveOvers
    applyTeams(deriveMatch(d).rosters, d, false)
    if (d.toss) {
      tossWinner.value = d.toss.winner
      decision.value = d.toss.decision
    }
    return
  }
  const from = route.query.from as string | undefined
  const mode = route.query.mode as 'same' | 'swap' | 'shuffle' | undefined
  prev.value = from ? ((await loadMatch(from))?.doc ?? null) : await latestMatch()
  if (prev.value) {
    prevRosters.value = deriveMatch(prev.value).rosters
    overs.value = prev.value.rules.overs
    if (mode) {
      continueWith(mode)
    }
  }
})

function applyTeams(r: Record<Side, string[]>, d: MatchDoc, swap: boolean) {
  const [a, b] = swap ? [r.B, r.A] : [r.A, r.B]
  teamA.value = [...a]
  teamB.value = [...b]
  nameA.value = swap ? d.teams.B.name : d.teams.A.name
  nameB.value = swap ? d.teams.A.name : d.teams.B.name
  captainA.value = (swap ? d.teams.B.captain : d.teams.A.captain) ?? ''
  captainB.value = (swap ? d.teams.A.captain : d.teams.B.captain) ?? ''
  present.value = [...a, ...b]
}

function continueWith(mode: 'same' | 'swap' | 'shuffle') {
  if (!prev.value || !prevRosters.value) return
  usePrev.value = true
  applyTeams(prevRosters.value, prev.value, mode === 'swap')
  if (mode === 'shuffle') {
    nameA.value = 'Team A'
    nameB.value = 'Team B'
    captainA.value = captainB.value = ''
    shuffleTeams()
  }
}

function startFresh() {
  usePrev.value = false
  present.value = []
  teamA.value = []
  teamB.value = []
  nameA.value = 'Team A'
  nameB.value = 'Team B'
  captainA.value = captainB.value = ''
}

// ----- players step -----
const filtered = computed(() => {
  const t = search.value.trim().toLowerCase()
  return data.activePlayers.filter(
    (p) => !t || p.name.toLowerCase().includes(t) || (p.nickname ?? '').toLowerCase().includes(t),
  )
})
function togglePresent(pid: string) {
  const i = present.value.indexOf(pid)
  if (i >= 0) present.value.splice(i, 1)
  else present.value.push(pid)
}
function onAdded(p: { id: string }) {
  if (!present.value.includes(p.id)) present.value.push(p.id)
  search.value = ''
}

// ----- teams step -----
function syncTeamsWithPresent() {
  // drop people no longer present, put newcomers in the smaller team
  teamA.value = teamA.value.filter((p) => present.value.includes(p))
  teamB.value = teamB.value.filter((p) => present.value.includes(p))
  const placed = new Set([...teamA.value, ...teamB.value])
  const fresh = present.value.filter((p) => !placed.has(p))
  if (!teamA.value.length && !teamB.value.length) {
    shuffleTeams()
    return
  }
  for (const p of fresh) (teamA.value.length <= teamB.value.length ? teamA : teamB).value.push(p)
}
function shuffleTeams() {
  const all = shuffled(present.value)
  const half = Math.ceil(all.length / 2)
  teamA.value = all.slice(0, half)
  teamB.value = all.slice(half)
  captainA.value = captainB.value = ''
}
function swapSides() {
  ;[teamA.value, teamB.value] = [teamB.value, teamA.value]
  ;[nameA.value, nameB.value] = [nameB.value, nameA.value]
  ;[captainA.value, captainB.value] = [captainB.value, captainA.value]
}
function move(pid: string) {
  if (teamA.value.includes(pid)) {
    teamA.value = teamA.value.filter((p) => p !== pid)
    teamB.value.push(pid)
    if (captainA.value === pid) captainA.value = ''
  } else {
    teamB.value = teamB.value.filter((p) => p !== pid)
    teamA.value.push(pid)
    if (captainB.value === pid) captainB.value = ''
  }
}

// ----- navigation -----
const canNext = computed(() => {
  switch (step.value) {
    case 'details':
      return overs.value >= 1 && !!date.value
    case 'players':
      return present.value.length >= 4
    case 'teams':
      return teamA.value.length >= 2 && teamB.value.length >= 2
    case 'toss':
      return !!tossWinner.value && !!decision.value
    default:
      return false
  }
})
const nextHint = computed(() => {
  if (step.value === 'players' && present.value.length < 4) return 'Pick at least 4 players'
  if (step.value === 'teams' && !canNext.value) return 'Each team needs at least 2 players'
  return ''
})

function next() {
  if (step.value === 'players') syncTeamsWithPresent()
  const i = steps.indexOf(step.value)
  step.value = steps[i + 1]
}
function back() {
  const i = steps.indexOf(step.value)
  if (i === 0) router.back()
  else step.value = steps[i - 1]
}

const battingSide = computed<Side>(() =>
  decision.value === 'bat' ? tossWinner.value! : other(tossWinner.value ?? 'A'),
)
const sideList = (s: Side) => (s === 'A' ? teamA.value : teamB.value)
const sideName = (s: Side) => (s === 'A' ? nameA.value : nameB.value) || `Team ${s}`

async function finish(o: { striker: string; nonStriker: string; bowler: string }) {
  const now = Date.now()
  const base: MatchDoc = editing.value ?? {
    id: uid(),
    rev: 0,
    date: date.value,
    rules: { ...data.settings.rules },
    teams: { A: { name: '' }, B: { name: '' } },
    lineup: { A: [], B: [] },
    events: [],
    prevMatchId: prev.value?.id,
    createdAt: now,
    updatedAt: now,
  }
  const doc: MatchDoc = {
    ...base,
    date: date.value,
    startTime: startTime.value || undefined,
    title: title.value.trim() || undefined,
    venue: venue.value.trim() || undefined,
    rules: { ...base.rules, ballsPerOver: 6, overs: overs.value, freeHit: freeHit.value, blockConsecutiveOvers: blockConsecutive.value },
    teams: {
      A: { name: sideName('A'), captain: captainA.value || undefined },
      B: { name: sideName('B'), captain: captainB.value || undefined },
    },
    lineup: { A: [...teamA.value], B: [...teamB.value] },
    toss: { winner: tossWinner.value!, decision: decision.value! },
    events: [{ id: uid(), at: now, t: 'start', inn: 1, ...o }],
  }
  await sync.saveMatch(doc)
  router.replace(`/score/${doc.id}`)
}
</script>

<template>
  <div>
    <div class="mb-4 flex items-center gap-3">
      <button class="btn-ghost btn-sm" @click="back">‹ Back</button>
      <div>
        <div class="text-xs font-bold uppercase tracking-[0.18em] text-teal">
          {{ editing ? 'Edit match' : 'New match' }} · step {{ stepNo }} of 5
        </div>
        <h1 class="text-xl">{{ stepTitles[step] }}</h1>
      </div>
    </div>
    <p v-if="error" class="card p-4 font-semibold text-red">{{ error }}</p>

    <!-- 1. details -->
    <section v-if="step === 'details' && !error" class="space-y-4">
      <div v-if="prev && !editing" class="card space-y-3 p-4" :class="prevIsToday ? 'border-red' : ''">
        <div class="text-sm text-muted">
          Last match · {{ prettyDate(prev.date) }}: <b class="text-blue">{{ prev.teams.A.name }}</b> vs
          <b class="text-blue">{{ prev.teams.B.name }}</b>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <button
            class="btn btn-sm border"
            :class="usePrev === true ? 'border-red bg-red text-white' : 'border-line bg-white'"
            @click="continueWith('same')"
          >
            Continue with previous teams
          </button>
          <button
            class="btn btn-sm border"
            :class="usePrev === false ? 'border-red bg-red text-white' : 'border-line bg-white'"
            @click="startFresh"
          >
            Start fresh
          </button>
        </div>
      </div>

      <div class="card space-y-4 p-4">
        <div>
          <label class="label">Overs per innings</label>
          <div class="flex items-center gap-3">
            <button class="btn-ghost h-12 w-12 !p-0 text-2xl" @click="overs = Math.max(1, overs - 1)">−</button>
            <div class="w-16 text-center text-3xl font-black">{{ overs }}</div>
            <button class="btn-ghost h-12 w-12 !p-0 text-2xl" @click="overs = Math.min(50, overs + 1)">+</button>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="label">Date</label>
            <input v-model="date" type="date" class="input" />
          </div>
          <div>
            <label class="label">Start time</label>
            <input v-model="startTime" type="time" class="input" />
          </div>
        </div>
        <div>
          <label class="label">Title (optional)</label>
          <input v-model="title" class="input" placeholder="e.g. Saturday decider" />
        </div>
        <div>
          <label class="label">Venue (optional)</label>
          <input v-model="venue" class="input" placeholder="Turf name" />
        </div>
        <button class="text-sm font-bold text-teal" @click="showRules = !showRules">
          {{ showRules ? 'Hide' : 'Show' }} match rules
        </button>
        <div v-if="showRules" class="space-y-3 rounded-xl bg-beige/60 p-3 text-sm">
          <label class="flex items-center justify-between gap-3 font-semibold">
            Free hit after a no-ball
            <input v-model="freeHit" type="checkbox" class="h-5 w-5 accent-teal" />
          </label>
          <label class="flex items-center justify-between gap-3 font-semibold">
            Block a bowler from bowling two overs in a row (otherwise just a warning)
            <input v-model="blockConsecutive" type="checkbox" class="h-5 w-5 accent-teal" />
          </label>
          <p class="text-muted">6 balls an over. Wide and no-ball are 1 run each. No byes or leg-byes.</p>
        </div>
      </div>
    </section>

    <!-- 2. players -->
    <section v-if="step === 'players'" class="space-y-3">
      <div class="flex gap-2">
        <input v-model="search" class="input" placeholder="Search or type a new name" />
        <button class="btn-teal btn-sm shrink-0" @click="showAdd = true">+ New</button>
      </div>
      <div class="text-sm font-semibold text-muted">{{ present.length }} selected</div>
      <div class="grid grid-cols-2 gap-2">
        <button
          v-for="p in filtered"
          :key="p.id"
          class="flex min-h-14 items-center gap-2 rounded-xl border px-3 py-2 text-left"
          :class="present.includes(p.id) ? 'border-red bg-red/10 ring-2 ring-red/30' : 'border-line bg-white'"
          @click="togglePresent(p.id)"
        >
          <Avatar :pid="p.id" :size="34" />
          <span class="truncate font-bold">{{ p.nickname || p.name }}</span>
        </button>
      </div>
      <div v-if="!filtered.length" class="card p-4 text-center">
        <p class="text-muted">No player called "{{ search }}".</p>
        <button class="btn-primary btn-sm mt-3" @click="showAdd = true">Add "{{ search }}" as a new player</button>
      </div>
      <PlayerForm :open="showAdd" :preset-name="search" @close="showAdd = false" @saved="onAdded" />
    </section>

    <!-- 3. teams -->
    <section v-if="step === 'teams'" class="space-y-3">
      <div class="flex gap-2">
        <button class="btn-ghost btn-sm flex-1" @click="shuffleTeams">🔀 Shuffle</button>
        <button class="btn-ghost btn-sm flex-1" @click="swapSides">⇄ Swap sides</button>
      </div>
      <p class="text-sm text-muted">Tap a player to move them to the other team.</p>
      <div class="grid grid-cols-2 gap-3">
        <div v-for="side in ['A', 'B'] as Side[]" :key="side" class="card p-3">
          <input
            v-if="side === 'A'"
            v-model="nameA"
            class="mb-2 w-full rounded-lg border border-line px-2 py-1.5 font-bold"
          />
          <input v-else v-model="nameB" class="mb-2 w-full rounded-lg border border-line px-2 py-1.5 font-bold" />
          <div class="mb-2 text-xs font-semibold text-muted">{{ sideList(side).length }} players</div>
          <div class="space-y-1.5">
            <button
              v-for="pid in sideList(side)"
              :key="pid"
              class="flex w-full items-center gap-2 rounded-lg bg-page px-2 py-2 text-left"
              @click="move(pid)"
            >
              <Avatar :pid="pid" :size="26" />
              <span class="truncate text-sm font-bold">{{ data.short(pid) }}</span>
              <span
                v-if="(side === 'A' ? captainA : captainB) === pid"
                class="ml-auto rounded-full bg-yellow px-1.5 text-[10px] font-black"
                >C</span
              >
            </button>
          </div>
          <label class="label mt-3 !text-xs">Captain</label>
          <select v-if="side === 'A'" v-model="captainA" class="w-full rounded-lg border border-line bg-white px-2 py-1.5 text-sm">
            <option value="">None</option>
            <option v-for="pid in teamA" :key="pid" :value="pid">{{ data.short(pid) }}</option>
          </select>
          <select v-else v-model="captainB" class="w-full rounded-lg border border-line bg-white px-2 py-1.5 text-sm">
            <option value="">None</option>
            <option v-for="pid in teamB" :key="pid" :value="pid">{{ data.short(pid) }}</option>
          </select>
        </div>
      </div>
    </section>

    <!-- 4. toss -->
    <section v-if="step === 'toss'" class="space-y-4">
      <CoinToss :name-a="sideName('A')" :name-b="sideName('B')" @result="(w) => (tossWinner = w)" />
      <div class="card p-4">
        <h3 class="font-bold">Who won the toss?</h3>
        <p class="mb-2 text-sm text-muted">Filled in by the coin above, or tap it if you tossed a real coin.</p>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="side in ['A', 'B'] as Side[]"
            :key="side"
            class="rounded-xl border px-3 py-4 font-bold"
            :class="tossWinner === side ? 'border-red bg-red text-white' : 'border-line bg-white'"
            @click="tossWinner = side"
          >
            {{ sideName(side) }}
          </button>
        </div>
      </div>
      <div class="card p-4">
        <h3 class="mb-2 font-bold">They chose to</h3>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="d in ['bat', 'bowl'] as const"
            :key="d"
            class="rounded-xl border px-3 py-4 font-bold capitalize"
            :class="decision === d ? 'border-red bg-red text-white' : 'border-line bg-white'"
            @click="decision = d"
          >
            {{ d }}
          </button>
        </div>
      </div>
    </section>

    <!-- 5. openers -->
    <section v-if="step === 'openers'">
      <OpenersPicker
        :batting="sideList(battingSide)"
        :bowling="sideList(other(battingSide))"
        :batting-name="sideName(battingSide)"
        :bowling-name="sideName(other(battingSide))"
        submit-label="Start match"
        @done="finish"
      />
    </section>

    <div v-if="step !== 'openers' && !error" class="sticky bottom-16 -mx-4 mt-6 bg-gradient-to-t from-page from-70% to-transparent px-4 pt-6 pb-4">
      <p v-if="nextHint" class="mb-2 text-center text-sm font-semibold text-muted">{{ nextHint }}</p>
      <button class="btn-primary w-full text-lg shadow-lg" :disabled="!canNext" @click="next">Next</button>
    </div>
  </div>
</template>
