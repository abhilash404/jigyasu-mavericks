<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Sheet from '@/components/Sheet.vue'
import PickList from '@/components/PickList.vue'
import FieldPicker from '@/components/FieldPicker.vue'
import PlayerForm from '@/components/PlayerForm.vue'
import SyncBadge from '@/components/SyncBadge.vue'
import InningsEnd from '@/components/InningsEnd.vue'
import {
  WICKET_LABEL,
  allowedDismissals,
  availableBatters,
  ballLabel,
  bowlerCheck,
  currentOverBalls,
  deriveMatch,
  oversText,
  undoEvents,
  type ExtraType,
  type MatchDoc,
  type NewEvent,
  type Side,
  type WicketType,
} from '@/engine'
import { useData } from '@/stores/data'
import { useSync } from '@/stores/sync'
import { useAuth } from '@/stores/auth'
import { loadMatch } from '@/lib/matches'
import { api } from '@/lib/api'
import { uid } from '@/lib/util'

const route = useRoute()
const router = useRouter()
const data = useData()
const sync = useSync()
const auth = useAuth()
const id = route.params.id as string

const doc = ref<MatchDoc | null>(null)
const loading = ref(true)
const lockedBy = ref<string | null>(null)
const busy = ref(false)

onMounted(load)

async function load() {
  loading.value = true
  if (!data.loaded) await data.load()
  const m = await loadMatch(id)
  loading.value = false
  if (!m) return
  if (m.server && m.server.scorerId !== null && m.server.scorerId !== auth.user?.id) {
    lockedBy.value = m.server.scorerName ?? 'another scorer'
    doc.value = m.server.doc
    return
  }
  lockedBy.value = null
  doc.value = m.doc
}

const lostTo = computed(() => sync.lockLost[id])
const canScore = computed(() => !!doc.value && !lockedBy.value && !lostTo.value)

// Someone else took the match over: drop this phone's copy and show the server's.
watch(lostTo, async (by) => {
  if (!by) return
  try {
    const m = await api(`/matches/${id}`)
    await sync.forgetMatch(id)
    doc.value = m.doc
    lockedBy.value = m.scorerName ?? by
  } catch {
    /* offline: keep showing the banner */
  }
}, { immediate: true })

async function takeOver() {
  busy.value = true
  try {
    const full = await api(`/matches/${id}/takeover`, { method: 'POST', body: {} })
    await sync.adoptMatch(full.doc)
    await load()
  } catch (e: any) {
    alertMsg.value = e?.message ?? 'Could not take over'
  } finally {
    busy.value = false
  }
}

const state = computed(() => (doc.value ? deriveMatch(doc.value) : null))
const inn = computed(() => state.value?.current ?? null)
const live = computed(() => state.value?.status === 'live' && inn.value && !inn.value.done)
const bpo = computed(() => doc.value?.rules.ballsPerOver ?? 6)
const teamName = (s: Side) => doc.value?.teams[s].name ?? s

async function commit(ev: NewEvent) {
  if (!doc.value || !canScore.value) return
  doc.value.events.push({ ...ev, id: uid(), at: Date.now() } as any)
  await sync.saveMatch(doc.value)
}

async function undo() {
  if (!doc.value || !canScore.value || doc.value.events.length <= 1) return
  doc.value.events = undoEvents(doc.value.events)
  sheet.value = null
  await sync.saveMatch(doc.value)
}

// ---------- header numbers ----------
const crr = computed(() => (inn.value && inn.value.legalBalls ? ((inn.value.runs / inn.value.legalBalls) * 6).toFixed(2) : '0.00'))
const chase = computed(() => {
  const i = inn.value
  if (!i || i.target === undefined) return null
  const need = Math.max(i.target - i.runs, 0)
  const left = Math.max(i.maxBalls - i.legalBalls, 0)
  return { need, left, rrr: left ? ((need / left) * 6).toFixed(2) : '–' }
})
const overChips = computed(() => (inn.value ? currentOverBalls(inn.value, bpo.value) : []))
const card = (pid: string | null) => inn.value?.batters.find((b) => b.pid === pid)
const bowlerCard = computed(() => inn.value?.bowlers.find((b) => b.pid === inn.value?.bowler))
const strikerHand = computed(() => data.byId.get(inn.value?.striker ?? '')?.batHand ?? 'R')

