// Renders every share card to PNG through the real Download button.
import { chromium, devices } from '@playwright/test'
const out = process.argv[2] ?? './e2e-shots'
const BASE = 'http://localhost:5173'
const browser = await chromium.launch()
const ctx = await browser.newContext({ ...devices['Pixel 7'], acceptDownloads: true })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
async function grab(open, name, square = false) {
  await open()
  await page.waitForTimeout(600)
  if (square) await page.getByRole('button', { name: 'Square 1:1' }).click()
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.getByRole('button', { name: 'Download' }).click()])
  await dl.saveAs(`${out}/card-${name}.png`)
  await page.screenshot({ path: `${out}/dbg-${name}.png` })
  await page.getByRole('button', { name: 'Close' }).click()
  await page.waitForTimeout(300)
}
await page.goto(BASE + '/'); await page.getByRole('button', { name: 'View matches' }).click()
const mid = await page.evaluate(() => fetch('/api/matches?status=completed').then((r) => r.json()).then((j) => j[0].id))
await page.goto(`${BASE}/m/${mid}`); await page.waitForTimeout(1500)
await grab(() => page.getByRole('button', { name: /Share result/ }).click(), 'result')
await grab(() => page.getByRole('button', { name: /Top performers/ }).click(), 'performers', true)
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
await page.goto(`${BASE}/days/${today}`); await page.waitForTimeout(1500)
await grab(() => page.getByRole('button', { name: /Share the day/ }).click(), 'day')
await page.goto(`${BASE}/stats`); await page.waitForTimeout(1500)
await grab(() => page.getByRole('button', { name: /Orange Cap/ }).click(), 'orange')
await grab(() => page.getByRole('button', { name: /Share this leaderboard/ }).click(), 'board', true)
const pid = await page.evaluate(() => fetch('/api/stats/leaderboards?season=all').then((r) => r.json()).then((j) => j.boards.orange[0].player.id))
await page.goto(`${BASE}/players/${pid}`); await page.waitForTimeout(1800)
await grab(() => page.getByRole('button', { name: /Card/ }).click(), 'player')
console.log('ERRORS:', JSON.stringify(errors))
await browser.close()
