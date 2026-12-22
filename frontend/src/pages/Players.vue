<script setup lang="ts">
import { computed, ref } from 'vue'
import Avatar from '@/components/Avatar.vue'
import PlayerForm from '@/components/PlayerForm.vue'
import SkelRows from '@/components/skeleton/SkelRows.vue'
import { useData } from '@/stores/data'
import { useAuth } from '@/stores/auth'
import { ROLES } from '@/lib/types'

const data = useData()
const auth = useAuth()
const q = ref('')
const showForm = ref(false)
const showInactive = ref(false)

const list = computed(() => {
  const term = q.value.trim().toLowerCase()
  return data.players
    .filter((p) => showInactive.value || p.active)
    .filter((p) => !term || p.name.toLowerCase().includes(term) || (p.nickname ?? '').toLowerCase().includes(term))
    .sort((a, b) => a.name.localeCompare(b.name))
})
</script>

<template>
  <div>
    <div class="mb-4 flex items-end justify-between">
      <div>
        <span class="chip">Company pool</span>
        <h1 class="mt-2 text-2xl">Players</h1>
      </div>
      <button v-if="auth.isScorer" class="btn-primary btn-sm" @click="showForm = true">+ Add player</button>
    </div>
    <input v-model="q" class="input mb-3" placeholder="Search players" />
    <SkelRows v-if="!data.fetched && !data.players.length" :count="8" :avatar="44" :value="false" />
    <div v-else-if="!list.length" class="card p-6 text-center text-muted">
      {{ data.players.length ? 'No one matches that search.' : 'No players yet.' }}
    </div>
    <div class="card divide-y divide-line">
      <RouterLink v-for="p in list" :key="p.id" :to="`/players/${p.id}`" class="flex items-center gap-3 px-4 py-3">
        <Avatar :pid="p.id" :size="44" zoomable />
        <div class="min-w-0">
          <div class="truncate font-bold">
            {{ p.name }} <span v-if="p.nickname" class="font-normal text-muted">({{ p.nickname }})</span>
          </div>
          <div class="text-sm text-muted">
            {{ ROLES[p.role] ?? p.role }} · {{ p.batHand === 'L' ? 'Left' : 'Right' }}-hand bat
            <span v-if="!p.active" class="ml-1 text-red">· inactive</span>
          </div>
        </div>
        <span class="ml-auto text-muted">›</span>
      </RouterLink>
    </div>
    <label v-if="auth.isScorer" class="mt-4 flex items-center gap-2 text-sm text-muted">
      <input v-model="showInactive" type="checkbox" class="accent-teal" /> Show inactive players
    </label>
    <PlayerForm :open="showForm" @close="showForm = false" />
  </div>
</template>
