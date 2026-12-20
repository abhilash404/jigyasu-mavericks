<script setup lang="ts">
// A card with a title bar and a big shimmering area (charts, tables, summaries).
withDefaults(defineProps<{ height?: number; title?: boolean }>(), { height: 160, title: true })
</script>

<template>
  <div class="card p-4" aria-busy="true" aria-label="Loading">
    <div v-if="title" class="skel mb-3 h-5 w-32" />
    <div class="skel w-full !rounded-xl" :style="{ height: `${height}px` }" />
  </div>
</template>
