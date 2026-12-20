<script setup lang="ts">
import Avatar from './Avatar.vue'
import { useData } from '@/stores/data'

// A list of big player buttons. Used by every "pick a player" popup.
defineProps<{
  pids: string[]
  selected?: string | string[] | null
  disabled?: string[]
  notes?: Record<string, string>
  cols?: 1 | 2
}>()
const emit = defineEmits<{ pick: [string] }>()
const data = useData()
const isSel = (sel: string | string[] | null | undefined, pid: string) =>
  Array.isArray(sel) ? sel.includes(pid) : sel === pid
</script>

<template>
  <div class="grid gap-2" :class="cols === 1 ? 'grid-cols-1' : 'grid-cols-2'">
    <button
      v-for="pid in pids"
      :key="pid"
      type="button"
      :disabled="disabled?.includes(pid)"
      class="flex min-h-14 items-center gap-2 rounded-xl border px-3 py-2 text-left transition disabled:opacity-35"
      :class="isSel(selected, pid) ? 'border-red bg-red/10 ring-2 ring-red/30' : 'border-line bg-white'"
      @click="emit('pick', pid)"
    >
      <Avatar :pid="pid" :size="34" />
      <span class="min-w-0">
        <span class="block truncate font-bold leading-tight">{{ data.short(pid) }}</span>
        <span v-if="notes?.[pid]" class="block truncate text-xs font-semibold text-red">{{ notes[pid] }}</span>
      </span>
    </button>
  </div>
</template>
