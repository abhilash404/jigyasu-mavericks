<script setup lang="ts">
// Placeholder with the same shape as MatchCard.
withDefaults(defineProps<{ count?: number }>(), { count: 2 })
</script>

<template>
  <div class="space-y-3" aria-busy="true" aria-label="Loading">
    <div v-for="i in count" :key="i" class="card p-4">
      <div class="skel mb-3 h-5 w-20 !rounded-full" />
      <div class="flex items-center justify-between py-1">
        <div class="skel h-4 w-24" />
        <div class="skel h-5 w-16" />
      </div>
      <div class="flex items-center justify-between py-1">
        <div class="skel h-4 w-20" />
        <div class="skel h-5 w-16" />
      </div>
      <div class="skel mt-3 h-4 w-40" />
    </div>
  </div>
</template>
