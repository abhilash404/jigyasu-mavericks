<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import Avatar from '@/components/Avatar.vue'
import SkelRows from '@/components/skeleton/SkelRows.vue'
import ShareSheet from '@/components/ShareSheet.vue'
import LeaderboardCard from '@/components/cards/LeaderboardCard.vue'
import AwardCard from '@/components/cards/AwardCard.vue'
import { cachedApi } from '@/lib/api'
import { fmt } from '@/lib/util'
import { oversText } from '@/engine'

interface Entry {
  player: { id: string; name: string; nickname?: string }
  value: number
  stats: any
}
interface Boards {
  season: { id: number; name: string; active: boolean } | null
  matches: number
  thresholds: { minBallsFaced: number; minBallsBowled: number }
  boards: Record<string, Entry[]>
}

const seasons = ref<{ id: number; name: string; active: boolean }[]>([])
const season = ref<string>('current')
const data = ref<Boards | null>(null)
const offline = ref(false)
const board = ref('orange')
const sharing = ref<null | 'board' | 'orange' | 'purple'>(null)

const BOARDS: { key: string; label: string; unit: (e: Entry) => string }[] = [
  { key: 'orange', label: 'Runs', unit: (e) => `${e.value} runs · SR ${fmt(e.stats.strikeRate, 0)}` },
  { key: 'purple', label: 'Wickets', unit: (e) => `${e.value} wkts · Econ ${fmt(e.stats.economy, 2)}` },
  { key: 'sixes', label: 'Sixes', unit: (e) => `${e.value} sixes` },
  { key: 'fours', label: 'Fours', unit: (e) => `${e.value} fours` },
  { key: 'strikeRate', label: 'Strike rate', unit: (e) => `${fmt(e.value, 1)} (${e.stats.balls} balls)` },
  { key: 'economy', label: 'Economy', unit: (e) => `${fmt(e.value, 2)} (${oversText(e.stats.bowlBalls)} ov)` },
  { key: 'catches', label: 'Catches', unit: (e) => `${e.value} catches` },
  { key: 'mvp', label: 'MVP points', unit: (e) => `${e.value} pts` },
  { key: 'pom', label: 'Player of Match', unit: (e) => `${e.value} awards` },
  { key: 'fav', label: 'Favourite', unit: (e) => `${e.value} picks` },
]
const active = computed(() => BOARDS.find((b) => b.key === board.value)!)

async function load() {
  try {
    await cachedApi<Boards>(`/stats/leaderboards?season=${season.value}`, (d) => {
      data.value = d
      offline.value = false
    })
  } catch {
    offline.value = true
  }
}
onMounted(() => {
  // seasons and leaderboards load at the same time
  cachedApi<typeof seasons.value>('/seasons', (d) => (seasons.value = d)).catch(() => {})
  load()
})
watch(season, load)

