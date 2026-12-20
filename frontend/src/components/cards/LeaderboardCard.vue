<script setup lang="ts">
import CardFrame from './CardFrame.vue'
import Avatar from '../Avatar.vue'

// Top 5 for one stat.
defineProps<{ title: string; sub?: string; rows: { pid: string; name: string; value: string }[]; square?: boolean }>()
</script>

<template>
  <CardFrame label="Leaderboard" :sub="sub">
    <div class="text-[72px] leading-none font-black">{{ title }}</div>
    <div class="mt-8 space-y-4">
      <div
        v-for="(r, i) in rows.slice(0, square ? 4 : 5)"
        :key="r.pid"
        class="flex items-center gap-6 rounded-[28px] px-8 py-5 shadow-lg"
        :class="i === 0 ? 'bg-ink text-white' : 'bg-white'"
      >
        <span class="w-14 text-[48px] font-black" :class="i === 0 ? 'text-yellow' : 'text-red'">{{ i + 1 }}</span>
        <Avatar :pid="r.pid" :size="i === 0 ? 110 : 84" />
        <span class="text-[42px] font-black">{{ r.name }}</span>
        <span class="ml-auto text-[38px] font-black">{{ r.value }}</span>
      </div>
    </div>
  </CardFrame>
</template>