// ---------- sheets ----------
type SheetName = null | 'shot' | 'custom' | 'wide' | 'noball' | 'wicket' | 'more' | 'add' | 'retire' | 'changeBowler' | 'rules' | 'confirmEnd' | 'confirmAbandon'
const sheet = ref<SheetName>(null)
const pending = ref<{ runs: number; extra: ExtraType } | null>(null)
const alertMsg = ref('')

function tapRuns(runs: number) {
  if (!live.value) return
  if (runs === 0) {
    commit({ t: 'ball', runs: 0, extra: 'none' })
    return
  }
  pending.value = { runs, extra: 'none' }
  sheet.value = 'shot'
}
function shotPicked(angle?: number) {
  if (!pending.value) return
  commit({ t: 'ball', runs: pending.value.runs, extra: pending.value.extra, angle })
  pending.value = null
  sheet.value = null
}
const customRuns = ref(5)
const customFor = ref<'bat' | 'wide' | 'noball'>('bat')
function openCustom(kind: 'bat' | 'wide' | 'noball') {
  customFor.value = kind
  customRuns.value = kind === 'bat' ? 5 : 5
  sheet.value = 'custom'
}
function submitCustom() {
  const r = Math.max(0, Math.floor(customRuns.value))
  if (customFor.value === 'wide') return wide(r)
  if (customFor.value === 'noball') return noball(r)
  sheet.value = null
  tapRuns(r)
}
function wide(ran: number) {
  sheet.value = null
  commit({ t: 'ball', runs: ran, extra: 'wide' })
}
function noball(bat: number) {
  sheet.value = null
  if (bat > 0) {
    pending.value = { runs: bat, extra: 'noball' }
    sheet.value = 'shot'
  } else commit({ t: 'ball', runs: 0, extra: 'noball' })
}

// ---------- wicket flow ----------
const wk = ref({
  extra: 'none' as ExtraType,
  type: null as WicketType | null,
  step: 'type' as 'type' | 'fielder' | 'runout',
  out: null as string | null,
  runs: 0,
  fielder: null as string | null,
})
function openWicket() {
  if (!live.value) return
  wk.value = { extra: 'none', type: null, step: 'type', out: null, runs: 0, fielder: null }
  sheet.value = 'wicket'
}
const dismissals = computed(() => allowedDismissals(wk.value.extra, !!inn.value?.freeHitNext && wk.value.extra === 'none'))
const fielders = computed(() => (inn.value && state.value ? state.value.rosters[inn.value.bowling] : []))
function pickType(t: WicketType) {
  wk.value.type = t
  if (t === 'caught' || t === 'stumped') wk.value.step = 'fielder'
  else if (t === 'runout') {
    wk.value.step = 'runout'
    wk.value.out = inn.value?.striker ?? null
  } else finishWicket()
}
function finishWicket() {
  const i = inn.value
  if (!i || !wk.value.type) return
  const out = wk.value.type === 'runout' ? wk.value.out! : i.striker!
  commit({
    t: 'ball',
    runs: wk.value.type === 'runout' ? wk.value.runs : 0,
    extra: wk.value.extra,
    wicket: { type: wk.value.type, out, fielder: wk.value.fielder ?? undefined },
  })
  sheet.value = null
}

// ---------- next batter / bowler ----------
const needBatter = computed(() => canScore.value && state.value?.need === 'batter' && !sheet.value)
const needBowler = computed(() => canScore.value && state.value?.need === 'bowler' && !sheet.value)
const lastWasRunOut = computed(() => {
  const evs = doc.value?.events ?? []
  for (let k = evs.length - 1; k >= 0; k--) {
    const e = evs[k]
    if (e.t === 'ball') return e.wicket?.type === 'runout'
    if (e.t === 'retire') return false
  }
  return false
})
const newBatter = ref<string | null>(null)
watch(needBatter, () => (newBatter.value = null))
function pickBatter(pid: string) {
  if (lastWasRunOut.value) newBatter.value = pid
  else commit({ t: 'batter', pid })
}
const survivor = computed(() => inn.value?.striker ?? inn.value?.nonStriker ?? null)

