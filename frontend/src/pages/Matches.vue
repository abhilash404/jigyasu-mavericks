<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import MatchCard from '@/components/MatchCard.vue'
import SkelMatchCard from '@/components/skeleton/SkelMatchCard.vue'
import { listMatches } from '@/lib/matches'
import { prettyDate } from '@/lib/util'
import type { MatchBrief } from '@/lib/types'

const matches = ref<(MatchBrief & { local?: boolean })[]>([])
const loading = ref(true)
onMounted(async () => {
  matches.value = (
    await listMatches('?limit=300', (early) => {
      matches.value = early.items
      loading.value = false
    })
  ).items
  loading.value = false
})
const byDay = computed(() => {
  const groups: { date: string; items: typeof matches.value }[] = []
  for (const m of matches.value) {
    let g = groups.find((x) => x.date === m.date)
    if (!g) groups.push((g = { date: m.date, items: [] }))
    g.items.push(m)
  }
  return groups
})
</script>

<template>
  <div>
    <span class="chip">All games</span>
    <h1 class="mt-2 mb-4 text-2xl">Matches</h1>
    <div v-if="loading" class="space-y-2"><div class="skel h-5 w-40" /><SkelMatchCard :count="4" /></div>
    <p v-else-if="!matches.length" class="card p-6 text-center text-muted">No matches yet.</p>
    <section v-for="g in byDay" :key="g.date" class="mb-6">
      <div class="mb-2 flex items-center justify-between">
        <h2 class="text-base">{{ prettyDate(g.date) }}</h2>
        <RouterLink :to="`/days/${g.date}`" class="text-sm font-bold text-teal">Day summary ›</RouterLink>
      </div>
      <div class="space-y-3"><MatchCard v-for="m in g.items" :key="m.id" :m="m" :local="m.local" /></div>
    </section>
  </div>
</template>
