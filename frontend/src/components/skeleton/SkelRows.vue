<script setup lang="ts">
// Placeholder list rows: avatar circle, two text lines and a value on the right.
withDefaults(defineProps<{ count?: number; avatar?: number; value?: boolean }>(), { count: 6, avatar: 40, value: true })
</script>

<template>
  <div class="card divide-y divide-line" aria-busy="true" aria-label="Loading">
    <div v-for="i in count" :key="i" class="flex items-center gap-3 px-4 py-3">
      <div v-if="avatar" class="skel shrink-0 !rounded-full" :style="{ width: `${avatar}px`, height: `${avatar}px` }" />
      <div class="flex-1 space-y-2">
        <div class="skel h-4" :style="{ width: `${45 + ((i * 17) % 35)}%` }" />
        <div class="skel h-3 w-1/3" />
      </div>
      <div v-if="value" class="skel h-5 w-12" />
    </div>
  </div>
</template>