const bowlerNotes = computed(() => {
  const n: Record<string, string> = {}
  if (inn.value?.lastOverBowler) n[inn.value.lastOverBowler] = 'Bowled last over'
  return n
})
const confirmBowler = ref<string | null>(null)
function pickBowler(pid: string) {
  const check = inn.value && doc.value ? bowlerCheck(inn.value, pid, doc.value.rules) : 'ok'
  if (check === 'blocked') return
  if (check === 'warn' && confirmBowler.value !== pid) {
    confirmBowler.value = pid
    return
  }
  confirmBowler.value = null
  commit({ t: 'bowler', pid })
}
const blockedBowlers = computed(() =>
  inn.value?.lastOverBowler && doc.value?.rules.blockConsecutiveOvers ? [inn.value.lastOverBowler] : [],
)

// ---------- more menu ----------
const hasBalls = computed(() => doc.value?.events.some((e) => e.t === 'ball') ?? false)
function swapStrike() {
  sheet.value = null
  commit({ t: 'swap' })
}
function changeBowler(pid: string) {
  sheet.value = null
  commit({ t: 'bowler', pid, manual: true })
}
function retire(pid: string) {
  sheet.value = null
  commit({ t: 'retire', pid })
}
const addSide = ref<Side>('A')
const showNewPlayer = ref(false)
const notInMatch = computed(() => {
  const inMatch = new Set([...(state.value?.rosters.A ?? []), ...(state.value?.rosters.B ?? [])])
  return data.activePlayers.filter((p) => !inMatch.has(p.id)).map((p) => p.id)
})
function addPlayer(pid: string) {
  sheet.value = null
  commit({ t: 'add', side: addSide.value, pid })
}
const oversDraft = ref(6)
const freeHitDraft = ref(false)
const blockDraft = ref(false)
function openRules() {
  if (!doc.value) return
  oversDraft.value = doc.value.rules.overs
  freeHitDraft.value = doc.value.rules.freeHit
  blockDraft.value = doc.value.rules.blockConsecutiveOvers
  sheet.value = 'rules'
}
const minOvers = computed(() => Math.max(1, ...(state.value?.innings.filter((i) => !i.superOver).map((i) => Math.ceil(i.legalBalls / 6)) ?? [1])))
async function saveRules() {
  if (!doc.value) return
  doc.value.rules = {
    ...doc.value.rules,
    overs: Math.max(oversDraft.value, minOvers.value),
    freeHit: freeHitDraft.value,
    blockConsecutiveOvers: blockDraft.value,
  }
  sheet.value = null
  await sync.saveMatch(doc.value)
}

async function setFav(pid: string | undefined) {
  if (!doc.value || !canScore.value) return
  doc.value.fav = pid
  await sync.saveMatch(doc.value)
}

// ---------- next innings ----------
async function startInnings(o: { striker: string; nonStriker: string; bowler: string }) {
  const next = state.value?.next
  if (!next) return
  await commit({ t: 'start', inn: next.no, ...o })
}
</script>

