<script setup lang="ts">
// Bottom sheet used for every popup. Big, thumb-friendly.
withDefaults(defineProps<{ open: boolean; title?: string; dismissable?: boolean }>(), { dismissable: true })
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="open" class="fixed inset-0 z-50 flex items-end justify-center">
        <div class="absolute inset-0 bg-ink/50" @click="dismissable && emit('close')" />
        <div
          class="relative w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl bg-page px-4 pt-3 pb-6 safe-bottom shadow-2xl"
        >
          <div class="mx-auto mb-3 h-1.5 w-12 rounded-full bg-line" />
          <div v-if="title" class="mb-3 flex items-center justify-between gap-2">
            <h2 class="text-xl">{{ title }}</h2>
            <button
              v-if="dismissable"
              class="rounded-full px-3 py-1 text-sm font-semibold text-muted"
              @click="emit('close')"
            >
              Close
            </button>
          </div>
          <slot />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sheet-enter-active,
.sheet-leave-active {
  transition: opacity 0.18s ease;
}
.sheet-enter-active > div:last-child,
.sheet-leave-active > div:last-child {
  transition: transform 0.22s ease;
}
.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}
.sheet-enter-from > div:last-child,
.sheet-leave-to > div:last-child {
  transform: translateY(40px);
}
</style>
