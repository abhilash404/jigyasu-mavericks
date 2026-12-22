// A phone's copy of a match deleted on the server disappears from Home,
// but a match scored offline and not yet uploaded is kept.
import { chromium, devices } from '@playwright/test'
const BASE = 'http://localhost:5173'
const browser = await chromium.launch()
const ctx = await browser.newContext({ ...devices['Pixel 7'] })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(BASE + '/welcome')
await page.getByText("I'm a scorer").click()
await page.fill('#u', 'admin'); await page.fill('#p', 'admin123')
await page.getByRole('button', { name: 'Log in' }).click(); await page.waitForURL(BASE + '/')

// set up storage on a page that doesn't list matches, then open Home fresh
await page.goto(BASE + '/welcome'); await page.waitForTimeout(500)
// put two matches on this phone: one synced, one only local (queued, offline)
const ids = await page.evaluate(async () => {
  const { set, get } = await import('/node_modules/.vite/deps/idb-keyval.js')
  const base = (id, updatedAt) => ({ id, rev: 1, date: '2026-12-22', rules: { ballsPerOver: 6, overs: 2, wideRuns: 1, noBallRuns: 1, freeHit: false, blockConsecutiveOvers: false, superOverWickets: 2, superOverBatFirst: 'second' },
    teams: { A: { name: 'Synced XI' }, B: { name: 'Other' } }, lineup: { A: ['x1', 'x2'], B: ['y1', 'y2'] }, events: [], createdAt: 1, updatedAt })
  const old = Date.now() - 10 * 60 * 1000
  const synced = base('prune-synced', old), offline = { ...base('prune-offline', old), teams: { A: { name: 'Offline XI' }, B: { name: 'Other' } } }
  await set('match:prune-synced', synced); await set('match:prune-offline', offline)
  await set('myMatches', ['prune-synced', 'prune-offline', ...((await get('myMatches')) ?? [])])
  // the offline one is still waiting in the upload queue
  await set('queue', [{ kind: 'match', id: 'prune-offline' }])
  // upload the synced one to the server directly, then delete it there (like deleting in Neon)
  const token = localStorage.getItem('jc.token')
  const h = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
  await fetch('/api/matches/prune-synced', { method: 'PUT', headers: h, body: JSON.stringify({ doc: synced, status: 'setup', summary: {}, stats: [] }) })
  await fetch('/api/matches/prune-synced', { method: 'DELETE', headers: h })
  return true
})
// block uploads so the offline match stays queued during the check
await ctx.route('**/api/matches/prune-offline', (r) => r.abort('internetdisconnected'))
await page.goto(BASE + '/'); await page.waitForTimeout(3000)
const text = await page.locator('main').innerText()
const left = await page.evaluate(async () => (await import('/node_modules/.vite/deps/idb-keyval.js')).get('myMatches'))
console.log(JSON.stringify({
  deletedMatchShown: text.includes('Synced XI'),
  offlineMatchShown: text.includes('Offline XI'),
  phoneStillHas: left.filter((i) => i.startsWith('prune-')),
  errors,
}))
await browser.close()
