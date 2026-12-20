<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import TabBar from '@/components/TabBar.vue'
import SyncBadge from '@/components/SyncBadge.vue'
import Sheet from '@/components/Sheet.vue'
import { useAuth } from '@/stores/auth'
import { useSync } from '@/stores/sync'

const route = useRoute()
const router = useRouter()
const auth = useAuth()
const bare = computed(() => !!route.meta.bare)
const sync = useSync()
async function logout() {
  accountOpen.value = false
  await auth.logout()
  router.replace('/welcome')
}

const accountOpen = ref(false)
function account() {
  if (auth.isAdmin) router.push('/admin')
  else if (auth.isScorer) accountOpen.value = true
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
    <Sheet :open="accountOpen" :title="auth.user?.name" @close="accountOpen = false">
      <p class="text-sm text-muted">Logged in as a scorer.</p>
      <p v-if="sync.pending" class="mt-2 text-sm font-semibold text-red">
        {{ sync.pending }} change(s) haven't uploaded yet. Get signal before logging out.
      </p>
      <button class="btn-ghost mt-4 w-full" @click="logout">Log out</button>
    </Sheet>
  </div>
</template>
