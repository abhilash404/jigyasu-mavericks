<script setup lang="ts">
import { computed } from 'vue'
import { useSync } from '@/stores/sync'

const sync = useSync()
const view = computed(() => {
  if (sync.status === 'offline')
    return { text: sync.pending ? `Offline · ${sync.pending} to send` : 'Offline', cls: 'bg-yellow/30 text-ink' }
  if (sync.status === 'error') return { text: 'Sync problem', cls: 'bg-red/15 text-red' }
  if (sync.status === 'syncing' || sync.pending) return { text: 'Syncing…', cls: 'bg-teal/10 text-teal' }
  return { text: 'Synced', cls: 'bg-green/10 text-green' }
})
</script>

<template>
  <button
    class="rounded-full px-3 py-1 text-xs font-bold"
    :class="view.cls"
    :title="sync.lastError"
    @click="sync.flush()"
  >
    <span class="mr-1 inline-block h-2 w-2 rounded-full bg-current align-middle" />{{ view.text }}
  </button>
</template>
