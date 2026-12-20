<script setup lang="ts">
import { computed, ref } from 'vue'
import PickList from './PickList.vue'

// Choose the two opening batters (striker first) and the opening bowler.
const props = defineProps<{
  batting: string[]
  bowling: string[]
  battingName: string
  bowlingName: string
  avoidBowler?: string | null
  submitLabel?: string
}>()
const emit = defineEmits<{ done: [{ striker: string; nonStriker: string; bowler: string }] }>()

const striker = ref<string | null>(null)
const nonStriker = ref<string | null>(null)
const bowler = ref<string | null>(null)

function pickBat(pid: string) {
  if (striker.value === pid) striker.value = null
  else if (nonStriker.value === pid) nonStriker.value = null
  else if (!striker.value) striker.value = pid
  else if (!nonStriker.value) nonStriker.value = pid
  else nonStriker.value = pid
}

const batNotes = computed(() => {
  const n: Record<string, string> = {}
  if (striker.value) n[striker.value] = 'Striker'
  if (nonStriker.value) n[nonStriker.value] = 'Non-striker'
  return n
})
const bowlNotes = computed(() => (props.avoidBowler ? { [props.avoidBowler]: 'Bowled last over' } : {}))
const ready = computed(() => striker.value && nonStriker.value && bowler.value)

function swap() {
  ;[striker.value, nonStriker.value] = [nonStriker.value, striker.value]
}
</script>

<template>
  <div class="space-y-5">
    <section>
      <div class="mb-2 flex items-center justify-between">
        <h3 class="font-bold">Openers · {{ battingName }}</h3>
        <button v-if="striker && nonStriker" type="button" class="text-sm font-bold text-teal" @click="swap">
          Swap strike
        </button>
      </div>
      <p class="mb-2 text-sm text-muted">Tap the striker first, then the non-striker.</p>
      <PickList :pids="batting" :selected="[striker, nonStriker].filter(Boolean) as string[]" :notes="batNotes" @pick="pickBat" />
    </section>
    <section>
      <h3 class="mb-2 font-bold">Opening bowler · {{ bowlingName }}</h3>
      <PickList :pids="bowling" :selected="bowler" :notes="bowlNotes" @pick="(p) => (bowler = p)" />
    </section>
    <button
      class="btn-primary w-full text-lg"
      :disabled="!ready"
      @click="emit('done', { striker: striker!, nonStriker: nonStriker!, bowler: bowler! })"
    >
      {{ submitLabel ?? 'Start' }}
    </button>
  </div>
</template>
