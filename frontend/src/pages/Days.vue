<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { cachedApi } from '@/lib/api'
import { prettyDate } from '@/lib/util'
import SkelRows from '@/components/skeleton/SkelRows.vue'

const days = ref<{ date: string; matches: number; completed: number; live: number }[]>([])
const loading = ref(true)
const offline = ref(false)
onMounted(async () => {
  try {
    await cachedApi<typeof days.value>('/days', (d) => {
      days.value = d
      loading.value = false
    })
  } catch {
    offline.value = true
  }
  loading.value = false
})
</script>

<template>
  <div>
    <span class="chip">Match days</span>
    <h1 class="mt-2 mb-4 text-2xl">Days</h1>
    <SkelRows v-if="loading" :count="5" :avatar="56" :value="false" />
    <p v-else-if="offline" class="card p-6 text-center text-muted">You're offline.</p>
    <p v-else-if="!days.length" class="card p-6 text-center text-muted">No match days yet.</p>
    <div class="space-y-3">
      <RouterLink v-for="d in days" :key="d.date" :to="`/days/${d.date}`" class="card flex items-center gap-4 p-4">
        <div class="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-red text-white">
          <div class="text-center leading-none">
            <div class="text-xl font-black">{{ d.date.slice(8) }}</div>
            <div class="text-[10px] font-bold uppercase">{{ prettyDate(d.date).split(' ')[2] }}</div>
          </div>
        </div>
        <div>
          <div class="font-bold">{{ prettyDate(d.date) }}</div>
          <div class="text-sm text-muted">
            {{ d.matches }} match{{ d.matches === 1 ? '' : 'es' }}
            <span v-if="d.live" class="font-bold text-red"> · {{ d.live }} in progress</span>
          </div>
        </div>
        <span class="ml-auto text-muted">›</span>
      </RouterLink>
    </div>
  </div>
</template>