<template>
  <div class="min-h-dvh bg-page">
    <!-- top bar -->
    <header class="sticky top-0 z-30 bg-ink text-white">
      <div class="mx-auto flex max-w-lg items-center gap-2 px-3 py-2">
        <button class="rounded-full bg-white/10 px-3 py-1.5 text-sm font-bold" @click="router.push(`/m/${id}`)">‹ Match</button>
        <div class="ml-auto"><SyncBadge /></div>
      </div>
      <div v-if="inn && state" class="mx-auto max-w-lg px-4 pb-3">
        <div class="flex items-end justify-between">
          <div>
            <div class="text-sm font-semibold text-white/70">
              {{ teamName(inn.batting) }}<span v-if="inn.superOver" class="ml-2 rounded bg-yellow px-1.5 text-xs font-black text-ink">SUPER OVER</span>
            </div>
            <div class="text-5xl leading-none font-black tracking-tight">
              {{ inn.runs }}<span class="text-white/60">/{{ inn.wickets }}</span>
            </div>
          </div>
          <div class="text-right">
            <div class="text-2xl font-black">{{ oversText(inn.legalBalls, bpo) }}<span class="text-base text-white/60"> / {{ inn.maxBalls / bpo }}</span></div>
            <div class="text-sm text-white/70">CRR {{ crr }}</div>
          </div>
        </div>
        <div v-if="chase && !inn.done" class="mt-2 rounded-lg bg-yellow px-3 py-1.5 text-sm font-black text-ink">
          Need {{ chase.need }} off {{ chase.left }} balls · RRR {{ chase.rrr }}
        </div>
      </div>
    </header>

    <div v-if="loading" class="mx-auto max-w-lg space-y-3 px-3 pt-3" aria-busy="true">
      <div class="card space-y-3 p-4"><div class="skel h-5 w-2/3" /><div class="skel h-5 w-1/2" /><div class="skel h-5 w-3/5" /></div>
      <div class="grid grid-cols-4 gap-2"><div v-for="i in 12" :key="i" class="skel h-[4.6rem] !rounded-2xl" /></div>
    </div>
    <div v-else-if="!doc" class="p-8 text-center text-muted">Match not found on this phone or the server.</div>

    <main v-else class="mx-auto max-w-lg px-3 pt-3 pb-8">
      <!-- lock messages -->
      <div v-if="lockedBy || lostTo" class="card mb-3 border-red p-4">
        <p class="font-bold text-red">{{ lockedBy || lostTo }} is scoring this match.</p>
        <p class="mt-1 text-sm text-muted">Only one scorer at a time. The admin can hand it over if their phone died.</p>
        <button v-if="auth.isAdmin" class="btn-primary btn-sm mt-3" :disabled="busy" @click="takeOver">
          Take over scoring
        </button>
      </div>

      <!-- innings break / tie / finished -->
      <InningsEnd
        v-if="state && state.status !== 'live'"
        :doc="doc"
        :state="state"
        :can-score="canScore"
        @start="startInnings"
        @commit="commit"
        @undo="undo"
        @fav="setFav"
      />

      <template v-else-if="inn && state">
        <!-- batters & bowler -->
        <section class="card divide-y divide-line">
          <div v-for="pid in [inn.striker, inn.nonStriker]" :key="pid ?? 'empty'" class="flex items-center px-4 py-2.5">
            <span class="w-4 text-red">{{ pid && pid === inn.striker ? '●' : '' }}</span>
            <span class="font-bold" :class="pid === inn.striker ? 'text-blue' : 'text-muted'">
              {{ pid ? data.short(pid) : '—' }}
            </span>
            <span v-if="pid" class="ml-auto text-lg font-black">
              {{ card(pid)?.runs ?? 0 }}<span class="text-sm font-semibold text-muted"> ({{ card(pid)?.balls ?? 0 }})</span>
            </span>
          </div>
          <div class="flex items-center bg-beige/50 px-4 py-2.5">
            <span class="w-4" />
            <span class="font-bold">{{ inn.bowler ? data.short(inn.bowler) : 'New bowler…' }}</span>
            <span v-if="bowlerCard" class="ml-auto font-bold">
              {{ oversText(bowlerCard.balls, bpo) }}-{{ bowlerCard.maidens }}-{{ bowlerCard.runs }}-{{ bowlerCard.wickets }}
            </span>
          </div>
        </section>

        <!-- this over -->
        <section class="mt-3 flex min-h-10 flex-wrap items-center gap-1.5">
          <span class="mr-1 text-xs font-bold uppercase tracking-wider text-muted">This over</span>
          <span
            v-for="(b, k) in overChips"
            :key="k"
            class="grid h-9 min-w-9 place-items-center rounded-full px-2 text-sm font-black"
            :class="
              b.wicket
                ? 'bg-red text-white'
                : b.batRuns === 4 || b.batRuns === 6
                  ? 'bg-yellow text-ink'
                  : b.extra !== 'none'
                    ? 'bg-teal text-white'
                    : 'bg-white border border-line'
            "
            >{{ ballLabel(b) }}</span
          >
          <span v-if="inn.freeHitNext" class="ml-auto rounded-full bg-red px-3 py-1 text-xs font-black text-white">FREE HIT</span>
        </section>

        <!-- scoring pad -->
        <section class="mt-3 grid grid-cols-4 gap-2" :class="{ 'pointer-events-none opacity-40': !canScore }">
          <button v-for="r in [0, 1, 2, 3]" :key="r" class="pad" @click="tapRuns(r)">{{ r }}</button>
          <button class="pad !bg-yellow !text-ink" @click="tapRuns(4)">4</button>
          <button class="pad !bg-yellow !text-ink" @click="tapRuns(6)">6</button>
          <button class="pad text-xl" @click="openCustom('bat')">5+</button>
          <button class="pad !bg-red !text-white text-xl" @click="openWicket">OUT</button>
          <button class="pad !bg-teal !text-white text-xl" @click="sheet = 'wide'">Wd</button>
          <button class="pad !bg-teal !text-white text-xl" @click="sheet = 'noball'">Nb</button>
          <button class="pad !text-xl whitespace-nowrap" @click="undo">Undo</button>
          <button class="pad !text-xl" @click="sheet = 'more'">More</button>
        </section>
      </template>
    </main>

    <!-- shot direction -->
    <Sheet :open="sheet === 'shot'" :title="`${pending?.extra === 'noball' ? 'No-ball + ' : ''}${pending?.runs} run${pending?.runs === 1 ? '' : 's'} · where?`" @close="shotPicked()">
      <FieldPicker :hand="strikerHand" :runs="pending?.runs ?? 0" @pick="shotPicked" @skip="shotPicked()" />
    </Sheet>

    <!-- custom runs -->
    <Sheet :open="sheet === 'custom'" :title="customFor === 'bat' ? 'Runs off the bat' : customFor === 'wide' ? 'Wide + runs run' : 'No-ball + runs off the bat'" @close="sheet = null">
      <div class="flex items-center justify-center gap-4">
        <button class="btn-ghost h-14 w-14 !p-0 text-2xl" @click="customRuns = Math.max(0, customRuns - 1)">−</button>
        <div class="w-20 text-center text-5xl font-black">{{ customRuns }}</div>
        <button class="btn-ghost h-14 w-14 !p-0 text-2xl" @click="customRuns++">+</button>
      </div>
      <button class="btn-primary mt-5 w-full" @click="submitCustom">Save</button>
    </Sheet>

    <!-- wide -->
    <Sheet :open="sheet === 'wide'" title="Wide" @close="sheet = null">
      <div class="grid grid-cols-3 gap-2">
        <button v-for="r in [0, 1, 2, 3, 4]" :key="r" class="pad !bg-teal !text-white" @click="wide(r)">
          {{ r ? `Wd+${r}` : 'Wd' }}
        </button>
        <button class="pad" @click="openCustom('wide')">Other</button>
      </div>
      <p class="mt-3 text-sm text-muted">Wd = 1 run. Wd+2 = wide and the batters ran 2 (3 runs). Wd+4 = wide to the boundary.</p>
    </Sheet>

    <!-- no-ball -->
    <Sheet :open="sheet === 'noball'" title="No-ball" @close="sheet = null">
      <div class="grid grid-cols-3 gap-2">
        <button v-for="r in [0, 1, 2, 3, 4, 6]" :key="r" class="pad !bg-teal !text-white" @click="noball(r)">
          {{ r ? `Nb+${r}` : 'Nb' }}
        </button>
      </div>
      <button class="btn-ghost mt-2 w-full" @click="openCustom('noball')">Other number</button>
      <p class="mt-3 text-sm text-muted">The +runs are hit off the bat and go to the batter. The no-ball itself is 1 extra.</p>
    </Sheet>

    <!-- wicket -->
    <Sheet :open="sheet === 'wicket'" title="Wicket" @close="sheet = null">
      <template v-if="wk.step === 'type'">
        <div class="mb-3 grid grid-cols-3 gap-1 rounded-full bg-white p-1 border border-line">
          <button
            v-for="x in ['none', 'wide', 'noball'] as ExtraType[]"
            :key="x"
            class="rounded-full py-2 text-sm font-bold"
            :class="wk.extra === x ? 'bg-ink text-white' : 'text-muted'"
            @click="wk.extra = x"
          >
            {{ x === 'none' ? 'Normal ball' : x === 'wide' ? 'On a wide' : 'On a no-ball' }}
          </button>
        </div>
        <p v-if="inn?.freeHitNext && wk.extra === 'none'" class="mb-2 text-sm font-bold text-red">Free hit: only a run-out counts.</p>
        <div class="grid grid-cols-2 gap-2">
          <button v-for="t in dismissals" :key="t" class="pad !text-lg !h-16 !bg-red/10 !text-red" @click="pickType(t)">
            {{ WICKET_LABEL[t] }}
          </button>
        </div>
      </template>
      <template v-else-if="wk.step === 'fielder'">
        <h3 class="mb-2 font-bold">{{ wk.type === 'stumped' ? 'Who stumped?' : 'Who took the catch?' }}</h3>
        <PickList :pids="fielders" :selected="wk.fielder" @pick="(p) => { wk.fielder = p; finishWicket() }" />
      </template>
      <template v-else>
        <h3 class="mb-2 font-bold">Who is out?</h3>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="pid in [inn?.striker, inn?.nonStriker]"
            :key="pid ?? ''"
            class="rounded-xl border px-3 py-3 font-bold"
            :class="wk.out === pid ? 'border-red bg-red text-white' : 'border-line bg-white'"
            @click="wk.out = pid ?? null"
          >
            {{ data.short(pid) }}<span class="block text-xs font-semibold opacity-70">{{ pid === inn?.striker ? 'striker' : 'non-striker' }}</span>
          </button>
        </div>
        <h3 class="mt-4 mb-2 font-bold">Runs completed before the run-out</h3>
        <div class="grid grid-cols-4 gap-2">
          <button
            v-for="r in [0, 1, 2, 3]"
            :key="r"
            class="rounded-xl border py-3 text-xl font-black"
            :class="wk.runs === r ? 'border-red bg-red text-white' : 'border-line bg-white'"
            @click="wk.runs = r"
          >
            {{ r }}
          </button>
        </div>
        <h3 class="mt-4 mb-2 font-bold">Fielder (optional)</h3>
        <PickList :pids="fielders" :selected="wk.fielder" @pick="(p) => (wk.fielder = wk.fielder === p ? null : p)" />
        <button class="btn-primary mt-4 w-full" :disabled="!wk.out" @click="finishWicket">Save wicket</button>
      </template>
    </Sheet>

    <!-- next batter -->
    <Sheet :open="needBatter" title="Next batter" :dismissable="false">
      <template v-if="!newBatter">
        <PickList v-if="state" :pids="availableBatters(state)" @pick="pickBatter" />
        <p v-if="state && !availableBatters(state).length" class="text-muted">
          No batters left. Add a late player from More, or end the innings.
        </p>
        <div class="mt-4 grid grid-cols-2 gap-2">
          <button class="btn-ghost btn-sm" @click="undo">↶ Undo wicket</button>
          <button class="btn-ghost btn-sm" @click="sheet = 'more'">More…</button>
        </div>
      </template>
      <template v-else>
        <h3 class="mb-2 font-bold">Who is on strike?</h3>
        <div class="grid grid-cols-2 gap-2">
          <button class="pad !h-16 !text-lg" @click="commit({ t: 'batter', pid: newBatter!, striker: true }); newBatter = null">
            {{ data.short(newBatter) }} (new)
          </button>
          <button class="pad !h-16 !text-lg" @click="commit({ t: 'batter', pid: newBatter!, striker: false }); newBatter = null">
            {{ data.short(survivor) }}
          </button>
        </div>
      </template>
    </Sheet>

    <!-- next bowler -->
    <Sheet :open="needBowler && !needBatter" title="Next over · bowler" :dismissable="false">
      <PickList
        v-if="state && inn"
        :pids="state.rosters[inn.bowling]"
        :notes="bowlerNotes"
        :disabled="blockedBowlers"
        :selected="confirmBowler"
        @pick="pickBowler"
      />
      <p v-if="confirmBowler" class="mt-3 rounded-xl bg-yellow/40 p-3 text-sm font-bold">
        {{ data.short(confirmBowler) }} bowled the last over. Tap again to confirm.
      </p>
      <button class="btn-ghost btn-sm mt-4 w-full" @click="undo">↶ Undo last ball</button>
    </Sheet>

    <!-- more menu -->
    <Sheet :open="sheet === 'more'" title="More" @close="sheet = null">
      <div class="grid gap-2">
        <button class="menu-item" @click="swapStrike">⇄ Swap batters (who is on strike)</button>
        <button class="menu-item" @click="sheet = 'changeBowler'">Change bowler mid-over</button>
        <button class="menu-item" @click="addSide = inn?.batting ?? 'A'; sheet = 'add'">+ Add a late player</button>
        <button class="menu-item" @click="sheet = 'retire'">Retire a batter (counts as out)</button>
        <button class="menu-item" @click="openRules">Match rules / change overs</button>
        <button v-if="!hasBalls" class="menu-item" @click="router.push(`/new?edit=${id}`)">Edit teams and toss</button>
        <button class="menu-item text-red" @click="sheet = 'confirmEnd'">End this innings now</button>
        <button class="menu-item text-red" @click="sheet = 'confirmAbandon'">Abandon match</button>
      </div>
    </Sheet>

    <Sheet :open="sheet === 'changeBowler'" title="New bowler for this over" @close="sheet = null">
      <PickList v-if="state && inn" :pids="state.rosters[inn.bowling]" :selected="inn.bowler" @pick="changeBowler" />
    </Sheet>

    <Sheet :open="sheet === 'retire'" title="Retire which batter?" @close="sheet = null">
      <p class="mb-3 text-sm text-muted">Retired counts as out. They can't bat again in this innings.</p>
      <PickList :pids="[inn?.striker, inn?.nonStriker].filter(Boolean) as string[]" @pick="retire" />
    </Sheet>

    <Sheet :open="sheet === 'add'" title="Add a late player" @close="sheet = null">
      <div class="mb-3 grid grid-cols-2 gap-2">
        <button
          v-for="s in ['A', 'B'] as Side[]"
          :key="s"
          class="rounded-xl border px-3 py-3 font-bold"
          :class="addSide === s ? 'border-red bg-red text-white' : 'border-line bg-white'"
          @click="addSide = s"
        >
          {{ teamName(s) }}
        </button>
      </div>
      <p class="mb-2 text-sm text-muted">They join the end of the batting order.</p>
      <PickList :pids="notInMatch" @pick="addPlayer" />
      <button class="btn-teal mt-3 w-full" @click="showNewPlayer = true">+ Someone new</button>
      <PlayerForm :open="showNewPlayer" @close="showNewPlayer = false" @saved="(p) => addPlayer(p.id)" />
    </Sheet>

    <Sheet :open="sheet === 'rules'" title="Match rules" @close="sheet = null">
      <label class="label">Overs per innings</label>
      <div class="flex items-center gap-3">
        <button class="btn-ghost h-12 w-12 !p-0 text-2xl" @click="oversDraft = Math.max(minOvers, oversDraft - 1)">−</button>
        <div class="w-16 text-center text-3xl font-black">{{ oversDraft }}</div>
        <button class="btn-ghost h-12 w-12 !p-0 text-2xl" @click="oversDraft++">+</button>
      </div>
      <p class="mt-1 text-xs text-muted">The target does not change if you shorten the second innings.</p>
      <label class="mt-4 flex items-center justify-between font-semibold">
        Free hit after a no-ball <input v-model="freeHitDraft" type="checkbox" class="h-5 w-5 accent-teal" />
      </label>
      <label class="mt-3 flex items-center justify-between gap-3 font-semibold">
        Block same bowler two overs in a row <input v-model="blockDraft" type="checkbox" class="h-5 w-5 accent-teal" />
      </label>
      <button class="btn-primary mt-5 w-full" @click="saveRules">Save</button>
    </Sheet>

    <Sheet :open="sheet === 'confirmEnd'" title="End this innings?" @close="sheet = null">
      <p class="text-muted">The innings closes at {{ inn?.runs }}/{{ inn?.wickets }}. It still counts in stats.</p>
      <button class="btn-primary mt-4 w-full" @click="sheet = null; commit({ t: 'endInnings' })">End innings</button>
    </Sheet>

    <Sheet :open="sheet === 'confirmAbandon'" title="Abandon the match?" @close="sheet = null">
      <p class="text-muted">The match is marked abandoned. Runs and wickets so far still count in stats.</p>
      <button class="btn-primary mt-4 w-full" @click="sheet = null; commit({ t: 'abandon' })">Abandon match</button>
    </Sheet>

    <Sheet :open="!!alertMsg" title="Hmm" @close="alertMsg = ''">
      <p>{{ alertMsg }}</p>
    </Sheet>
  </div>
</template>

<style scoped>
@reference "../style.css";
.pad {
  @apply grid h-[4.6rem] place-items-center rounded-2xl border border-line bg-white text-3xl font-black text-blue shadow-sm transition active:scale-95;
}
.menu-item {
  @apply w-full rounded-xl border border-line bg-white px-4 py-3.5 text-left font-bold;
}
</style>
