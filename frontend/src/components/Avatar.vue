<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useData } from '@/stores/data'
import { initials } from '@/lib/util'
import { apiUrl } from '@/lib/api'
import PhotoViewer from './PhotoViewer.vue'

defineOptions({ inheritAttrs: false })

// zoomable: tapping a photo opens it full screen
const props = withDefaults(defineProps<{ pid?: string | null; name?: string; size?: number; zoomable?: boolean }>(), {
  size: 40,
  zoomable: false,
})
const data = useData()
const player = computed(() => (props.pid ? data.byId.get(props.pid) : undefined))
const label = computed(() => props.name ?? player.value?.name ?? '?')
const failed = ref(false)
const viewing = ref(false)
function open(e: MouseEvent) {
  if (!props.zoomable) return
  // avatars often sit inside links: show the photo instead of following the link
  e.preventDefault()
  e.stopPropagation()
  viewing.value = true
}
watch(() => player.value?.photoUrl, () => (failed.value = false))
const src = computed(() => {
  const u = player.value?.photoUrl
  if (!u || failed.value) return null
  return u.startsWith('blob:') ? u : apiUrl(u)
})
// stable colour per player
const palette = ['#df5d57', '#007598', '#342d6f', '#e9a21b', '#1f8a5b', '#8a4fb3']
const bg = computed(() => {
  let h = 0
  for (const c of props.pid ?? label.value) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return palette[h % palette.length]
})
</script>

<template>
  <img
    v-if="src"
    v-bind="$attrs"
    :src="src"
    :alt="label"
    @error="failed = true"
    @click="open"
    class="shrink-0 rounded-full object-cover bg-beige"
    :class="{ 'cursor-zoom-in': zoomable }"
    :style="{ width: `${size}px`, height: `${size}px` }"
  />
  <div
    v-else
    v-bind="$attrs"
    class="shrink-0 rounded-full grid place-items-center font-bold text-white"
    :style="{ width: `${size}px`, height: `${size}px`, background: bg, fontSize: `${size * 0.38}px` }"
  >
    {{ initials(label) }}
  </div>
  <PhotoViewer v-if="viewing && src" :src="src" :name="label" @close="viewing = false" />
</template>
