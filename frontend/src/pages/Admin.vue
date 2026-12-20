<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Sheet from '@/components/Sheet.vue'
import { api } from '@/lib/api'
import { downloadBlob } from '@/lib/share'
import { POINTS_LABELS, type PointsConfig } from '@/engine'
import { useAuth } from '@/stores/auth'
import { useData } from '@/stores/data'
import { useSync } from '@/stores/sync'
import type { User } from '@/lib/types'
import type { FullMatch } from '@/lib/matches'
import { prettyDate } from '@/lib/util'

const router = useRouter()
const auth = useAuth()
const data = useData()
const sync = useSync()

const users = ref<User[]>([])
const seasons = ref<{ id: number; name: string; active: boolean; startedAt: string; endedAt: string | null }[]>([])
const running = ref<FullMatch[]>([])
const points = ref<PointsConfig>({ ...data.settings.points })
const thresholds = ref({ ...data.settings.thresholds })
const defaultOvers = ref(data.settings.rules.overs)
const msg = ref('')
const error = ref('')

async function load() {
  error.value = ''
  try {
    const [u, s, settings, live] = await Promise.all([
      api<User[]>('/users'),
      api('/seasons'),
      api('/settings'),
      api<{ id: string }[]>('/matches?status=setup,live,break,tied&limit=50'),
    ])
    users.value = u
    seasons.value = s
    points.value = { ...settings.points }
    thresholds.value = { ...settings.thresholds }
    defaultOvers.value = settings.rules.overs
    running.value = await Promise.all(live.map((m) => api<FullMatch>(`/matches/${m.id}`)))
  } catch (e: any) {
    error.value = e?.message === 'No connection' ? 'Admin tools need a connection.' : e?.message
  }
}
onMounted(load)

function flash(text: string) {
  msg.value = text
  setTimeout(() => (msg.value = ''), 2500)
}
async function run(fn: () => Promise<unknown>, ok: string) {
  error.value = ''
  try {
    await fn()
    flash(ok)
    await load()
  } catch (e: any) {
    error.value = e?.message ?? 'Something went wrong'
  }
}

// ----- scorers -----
const showUser = ref(false)
const newUser = ref({ username: '', name: '', password: '', role: 'scorer' })
async function addUser() {
  await run(() => api('/users', { body: newUser.value }), `Added ${newUser.value.name}`)
  if (!error.value) {
    showUser.value = false
    newUser.value = { username: '', name: '', password: '', role: 'scorer' }
  }
}
const resetFor = ref<User | null>(null)
const newPassword = ref('')
async function resetPassword() {
  if (!resetFor.value) return
  await run(() => api(`/users/${resetFor.value!.id}`, { method: 'PATCH', body: { password: newPassword.value } }), 'Password changed')
  resetFor.value = null
  newPassword.value = ''
}
const toggleActive = (u: User) =>
  run(() => api(`/users/${u.id}`, { method: 'PATCH', body: { active: !u.active } }), u.active ? `${u.name} disabled` : `${u.name} enabled`)
const toggleRole = (u: User) =>
  run(
    () => api(`/users/${u.id}`, { method: 'PATCH', body: { role: u.role === 'admin' ? 'scorer' : 'admin' } }),
    'Role changed',
  )

// ----- seasons -----
const seasonName = ref('')
const confirmSeason = ref<null | 'start' | 'end'>(null)
async function startSeason() {
  await run(() => api('/seasons', { body: { name: seasonName.value.trim() } }), `Season "${seasonName.value}" started`)
  seasonName.value = ''
  confirmSeason.value = null
}
async function endSeason() {
  await run(() => api('/seasons/end', { method: 'POST' }), 'Season ended')
  confirmSeason.value = null
}

// ----- matches -----
async function takeOver(m: FullMatch) {
  await run(async () => {
    const full = await api<FullMatch>(`/matches/${m.id}/takeover`, { method: 'POST', body: {} })
    await sync.adoptMatch(full.doc)
  }, 'You are now the scorer of that match')
}
const deleting = ref<FullMatch | null>(null)
async function deleteMatch() {
  const m = deleting.value
  if (!m) return
  await run(async () => {
    await api(`/matches/${m.id}`, { method: 'DELETE' })
    await sync.forgetMatch(m.id)
  }, 'Match deleted')
  deleting.value = null
}

// ----- settings -----
async function saveSettings() {
  await run(async () => {
    await api('/settings/points', { method: 'PUT', body: points.value })
    await api('/settings/thresholds', { method: 'PUT', body: thresholds.value })
    await api('/settings/rules', { method: 'PUT', body: { overs: defaultOvers.value } })
    await data.refresh()
  }, 'Settings saved')
}

