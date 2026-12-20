<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import TabBar from '@/components/TabBar.vue'
import SyncBadge from '@/components/SyncBadge.vue'
import { useAuth } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const auth = useAuth()
const bare = computed(() => !!route.meta.bare)

function account() {
  if (auth.isScorer) router.push(auth.isAdmin ? '/admin' : '/')
  else {
    auth.chooseAgain()
    router.push('/welcome')
  }
}
</script>

<template>
  <div v-if="bare" class="min-h-dvh">
    <RouterView />
  </div>
  <div v-else class="min-h-dvh pb-24">
    <header class="sticky top-0 z-30 border-b border-line bg-page/95 backdrop-blur">
      <div class="mx-auto flex max-w-lg items-center gap-3 px-4 py-2.5">
        <RouterLink to="/" class="flex items-center gap-2">
          <img src="/logo.png" alt="Jigyasu" class="h-7" />
          <span class="text-sm font-extrabold tracking-wide text-teal">CRICKET</span>
        </RouterLink>
        <div class="ml-auto flex items-center gap-2">
          <SyncBadge v-if="auth.isScorer" />
          <button class="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold" @click="account">
            {{ auth.isAdmin ? 'Admin' : auth.isScorer ? auth.user?.name : 'Scorer login' }}
          </button>
        </div>
      </div>
      <div
        v-if="auth.sessionExpired && auth.isScorer"
        class="bg-red px-4 py-2 text-center text-sm font-semibold text-white"
      >
        Your login has expired.
        <button class="underline" @click="auth.chooseAgain(); router.push('/welcome')">Log in again</button>
      </div>
    </header>
    <main class="mx-auto max-w-lg px-4 py-4">
      <RouterView />
    </main>
    <TabBar />
  </div>
</template>
