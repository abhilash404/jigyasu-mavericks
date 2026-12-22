<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Side } from '@/engine'

// A coin you can actually toss. One team calls Heads or Tails, the coin flips,
// and the winner is reported to the parent.
const props = defineProps<{ nameA: string; nameB: string }>()
const emit = defineEmits<{ result: [Side] }>()

const caller = ref<Side>('A')
const call = ref<'heads' | 'tails'>('heads')
const flipping = ref(false)
const landed = ref<'heads' | 'tails' | null>(null)
const rotation = ref(0) // degrees around the X axis, keeps growing so each flip spins forward
const FLIP_MS = 1900

const callerName = computed(() => (caller.value === 'A' ? props.nameA : props.nameB))
const winner = computed<Side | null>(() => {
  if (!landed.value) return null
  return landed.value === call.value ? caller.value : caller.value === 'A' ? 'B' : 'A'
})
const winnerName = computed(() => (winner.value === 'A' ? props.nameA : props.nameB))

function fairCoin(): 'heads' | 'tails' {
  const b = new Uint8Array(1)
  crypto.getRandomValues(b)
  return b[0] % 2 === 0 ? 'heads' : 'tails'
}

function toss() {
  if (flipping.value) return
  const result = fairCoin()
  landed.value = null
  flipping.value = true
  // spin 6-8 full turns, then land with the right face up (tails = upside down)
  const turns = 6 + Math.floor(Math.random() * 3)
  const base = Math.ceil(rotation.value / 360) * 360
  rotation.value = base + turns * 360 + (result === 'tails' ? 180 : 0)
  setTimeout(() => {
    flipping.value = false
    landed.value = result
    if (winner.value) emit('result', winner.value)
  }, FLIP_MS)
}
</script>

<template>
  <div class="card p-4">
    <h3 class="font-bold">Toss the coin</h3>
    <div class="mt-3 grid grid-cols-2 gap-2 text-sm">
      <div>
        <div class="label">Calling</div>
        <div class="grid grid-cols-1 gap-1.5">
          <button
            v-for="s in ['A', 'B'] as Side[]"
            :key="s"
            type="button"
            class="truncate rounded-xl border px-3 py-2 font-bold"
            :class="caller === s ? 'border-teal bg-teal/10 text-teal' : 'border-line bg-white'"
            :disabled="flipping"
            @click="caller = s"
          >
            {{ s === 'A' ? nameA : nameB }}
          </button>
        </div>
      </div>
      <div>
        <div class="label">Their call</div>
        <div class="grid grid-cols-1 gap-1.5">
          <button
            v-for="c in ['heads', 'tails'] as const"
            :key="c"
            type="button"
            class="rounded-xl border px-3 py-2 font-bold capitalize"
            :class="call === c ? 'border-teal bg-teal/10 text-teal' : 'border-line bg-white'"
            :disabled="flipping"
            @click="call = c"
          >
            {{ c }}
          </button>
        </div>
      </div>
    </div>

    <div class="coin-stage my-5 flex h-40 items-end justify-center">
      <div class="coin-jump" :class="{ jumping: flipping }">
        <div class="coin" :style="{ transform: `rotateX(${rotation}deg)`, transitionDuration: `${FLIP_MS}ms` }">
          <div class="face heads">
            <span class="text-[11px] font-black tracking-[0.2em]">HEADS</span>
            <img src="/icon.svg" alt="" class="mt-1 h-10 w-10" />
          </div>
          <div class="face tails">
            <span class="text-4xl font-black">J</span>
            <span class="text-[11px] font-black tracking-[0.2em]">TAILS</span>
          </div>
        </div>
      </div>
    </div>

    <p class="mb-3 min-h-16 text-center leading-snug font-bold" aria-live="polite">
      <template v-if="flipping">In the air…</template>
      <template v-else-if="landed">
        <span class="text-2xl font-black capitalize text-red">{{ landed }}!</span><br />
        <span>{{ winnerName }} won the toss</span>
      </template>
      <template v-else><span class="text-muted">{{ callerName }} calls {{ call }}</span></template>
    </p>
    <button type="button" class="btn-primary w-full" :disabled="flipping" @click="toss">
      {{ landed ? 'Toss again' : 'Toss the coin' }}
    </button>
  </div>
</template>

<style scoped>
.coin-stage {
  perspective: 700px;
}
.coin-jump.jumping {
  animation: jump 1.9s cubic-bezier(0.3, 0, 0.4, 1);
}
@keyframes jump {
  0% {
    transform: translateY(0) scale(1);
  }
  45% {
    transform: translateY(-110px) scale(1.15);
  }
  85% {
    transform: translateY(0) scale(1);
  }
  92% {
    transform: translateY(-10px);
  }
  100% {
    transform: translateY(0);
  }
}
.coin {
  position: relative;
  width: 112px;
  height: 112px;
  transform-style: preserve-3d;
  transition-property: transform;
  transition-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1);
}
.face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  backface-visibility: hidden;
  border: 6px solid #e9a21b;
  box-shadow: inset 0 0 0 3px #fff3, 0 6px 14px #14103133;
}
.heads {
  background: radial-gradient(circle at 35% 30%, #ffe29a, #fdc24b 55%, #e9a21b);
  color: #342d6f;
}
.tails {
  background: radial-gradient(circle at 35% 30%, #ffe29a, #fdc24b 55%, #e9a21b);
  color: #df5d57;
  transform: rotateX(180deg);
}
@media (prefers-reduced-motion: reduce) {
  .coin-jump.jumping {
    animation: none;
  }
}
</style>
