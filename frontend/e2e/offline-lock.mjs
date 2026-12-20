// 1. Admin adds a scorer. 2. Scorer starts a match and scores OFFLINE, then
// comes back online and everything syncs. 3. A second scorer is refused.
// 4. Admin takes over; the first scorer's phone is locked out.
import { chromium, devices } from '@playwright/test'
const out = process.argv[2] ?? './e2e-shots'
const BASE = 'http://localhost:5173'
const browser = await chromium.launch()
const errors = []
const wait = (p, ms = 300) => p.waitForTimeout(ms)
async function login(user, pass) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(BASE + '/welcome')
  await page.getByText("I'm a scorer").click()
  await page.fill('#u', user); await page.fill('#p', pass)
  await page.getByRole('button', { name: 'Log in' }).click()
  await page.waitForURL(BASE + '/')
  return { ctx, page }
}
const pad = (p, t) => p.locator('button.pad', { hasText: new RegExp(`^${t}$`) }).first().click()

// --- admin creates scorer "sam"
const admin = await login('admin', 'admin123')
await admin.page.goto(BASE + '/admin'); await wait(admin.page, 1200)
const exists = await admin.page.getByText('@sam').count()
if (!exists) {
  await admin.page.getByRole('button', { name: '+ Add' }).click()
  const inputs = admin.page.locator('form input.input')
  await inputs.nth(0).fill('Sam'); await inputs.nth(1).fill('sam'); await inputs.nth(2).fill('sam1234')
  await admin.page.getByRole('button', { name: 'Add scorer' }).click(); await wait(admin.page, 800)
}
await admin.page.screenshot({ path: `${out}/o1-admin.png`, fullPage: true })

// --- sam starts a match (rematch of the latest, same teams)
const sam = await login('sam', 'sam1234')
await sam.page.goto(BASE + '/new'); await wait(sam.page, 1200)
await sam.page.getByRole('button', { name: 'Continue with previous teams' }).click()
for (let i = 0; i < 3; i++) await sam.page.getByRole('button', { name: 'Next' }).click()
await sam.page.locator('button', { hasText: /^Team A$/ }).first().click()
await sam.page.getByRole('button', { name: 'bat', exact: true }).click()
await sam.page.getByRole('button', { name: 'Next' }).click()
let b = sam.page.locator('button.min-h-14'); let n = await b.count()
await b.nth(0).click(); await b.nth(1).click(); await b.nth(n - 1).click()
await sam.page.getByRole('button', { name: 'Start match' }).click()
await sam.page.waitForURL(/score/); await wait(sam.page, 1500)
const matchId = sam.page.url().split('/').pop()

// --- go offline and score 3 balls
await sam.ctx.setOffline(true)
await pad(sam.page, 0); await wait(sam.page)
await pad(sam.page, 2); await sam.page.getByRole('button', { name: 'Skip' }).click(); await wait(sam.page)
await pad(sam.page, 4); await sam.page.getByRole('button', { name: 'Skip' }).click(); await wait(sam.page, 1200)
await sam.page.screenshot({ path: `${out}/o2-offline.png` })
const badgeOffline = await sam.page.locator('header button').filter({ hasText: /Offline|Sync/ }).first().innerText()
const serverWhileOffline = await admin.page.evaluate((id) => fetch(`/api/matches/${id}`).then((r) => r.json()).then((m) => m.summary?.teams), matchId)

// --- back online: the queue flushes
await sam.ctx.setOffline(false)
await sam.page.evaluate(() => window.dispatchEvent(new Event('online')))
await wait(sam.page, 2500)
const badgeOnline = await sam.page.locator('header button').filter({ hasText: /Synced|Sync/ }).first().innerText()
const serverAfter = await admin.page.evaluate((id) => fetch(`/api/matches/${id}`).then((r) => r.json()).then((m) => m.summary?.teams), matchId)

// --- admin tries to open the scorer: refused, then takes over
await admin.page.goto(`${BASE}/score/${matchId}`); await wait(admin.page, 1500)
const refused = await admin.page.getByText('Sam is scoring this match').count()
await admin.page.screenshot({ path: `${out}/o3-refused.png` })
await admin.page.getByRole('button', { name: 'Take over scoring' }).click(); await wait(admin.page, 1500)
await pad(admin.page, 1); await admin.page.getByRole('button', { name: 'Skip' }).click(); await wait(admin.page, 1500)

// --- sam scores again: the server refuses, sam sees the banner
await pad(sam.page, 0); await wait(sam.page, 2500)
const samLocked = await sam.page.getByText('is scoring this match').count()
await sam.page.screenshot({ path: `${out}/o4-sam-locked.png` })

console.log(JSON.stringify({ badgeOffline, serverWhileOffline, badgeOnline, serverAfter, refused, samLocked, errors }, null, 1))
await browser.close()