async function exportAll() {
  await run(async () => {
    const all = await api('/admin/export')
    const blob = new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' })
    downloadBlob(blob, `jigyasu-cricket-backup-${new Date().toISOString().slice(0, 10)}.json`)
  }, 'Backup downloaded')
}

async function logout() {
  await auth.logout()
  router.replace('/welcome')
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex items-end justify-between">
      <div>
        <span class="chip">Admin</span>
        <h1 class="mt-2 text-2xl">Hi {{ auth.user?.name }}</h1>
      </div>
      <button class="btn-ghost btn-sm" @click="logout">Log out</button>
    </div>
    <p v-if="msg" class="rounded-xl bg-green/10 px-4 py-2 font-semibold text-green">{{ msg }}</p>
    <p v-if="error" class="rounded-xl bg-red/10 px-4 py-2 font-semibold text-red">{{ error }}</p>

    <!-- matches in progress -->
    <section class="card p-4">
      <h2 class="text-lg">Matches in progress</h2>
      <p class="mb-3 text-sm text-muted">If a scorer's phone dies, take over here and carry on from the last ball that reached the server.</p>
      <p v-if="!running.length" class="text-sm text-muted">None right now.</p>
      <div v-for="m in running" :key="m.id" class="border-t border-line py-3">
        <div class="font-bold">{{ m.summary?.teams?.A?.name }} v {{ m.summary?.teams?.B?.name }}</div>
        <div class="text-sm text-muted">{{ prettyDate(m.date) }} · scored by {{ m.scorerName ?? 'nobody' }}</div>
        <div class="mt-2 flex gap-2">
          <button v-if="m.scorerId !== auth.user?.id" class="btn-primary btn-sm" @click="takeOver(m)">Take over</button>
          <RouterLink v-else :to="`/score/${m.id}`" class="btn-teal btn-sm">Open scorer</RouterLink>
          <button class="btn-ghost btn-sm text-red" @click="deleting = m">Delete</button>
        </div>
      </div>
    </section>

    <!-- seasons -->
    <section class="card p-4">
      <h2 class="text-lg">Seasons</h2>
      <p class="mb-3 text-sm text-muted">A season runs until you end it. Caps and leaderboards reset for the new season; all-time stats keep everything.</p>
      <div v-for="s in seasons" :key="s.id" class="flex items-center justify-between border-t border-line py-2 text-sm">
        <span class="font-bold">{{ s.name }}</span>
        <span :class="s.active ? 'font-bold text-green' : 'text-muted'">
          {{ s.active ? 'Running' : `Ended ${s.endedAt?.slice(0, 10)}` }}
        </span>
      </div>
      <div class="mt-3 flex gap-2">
        <input v-model="seasonName" class="input" placeholder="New season name, e.g. 2027 Spring" />
        <button class="btn-primary btn-sm shrink-0" :disabled="!seasonName.trim()" @click="confirmSeason = 'start'">Start</button>
      </div>
      <button v-if="seasons.some((s) => s.active)" class="btn-ghost btn-sm mt-2 w-full" @click="confirmSeason = 'end'">
        End the current season
      </button>
    </section>

    <!-- scorers -->
    <section class="card p-4">
      <div class="mb-2 flex items-center justify-between">
        <h2 class="text-lg">Scorer accounts</h2>
        <button class="btn-primary btn-sm" @click="showUser = true">+ Add</button>
      </div>
      <div v-for="u in users" :key="u.id" class="border-t border-line py-3">
        <div class="flex items-center justify-between">
          <div>
            <div class="font-bold" :class="{ 'text-muted line-through': !u.active }">{{ u.name }}</div>
            <div class="text-xs text-muted">@{{ u.username }} · {{ u.role }}</div>
          </div>
          <div v-if="u.id !== auth.user?.id" class="flex flex-wrap justify-end gap-1">
            <button class="rounded-full border border-line px-3 py-1 text-xs font-bold" @click="resetFor = u">Password</button>
            <button class="rounded-full border border-line px-3 py-1 text-xs font-bold" @click="toggleRole(u)">
              {{ u.role === 'admin' ? 'Make scorer' : 'Make admin' }}
            </button>
            <button class="rounded-full border border-line px-3 py-1 text-xs font-bold" @click="toggleActive(u)">
              {{ u.active ? 'Disable' : 'Enable' }}
            </button>
          </div>
          <button v-else class="rounded-full border border-line px-3 py-1 text-xs font-bold" @click="resetFor = u">Password</button>
        </div>
      </div>
    </section>

    <!-- settings -->
    <section class="card p-4">
      <h2 class="text-lg">Player of the Match points</h2>
      <p class="mb-3 text-sm text-muted">Changes apply to matches finished from now on. Finished matches keep the points they were awarded with.</p>
      <div class="space-y-2">
        <label v-for="(label, key) in POINTS_LABELS" :key="key" class="flex items-center justify-between gap-3 text-sm">
          <span>{{ label }}</span>
          <input v-model.number="points[key]" type="number" class="w-20 rounded-lg border border-line px-2 py-1.5 text-right font-bold" />
        </label>
      </div>
      <h2 class="mt-5 text-lg">Defaults</h2>
      <div class="mt-2 space-y-2 text-sm">
        <label class="flex items-center justify-between gap-3">
          <span>Default overs for a new match</span>
          <input v-model.number="defaultOvers" type="number" min="1" class="w-20 rounded-lg border border-line px-2 py-1.5 text-right font-bold" />
        </label>
        <label class="flex items-center justify-between gap-3">
          <span>Min balls faced for strike-rate board</span>
          <input v-model.number="thresholds.minBallsFaced" type="number" min="0" class="w-20 rounded-lg border border-line px-2 py-1.5 text-right font-bold" />
        </label>
        <label class="flex items-center justify-between gap-3">
          <span>Min balls bowled for economy board</span>
          <input v-model.number="thresholds.minBallsBowled" type="number" min="0" class="w-20 rounded-lg border border-line px-2 py-1.5 text-right font-bold" />
        </label>
      </div>
      <button class="btn-primary mt-4 w-full" @click="saveSettings">Save settings</button>
    </section>

    <!-- backup -->
    <section class="card p-4">
      <h2 class="text-lg">Backup</h2>
      <p class="mb-3 text-sm text-muted">Download everything (players, matches, ball-by-ball, seasons, settings) as one JSON file.</p>
      <button class="btn-teal w-full" @click="exportAll">Download JSON backup</button>
    </section>

    <!-- sheets -->
    <Sheet :open="showUser" title="New scorer" @close="showUser = false">
      <form class="space-y-3" @submit.prevent="addUser">
        <div><label class="label">Name</label><input v-model="newUser.name" class="input" required /></div>
        <div><label class="label">Username</label><input v-model="newUser.username" class="input" autocapitalize="none" required /></div>
        <div><label class="label">Password (min 4 characters)</label><input v-model="newUser.password" class="input" type="password" minlength="4" required /></div>
        <label class="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" class="h-5 w-5 accent-teal" :checked="newUser.role === 'admin'" @change="newUser.role = ($event.target as HTMLInputElement).checked ? 'admin' : 'scorer'" />
          Also an admin
        </label>
        <button class="btn-primary w-full">Add scorer</button>
      </form>
    </Sheet>
    <Sheet :open="!!resetFor" :title="`New password for ${resetFor?.name}`" @close="resetFor = null">
      <input v-model="newPassword" class="input" type="password" minlength="4" placeholder="New password" />
      <p class="mt-1 text-xs text-muted">They'll be logged out of their phone and need the new password.</p>
      <button class="btn-primary mt-3 w-full" :disabled="newPassword.length < 4" @click="resetPassword">Change password</button>
    </Sheet>
    <Sheet :open="confirmSeason === 'start'" title="Start a new season?" @close="confirmSeason = null">
      <p class="text-muted">"{{ seasonName }}" starts now. {{ seasons.some((s) => s.active) ? 'The current season ends.' : '' }} Caps reset for the new season.</p>
      <button class="btn-primary mt-4 w-full" @click="startSeason">Start season</button>
    </Sheet>
    <Sheet :open="confirmSeason === 'end'" title="End the current season?" @close="confirmSeason = null">
      <p class="text-muted">Its final caps and leaderboards stay viewable under Stats. Matches played after this won't belong to any season until you start a new one.</p>
      <button class="btn-primary mt-4 w-full" @click="endSeason">End season</button>
    </Sheet>
    <Sheet :open="!!deleting" title="Delete this match?" @close="deleting = null">
      <p class="text-muted">This removes the match and its stats for everyone. It can't be undone.</p>
      <button class="btn-primary mt-4 w-full" @click="deleteMatch">Delete permanently</button>
    </Sheet>
  </div>
</template>
