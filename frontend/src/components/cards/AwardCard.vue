<script setup lang="ts">
import CardFrame from './CardFrame.vue'
import Avatar from '../Avatar.vue'

// "Orange Cap holder", "Player of the Day" and the like.
defineProps<{ award: string; pid: string; name: string; value: string; sub?: string; color?: string; square?: boolean }>()
</script>

<template>
  <CardFrame label="Award" :sub="sub" dark>
    <div class="flex flex-1 flex-col items-center justify-center text-center">
      <div class="rounded-full px-12 py-4 text-[44px] font-black tracking-[0.12em] text-white uppercase shadow-xl" :style="{ background: color ?? '#df5d57' }">
        {{ award }}
      </div>
      <Avatar class="mt-10 border-[12px] border-white shadow-2xl" :pid="pid" :size="square ? 300 : 380" />
      <div class="mt-8 text-[80px] leading-none font-black">{{ name }}</div>
      <div class="mt-4 text-[44px] font-bold text-yellow">{{ value }}</div>
    </div>
  </CardFrame>
</template>
