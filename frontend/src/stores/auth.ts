import { defineStore } from 'pinia'
import { api, ApiError, setToken, getToken } from '@/lib/api'
import type { User } from '@/lib/types'

const MODE_KEY = 'jc.mode'
const USER_KEY = 'jc.user'

function read<T>(key: string): T | null {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : null
  } catch {
    return null
  }
}
function write(key: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(v))
  } catch {
    /* ignore */
  }
}

export const useAuth = defineStore('auth', {
  state: () => ({
    user: read<User>(USER_KEY),
    mode: read<'viewer' | 'scorer'>(MODE_KEY),
    sessionExpired: false,
  }),
  getters: {
    isScorer: (s) => s.mode === 'scorer' && !!s.user,
    isAdmin: (s) => s.mode === 'scorer' && s.user?.role === 'admin',
  },
  actions: {
    /** Re-checks the session when online. Offline, the cached user is trusted. */
    async refresh() {
      if (!getToken()) return
      try {
        this.user = await api<User>('/auth/me')
        write(USER_KEY, this.user)
        this.sessionExpired = false
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) this.sessionExpired = true
      }
    },
    async login(username: string, password: string) {
      const res = await api<{ token: string; user: User }>('/auth/login', { body: { username, password }, auth: false })
      setToken(res.token)
      this.user = res.user
      this.mode = 'scorer'
      this.sessionExpired = false
      write(USER_KEY, res.user)
      write(MODE_KEY, 'scorer')
    },
    view() {
      this.mode = 'viewer'
      write(MODE_KEY, 'viewer')
    },
    async logout() {
      try {
        await api('/auth/logout', { method: 'POST' })
      } catch {
        /* offline is fine */
      }
      setToken(null)
      this.user = null
      this.mode = null
      write(USER_KEY, null)
      write(MODE_KEY, null)
    },
    chooseAgain() {
      this.mode = null
      write(MODE_KEY, null)
    },
  },
})
