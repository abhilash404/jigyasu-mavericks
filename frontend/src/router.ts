import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '@/stores/auth'

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/welcome', component: () => import('@/pages/Welcome.vue'), meta: { bare: true, open: true } },
    { path: '/', component: () => import('@/pages/Home.vue') },
    { path: '/matches', component: () => import('@/pages/Matches.vue') },
    { path: '/m/:id', component: () => import('@/pages/MatchView.vue'), meta: { open: true } },
    { path: '/players', component: () => import('@/pages/Players.vue') },
    { path: '/players/:id', component: () => import('@/pages/PlayerProfile.vue'), meta: { open: true } },
    { path: '/stats', component: () => import('@/pages/Stats.vue') },
    { path: '/days', component: () => import('@/pages/Days.vue') },
    { path: '/days/:date', component: () => import('@/pages/DaySummary.vue'), meta: { open: true } },
    { path: '/new', component: () => import('@/pages/NewMatch.vue'), meta: { scorer: true } },
    { path: '/score/:id', component: () => import('@/pages/Scoring.vue'), meta: { scorer: true, bare: true } },
    { path: '/admin', component: () => import('@/pages/Admin.vue'), meta: { admin: true } },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
})

router.beforeEach((to) => {
  const auth = useAuth()
  // shared links (a match, a player, a day) open straight away for anyone
  if (!auth.mode && !to.meta.open) return { path: '/welcome', query: to.path !== '/' ? { next: to.fullPath } : {} }
  if (to.meta.scorer && !auth.isScorer) return '/'
  if (to.meta.admin && !auth.isAdmin) return '/'
})

export default router
