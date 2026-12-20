<script setup lang="ts">
const tabs = [
  { to: '/', label: 'Home', icon: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' },
  { to: '/matches', label: 'Matches', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 4.5c2 3 2 12 0 15M15 4.5c-2 3-2 12 0 15' },
  { to: '/players', label: 'Players', icon: 'M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21c0-4 4-6 8-6s8 2 8 6' },
  { to: '/stats', label: 'Stats', icon: 'M5 20V10M12 20V4M19 20v-7' },
  { to: '/days', label: 'Days', icon: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4' },
]
</script>

<template>
  <nav class="fixed bottom-0 inset-x-0 z-40 border-t border-line bg-white/95 backdrop-blur safe-bottom">
    <div class="mx-auto flex max-w-lg">
      <RouterLink
        v-for="t in tabs"
        :key="t.to"
        :to="t.to"
        class="flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-muted"
        exact-active-class="!text-red"
        :class="{ '!text-red': t.to !== '/' && $route.path.startsWith(t.to) }"
      >
        <svg viewBox="0 0 24 24" class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path :d="t.icon" />
        </svg>
        {{ t.label }}
      </RouterLink>
    </div>
  </nav>
</template>
