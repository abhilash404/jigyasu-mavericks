<script setup lang="ts">
// Full-screen view of a profile photo. Tap anywhere (or press Esc) to close.
import { onMounted, onUnmounted } from 'vue'

defineProps<{ src: string; name: string }>()
const emit = defineEmits<{ close: [] }>()
const onKey = (e: KeyboardEvent) => e.key === 'Escape' && emit('close')
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-ink/90 p-6"
      role="dialog"
      :aria-label="`Photo of ${name}`"
      @click="emit('close')"
    >
      <img :src="src" :alt="name" class="max-h-[75dvh] max-w-full rounded-2xl object-contain shadow-2xl" />
      <div class="mt-4 text-lg font-bold text-white">{{ name }}</div>
      <div class="text-sm text-white/60">Tap anywhere to close</div>
    </div>
  </Teleport>
</template>