const orange = computed(() => data.value?.boards.orange?.[0])
const purple = computed(() => data.value?.boards.purple?.[0])
const list = computed(() => data.value?.boards[board.value] ?? [])
const seasonLabel = computed(() => data.value?.season?.name ?? (season.value === 'all' ? 'All time' : 'This season'))
const boardRows = computed(() => list.value.map((e) => ({ pid: e.player.id, name: e.player.nickname || e.player.name, value: active.value.unit(e).split(' · ')[0] })))
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-end justify-between gap-3">
      <div>
        <span class="chip">Leaderboards</span>
        <h1 class="mt-2 text-2xl">Stats</h1>
      </div>
      <select v-model="season" class="rounded-full border border-line bg-white px-3 py-2 text-sm font-bold">
        <option value="current">This season</option>
        <option value="all">All time</option>
        <option v-for="s in seasons.filter((x) => !x.active)" :key="s.id" :value="String(s.id)">{{ s.name }}</option>
      </select>
    </div>
    <p v-if="offline" class="card p-4 text-center text-muted">You're offline. Stats need a connection.</p>
    <p v-if="data" class="text-sm text-muted">
      {{ data.season ? data.season.name : season === 'all' ? 'All time' : 'No season started yet' }} ·
      {{ data.matches }} match{{ data.matches === 1 ? '' : 'es' }}
    </p>

    <section v-if="!data && !offline" class="grid grid-cols-2 gap-3">
      <div v-for="i in 2" :key="i" class="card overflow-hidden">
        <div class="skel h-8 w-full !rounded-none" />
        <div class="flex flex-col items-center gap-2 p-3">
          <div class="skel h-14 w-14 !rounded-full" /><div class="skel h-4 w-3/4" /><div class="skel h-7 w-12" /><div class="skel h-3 w-1/2" />
        </div>
      </div>
    </section>
    <section v-else class="grid grid-cols-2 gap-3">
      <RouterLink :to="orange ? `/players/${orange.player.id}` : '/stats'" class="card overflow-hidden">
        <div class="bg-[#f28c28] px-3 py-2 text-xs font-black tracking-wider text-white">🧢 ORANGE CAP</div>
        <div v-if="orange" class="p-3 text-center">
          <Avatar class="mx-auto" :pid="orange.player.id" :size="56" />
          <div class="mt-2 truncate font-black">{{ orange.player.name }}</div>
          <div class="text-2xl font-black text-[#f28c28]">{{ orange.value }}</div>
          <div class="text-xs text-muted">runs · SR {{ fmt(orange.stats.strikeRate, 0) }}</div>
        </div>
        <div v-else class="p-4 text-center text-sm text-muted">No runs yet</div>
      </RouterLink>
      <RouterLink :to="purple ? `/players/${purple.player.id}` : '/stats'" class="card overflow-hidden">
        <div class="bg-[#7b3fb5] px-3 py-2 text-xs font-black tracking-wider text-white">🧢 PURPLE CAP</div>
        <div v-if="purple" class="p-3 text-center">
          <Avatar class="mx-auto" :pid="purple.player.id" :size="56" />
          <div class="mt-2 truncate font-black">{{ purple.player.name }}</div>
          <div class="text-2xl font-black text-[#7b3fb5]">{{ purple.value }}</div>
          <div class="text-xs text-muted">wickets · Econ {{ fmt(purple.stats.economy, 2) }}</div>
        </div>
        <div v-else class="p-4 text-center text-sm text-muted">No wickets yet</div>
      </RouterLink>
    </section>

    <div v-if="orange || purple" class="grid grid-cols-2 gap-3">
      <button class="btn-ghost btn-sm" :disabled="!orange" @click="sharing = 'orange'">📤 Orange Cap</button>
      <button class="btn-ghost btn-sm" :disabled="!purple" @click="sharing = 'purple'">📤 Purple Cap</button>
    </div>

    <div class="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      <button
        v-for="b in BOARDS"
        :key="b.key"
        class="shrink-0 rounded-full border px-4 py-1.5 text-sm font-bold"
        :class="board === b.key ? 'border-red bg-red text-white' : 'border-line bg-white'"
        @click="board = b.key"
      >
        {{ b.label }}
      </button>
    </div>
    <p v-if="board === 'strikeRate' && data" class="text-xs text-muted">Minimum {{ data.thresholds.minBallsFaced }} balls faced.</p>
    <p v-if="board === 'economy' && data" class="text-xs text-muted">Minimum {{ data.thresholds.minBallsBowled }} balls bowled.</p>

    <button v-if="list.length" class="btn-ghost btn-sm w-full" @click="sharing = 'board'">📤 Share this leaderboard</button>
    <ShareSheet :open="!!sharing" :title="sharing === 'board' ? 'Leaderboard card' : 'Award card'" :filename="`jigyasu-${sharing}`" @close="sharing = null">
      <template #default="{ format }">
        <LeaderboardCard v-if="sharing === 'board'" :title="active.label" :sub="seasonLabel" :rows="boardRows" :square="format === 'square'" />
        <AwardCard
          v-else-if="sharing === 'orange' && orange"
          award="Orange Cap"
          color="#f28c28"
          :pid="orange.player.id"
          :name="orange.player.nickname || orange.player.name"
          :value="`${orange.value} runs`"
          :sub="seasonLabel"
          :square="format === 'square'"
        />
        <AwardCard
          v-else-if="sharing === 'purple' && purple"
          award="Purple Cap"
          color="#7b3fb5"
          :pid="purple.player.id"
          :name="purple.player.nickname || purple.player.name"
          :value="`${purple.value} wickets`"
          :sub="seasonLabel"
          :square="format === 'square'"
        />
      </template>
    </ShareSheet>

    <SkelRows v-if="!data && !offline" :count="6" :avatar="38" />
    <section v-else class="card divide-y divide-line">
      <p v-if="!list.length" class="p-6 text-center text-muted">Nothing here yet.</p>
      <RouterLink v-for="(e, i) in list" :key="e.player.id" :to="`/players/${e.player.id}`" class="flex items-center gap-3 px-4 py-3">
        <span class="w-6 text-center font-black" :class="i === 0 ? 'text-red' : 'text-muted'">{{ i + 1 }}</span>
        <Avatar :pid="e.player.id" :size="38" />
        <div class="min-w-0">
          <div class="truncate font-bold">{{ e.player.name }}</div>
          <div class="text-xs text-muted">{{ e.stats.matches }} matches</div>
        </div>
        <div class="ml-auto text-right text-sm font-black">{{ active.unit(e) }}</div>
      </RouterLink>
    </section>
  </div>
</template>
