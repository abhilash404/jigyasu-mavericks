<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/stores/auth'
import { useData } from '@/stores/data'

const auth = useAuth()
const router = useRouter()
const route = useRoute()
const showLogin = ref(false)
const username = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)

function next() {
  router.replace((route.query.next as string) || '/')
}

function view() {
  auth.view()
  next()
}

async function login() {
  error.value = ''
  busy.value = true
  try {
    await auth.login(username.value.trim(), password.value)
    useData().refresh()
    next()
  } catch (e: any) {
    error.value = e?.message === 'No connection' ? 'No connection. You need signal to log in the first time.' : e?.message || 'Login failed'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-sm flex-col px-6 py-10">
    <img src="/logo.png" alt="Jigyasu" class="h-12 self-start" />
    <div class="mt-10">
      <span class="chip">Turf cricket</span>
      <h1 class="mt-3 text-4xl leading-tight font-black">Jigyasu<br />Cricket</h1>
      <p class="mt-2 text-muted">Live scores, scorecards and bragging rights from every Saturday on the turf.</p>
    </div>

    <div class="mt-auto space-y-3 pt-10">
      <template v-if="!showLogin">
        <button class="btn-primary w-full text-lg" @click="view">View matches</button>
        <button class="btn-ghost w-full" @click="showLogin = true">I'm a scorer · Log in</button>
      </template>
      <form v-else class="card space-y-3 p-4" @submit.prevent="login">
        <h2 class="text-lg">Scorer login</h2>
        <div>
          <label class="label" for="u">Username</label>
          <input id="u" v-model="username" class="input" autocomplete="username" autocapitalize="none" required />
        </div>
        <div>
          <label class="label" for="p">Password</label>
          <input id="p" v-model="password" type="password" class="input" autocomplete="current-password" required />
        </div>
        <p v-if="error" class="text-sm font-semibold text-red">{{ error }}</p>
        <button class="btn-primary w-full" :disabled="busy">{{ busy ? 'Logging in…' : 'Log in' }}</button>
        <button type="button" class="w-full py-2 text-sm font-semibold text-muted" @click="showLogin = false">Back</button>
      </form>
    </div>
  </div>
</template>
