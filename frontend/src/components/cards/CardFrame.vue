<script setup lang="ts">
// Shared Jigyasu look for every share card. Sizes are in real pixels (1080 wide).
defineProps<{ label: string; sub?: string; dark?: boolean }>()
</script>

<template>
  <div
    class="relative flex h-full w-full flex-col overflow-hidden font-sans"
    :class="dark ? 'bg-ink text-white' : 'bg-page text-blue'"
  >
    <div class="absolute -top-40 -right-40 h-[520px] w-[520px] rounded-full bg-red/90" />
    <div class="absolute -bottom-52 -left-32 h-[460px] w-[460px] rounded-full bg-yellow/70" />
    <div class="relative flex items-center justify-between px-16 pt-14">
      <div class="rounded-[28px] bg-white px-7 py-4 shadow-lg">
        <img src="/logo.png" alt="" class="h-[64px]" />
      </div>
      <div class="text-right">
        <div class="rounded-full bg-white px-7 py-3 text-[26px] font-black tracking-[0.18em] text-teal uppercase shadow">{{ label }}</div>
        <div v-if="sub" class="mt-3 text-[26px] font-semibold" :class="dark ? 'text-white/80' : 'text-blue/70'">{{ sub }}</div>
      </div>
    </div>
    <div class="relative flex flex-1 flex-col px-16 py-10">
      <slot />
    </div>
    <div class="relative flex items-center justify-between px-16 pb-12 text-[24px] font-bold" :class="dark ? 'text-white/70' : 'text-blue/60'">
      <span>JIGYASU CRICKET</span>
      <span>Learning by doing · on the turf</span>
    </div>
  </div>
</template>
