<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Sheet from './Sheet.vue'
import Avatar from './Avatar.vue'
import { useData } from '@/stores/data'
import { BOWL_STYLES, ROLES, type Player } from '@/lib/types'
import { uid } from '@/lib/util'
import PhotoCropper from './PhotoCropper.vue'

// Add or edit a player. `lockedStyle` stops batting hand / bowling style
// changes for a player who is in a live match.
const props = defineProps<{ open: boolean; player?: Player | null; lockedStyle?: boolean; presetName?: string }>()
const emit = defineEmits<{ close: []; saved: [Player] }>()
const data = useData()

const form = ref<Player>(blank())
const photo = ref<Blob | null>(null)
const busy = ref(false)

function blank(): Player {
  return { id: uid(), name: '', nickname: '', role: 'allrounder', batHand: 'R', bowlStyle: 'Medium pace', photoUrl: null, active: true }
}

watch(
  () => props.open,
  (o) => {
    if (!o) return
    form.value = props.player ? { ...props.player } : { ...blank(), name: props.presetName ?? '' }
    photo.value = null
  },
)

const isNew = computed(() => !props.player)
const similar = computed(() => {
  const n = form.value.name.trim().toLowerCase()
  if (!isNew.value || n.length < 3) return []
  return data.players.filter((p) => p.name.toLowerCase().includes(n) || n.includes(p.name.toLowerCase()))
})

// picking a file opens the cropper; the cropped square is what gets uploaded
const cropFile = ref<File | null>(null)
function pick(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  if (f) cropFile.value = f
  input.value = '' // allow picking the same file again
}
function cropped(blob: Blob) {
  photo.value = blob
  cropFile.value = null
}
const preview = computed(() => (photo.value ? URL.createObjectURL(photo.value) : null))

async function save() {
  if (!form.value.name.trim()) return
  busy.value = true
  const p = { ...form.value, name: form.value.name.trim(), nickname: form.value.nickname?.trim() || null }
  await data.savePlayer(p)
  if (photo.value) await data.savePhoto(p.id, photo.value)
  busy.value = false
  emit('saved', p)
  emit('close')
}
</script>

<template>
  <Sheet :open="open" :title="isNew ? 'New player' : 'Edit player'" @close="emit('close')">
    <form class="space-y-4" @submit.prevent="save">
      <div class="flex items-center gap-4">
        <img v-if="preview" :src="preview" class="h-16 w-16 rounded-full object-cover" alt="" />
        <Avatar v-else :pid="player?.id" :name="form.name || '?'" :size="64" zoomable />
        <label class="btn-ghost btn-sm cursor-pointer">
          {{ preview || form.photoUrl ? 'Change photo' : 'Add photo' }}
          <input type="file" accept="image/*" class="hidden" @change="pick" />
        </label>
      </div>
      <div>
        <label class="label">Name</label>
        <input v-model="form.name" class="input" required autofocus placeholder="Full name" />
        <p v-if="similar.length" class="mt-1 text-sm font-semibold text-red">
          Already in the pool: {{ similar.map((p) => p.name).join(', ') }}. Check before adding a duplicate.
        </p>
      </div>
      <div>
        <label class="label">Nickname (optional)</label>
        <input v-model="form.nickname" class="input" placeholder="Shown on the scoring screen" />
      </div>
      <div>
        <label class="label">Role</label>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="(label, key) in ROLES"
            :key="key"
            type="button"
            class="rounded-xl border px-3 py-2.5 text-sm font-semibold"
            :class="form.role === key ? 'border-teal bg-teal/10 text-teal' : 'border-line bg-white'"
            @click="form.role = key"
          >
            {{ label }}
          </button>
        </div>
      </div>
      <div :class="{ 'opacity-50': lockedStyle }">
        <label class="label">Batting hand</label>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="h in ['R', 'L'] as const"
            :key="h"
            type="button"
            :disabled="lockedStyle"
            class="rounded-xl border px-3 py-2.5 text-sm font-semibold"
            :class="form.batHand === h ? 'border-teal bg-teal/10 text-teal' : 'border-line bg-white'"
            @click="form.batHand = h"
          >
            {{ h === 'R' ? 'Right-hand bat' : 'Left-hand bat' }}
          </button>
        </div>
        <label class="label mt-3">Bowling style</label>
        <select v-model="form.bowlStyle" class="input" :disabled="lockedStyle">
          <option v-for="s in BOWL_STYLES" :key="s">{{ s }}</option>
        </select>
        <p v-if="lockedStyle" class="mt-1 text-xs text-muted">Can't change during a live match.</p>
      </div>
      <label v-if="!isNew" class="flex items-center gap-3 text-sm font-semibold">
        <input v-model="form.active" type="checkbox" class="h-5 w-5 accent-teal" />
        Active (untick for people who have left)
      </label>
      <button class="btn-primary w-full" :disabled="busy || !form.name.trim()">Save player</button>
    </form>
  </Sheet>
  <PhotoCropper :file="cropFile" @done="cropped" @cancel="cropFile = null" />
</template>
