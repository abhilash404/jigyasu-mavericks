// Screenshots of the viewer pages (no login).
import { chromium, devices } from '@playwright/test'
const out = process.argv[2] ?? './e2e-shots'
const BASE = 'http://localhost:5173'
const browser = await chromium.launch()
const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(BASE + '/'); await page.getByRole('button', { name: 'View matches' }).click()
await page.goto(BASE + '/stats'); await page.waitForTimeout(1500)
await page.screenshot({ path: `${out}/p1-stats.png`, fullPage: true })
const pid = await page.evaluate(() => fetch('/api/stats/leaderboards?season=all').then((r) => r.json()).then((j) => j.boards.orange[0].player.id))
await page.goto(`${BASE}/players/${pid}`); await page.waitForTimeout(2000)
await page.screenshot({ path: `${out}/p2-profile.png`, fullPage: true })
const mid = await page.evaluate(() => fetch('/api/matches?status=completed').then((r) => r.json()).then((j) => j[0].id))
await page.goto(`${BASE}/m/${mid}`); await page.waitForTimeout(1200)
await page.getByRole('button', { name: 'Charts' }).click(); await page.waitForTimeout(1200)
await page.screenshot({ path: `${out}/p3-charts.png`, fullPage: true })
console.log('ERRORS:', JSON.stringify(errors))
await browser.close()
