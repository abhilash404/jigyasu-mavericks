<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import OpenersPicker from './OpenersPicker.vue'
import PickList from './PickList.vue'
import Avatar from './Avatar.vue'
import {
  oversText,
  playerMatchStats,
  playerOfMatch,
  pointsBreakdown,
  type MatchDoc,
  type MatchState,
  type NewEvent,
} from '@/engine'
import { useData } from '@/stores/data'
import { pointsFor } from '@/lib/matchPayload'
import { pointsInputOf } from '@/engine/stats'

// Shown on the scoring screen whenever no innings is in progress:
// before the first innings, at the innings break, after a tie, and at the end.
const props = defineProps<{ doc: MatchDoc; state: MatchState; canScore: boolean }>()
const emit = defineEmits<{
  start: [{ striker: string; nonStriker: string; bowler: string }]
  commit: [NewEvent]
  undo: []
  fav: [string | undefined]
}>()
const router = useRouter()
const data = useData()

const name = (s: 'A' | 'B') => props.doc.teams[s].name
const last = computed(() => props.state.innings[props.state.innings.length - 1] ?? null)
const next = computed(() => props.state.next)
const superStarted = ref(false)

const pickingOpeners = computed(
  () =>
    props.canScore &&
    next.value &&
    (props.state.status === 'setup' || props.state.status === 'break' || (props.state.status === 'tied' && superStarted.value)),
)

const rows = computed(() => playerMatchStats(props.doc, props.state, pointsFor(props.doc, data.settings.points)))
const pom = computed(() => {
  const pid = props.doc.awards?.pom
  const row = pid ? rows.value.find((r) => r.pid === pid) : playerOfMatch(rows.value)
  return row ?? null
})
const pomLines = computed(() =>
  pom.value ? pointsBreakdown(pointsInputOf(pom.value), pointsFor(props.doc, data.settings.points)) : [],
)
const everyone = computed(() => [...props.state.rosters.A, ...props.state.rosters.B])
const finished = computed(() => props.state.status === 'completed' || props.state.status === 'abandoned')
const pickingFav = ref(false)

function setFav(pid: string) {
  emit('fav', props.doc.fav === pid ? undefined : pid)
  pickingFav.value = false
}
</script>

<template>
  <div class="space-y-3">
    <!-- last innings summary -->
    <div v-if="last" class="card p-4">
      <div class="text-xs font-bold uppercase tracking-[0.18em] text-teal">
        {{ last.superOver ? 'Super over' : `Innings ${last.no}` }} complete
      </div>
      <div class="mt-1 flex items-end justify-between">
        <div class="text-lg font-bold">{{ name(last.batting) }}</div>
        <div class="text-3xl font-black">
          {{ last.runs }}/{{ last.wickets }}
          <span class="text-base font-semibold text-muted">({{ oversText(last.legalBalls) }})</span>
        </div>
      </div>
    </div>

    <!-- innings break -->
    <div v-if="state.status === 'break' && next" class="card border-yellow bg-yellow/20 p-4 text-center">
      <div class="text-lg font-black">{{ name(next.batting) }} need {{ next.target }} to win</div>
      <div class="text-sm text-muted">
        {{ next.superOver ? 'Super over: 1 over, 2 wickets' : `${doc.rules.overs} over${doc.rules.overs === 1 ? '' : 's'}` }}
      </div>
    </div>

    <!-- tie -->
    <div v-if="state.status === 'tied' && !superStarted" class="card p-4 text-center">
      <div class="text-2xl font-black">Scores level!</div>
      <p class="mt-1 text-muted">Play a super over, or call it a tie.</p>
      <div v-if="canScore" class="mt-4 grid gap-2">
        <button class="btn-primary w-full" @click="superStarted = true">Start super over</button>
        <button class="btn-ghost w-full" @click="emit('commit', { t: 'declareTie' })">Declare match tied</button>
      </div>
    </div>

    <!-- openers for the next innings -->
    <div v-if="pickingOpeners && next" class="card p-4">
      <h2 class="mb-3 text-lg">
        {{ next.superOver ? 'Super over' : `Innings ${next.no}` }} · {{ name(next.batting) }} bat
      </h2>
      <OpenersPicker
        :batting="state.rosters[next.batting]"
        :bowling="state.rosters[next.bowling]"
        :batting-name="name(next.batting)"
        :bowling-name="name(next.bowling)"
        :submit-label="next.no === 1 ? 'Start match' : 'Start innings'"
        @done="(o) => emit('start', o)"
      />
    </div>

    <!-- match finished -->
    <template v-if="finished">
      <div class="card bg-ink p-5 text-center text-white">
        <div class="text-xs font-bold uppercase tracking-[0.18em] text-yellow">Result</div>
        <div class="mt-1 text-2xl font-black">{{ state.result?.text }}</div>
      </div>

      <div v-if="pom && state.status === 'completed'" class="card p-4">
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
      </div>

      <div class="card p-4">
        <div class="flex items-center justify-between">
          <div class="text-xs font-bold uppercase tracking-[0.18em] text-red">Favourite Player</div>
          <button v-if="canScore" class="text-sm font-bold text-teal" @click="pickingFav = !pickingFav">
            {{ doc.fav ? 'Change' : 'Pick' }}
          </button>
        </div>
        <div v-if="doc.fav && !pickingFav" class="mt-2 flex items-center gap-3">
          <Avatar :pid="doc.fav" :size="44" />
          <div class="text-lg font-black">{{ data.name(doc.fav) }}</div>
        </div>
        <p v-else-if="!pickingFav" class="mt-1 text-sm text-muted">The scorer's pick for the match (optional).</p>
        <PickList v-if="pickingFav" class="mt-3" :pids="everyone" :selected="doc.fav" @pick="setFav" />
      </div>

      <div v-if="canScore" class="grid gap-2">
        <button class="btn-primary w-full" @click="router.push(`/new?from=${doc.id}&mode=same`)">Rematch · same teams</button>
        <div class="grid grid-cols-2 gap-2">
          <button class="btn-ghost" @click="router.push(`/new?from=${doc.id}&mode=swap`)">Rematch · swap sides</button>
          <button class="btn-ghost" @click="router.push(`/new?from=${doc.id}&mode=shuffle`)">New · reshuffle</button>
        </div>
        <button class="btn-teal w-full" @click="router.push(`/days/${doc.date}`)">End the day · day summary</button>
      </div>
      <button class="btn-ghost w-full" @click="router.push(`/m/${doc.id}`)">Scorecard & share</button>
    </template>

    <button
      v-if="canScore && (state.innings.length || finished)"
      class="w-full py-3 text-sm font-bold text-muted"
      @click="emit('undo')"
    >
      ↶ Undo last action
    </button>
  </div>
</template>
