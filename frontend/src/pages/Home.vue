<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import MatchCard from '@/components/MatchCard.vue'
import Avatar from '@/components/Avatar.vue'
import SkelMatchCard from '@/components/skeleton/SkelMatchCard.vue'
import { useAuth } from '@/stores/auth'
import { listMatches } from '@/lib/matches'
import { cachedApi } from '@/lib/api'
import { prettyDate, todayIST } from '@/lib/util'
import type { MatchBrief } from '@/lib/types'

const auth = useAuth()
const matches = ref<(MatchBrief & { local?: boolean })[]>([])
const offline = ref(false)
const caps = ref<any>(null)
const loading = ref(true)

async function load() {
  // both requests at once; saved copies show immediately
  await Promise.all([
    listMatches('?limit=30', (early) => {
      matches.value = early.items
      loading.value = false
    }).then((res) => {
      matches.value = res.items
      offline.value = res.offline
      loading.value = false
    }),
    cachedApi('/stats/leaderboards?season=current', (d) => (caps.value = d)).catch(() => {}),
  ])
}
let timer: ReturnType<typeof setInterval>
onMounted(() => {
  load()
  timer = setInterval(load, 15000)
})
onUnmounted(() => clearInterval(timer))

const today = todayIST()
const live = computed(() => matches.value.filter((m) => !['completed', 'abandoned'].includes(m.status)))
const todays = computed(() => matches.value.filter((m) => m.date === today && ['completed', 'abandoned'].includes(m.status)))
const recent = computed(() =>
  matches.value.filter((m) => m.date !== today && ['completed', 'abandoned'].includes(m.status)).slice(0, 5),
)
const orange = computed(() => caps.value?.boards?.orange?.[0])
const purple = computed(() => caps.value?.boards?.purple?.[0])
</script>

<template>
  <div class="space-y-5">
    <RouterLink v-if="auth.isScorer" to="/new" class="btn-primary w-full py-4 text-lg shadow-md">+ New match</RouterLink>

    <template v-if="loading">
      <div class="grid grid-cols-2 gap-3">
        <div v-for="i in 2" :key="i" class="card overflow-hidden">
          <div class="skel h-7 w-full !rounded-none" />
          <div class="flex items-center gap-2 p-3">
            <div class="skel h-9 w-9 shrink-0 !rounded-full" />
            <div class="flex-1 space-y-1.5"><div class="skel h-4 w-3/4" /><div class="skel h-3 w-1/2" /></div>
          </div>
        </div>
      </div>
      <div class="skel h-5 w-28" />
      <SkelMatchCard :count="3" />
    </template>

    <p v-if="offline" class="rounded-xl bg-yellow/30 px-4 py-2 text-sm font-semibold">
      You're offline. Showing what's saved on this phone.
    </p>

    <section v-if="live.length">
      <h2 class="mb-2 text-lg">Live now</h2>
      <div class="space-y-3"><MatchCard v-for="m in live" :key="m.id" :m="m" :local="m.local" /></div>
    </section>

    <section v-if="todays.length">
      <div class="mb-2 flex items-center justify-between">
        <h2 class="text-lg">Today</h2>
        <RouterLink :to="`/days/${today}`" class="text-sm font-bold text-teal">Day summary ›</RouterLink>
      </div>
      <div class="space-y-3"><MatchCard v-for="m in todays" :key="m.id" :m="m" :local="m.local" /></div>
    </section>

    <section v-if="orange || purple" class="grid grid-cols-2 gap-3">
      <RouterLink v-if="orange" to="/stats" class="card overflow-hidden">
        <div class="bg-[#f28c28] px-3 py-1.5 text-xs font-black tracking-wider text-white">ORANGE CAP</div>
        <div class="flex items-center gap-2 p-3">
          <Avatar :pid="orange.player.id" :size="36" />
          <div class="min-w-0">
            <div class="truncate font-bold">{{ orange.player.nickname || orange.player.name }}</div>
            <div class="text-sm text-muted">{{ orange.value }} runs</div>
          </div>
        </div>
      </RouterLink>
      <RouterLink v-if="purple" to="/stats" class="card overflow-hidden">
        <div class="bg-[#7b3fb5] px-3 py-1.5 text-xs font-black tracking-wider text-white">PURPLE CAP</div>
        <div class="flex items-center gap-2 p-3">
          <Avatar :pid="purple.player.id" :size="36" />
          <div class="min-w-0">
            <div class="truncate font-bold">{{ purple.player.nickname || purple.player.name }}</div>
            <div class="text-sm text-muted">{{ purple.value }} wickets</div>
          </div>
        </div>
      </RouterLink>
    </section>

    <section v-if="recent.length">
      <div class="mb-2 flex items-center justify-between">
        <h2 class="text-lg">Recent matches</h2>
        <RouterLink to="/matches" class="text-sm font-bold text-teal">All ›</RouterLink>
      </div>
      <div class="space-y-3">
        <div v-for="m in recent" :key="m.id">
          <div class="mb-1 text-xs font-semibold text-muted">{{ prettyDate(m.date) }}</div>
          <MatchCard :m="m" :local="m.local" />
        </div>
      </div>
    </section>

    <div v-if="!loading && !matches.length" class="card p-8 text-center">
      <div class="text-4xl">🏏</div>
      <p class="mt-2 font-bold">No matches yet</p>
      <p class="text-sm text-muted">{{ auth.isScorer ? 'Tap New match when the teams are ready.' : 'Check back on match day.' }}</p>
    </div>
  </div>
</template>
