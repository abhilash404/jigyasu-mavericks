// Adds a player with a photo through the UI and checks it is served back.
import { chromium, devices } from '@playwright/test'
const [out, photo] = [process.argv[2] ?? './e2e-shots', process.argv[3]]
const BASE = process.env.BASE ?? 'http://localhost:5173'
const browser = await chromium.launch()
const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage()
await page.goto(BASE + '/welcome')
await page.getByText("I'm a scorer").click()
await page.fill('#u', 'admin'); await page.fill('#p', 'admin123')
await page.getByRole('button', { name: 'Log in' }).click(); await page.waitForURL(BASE + '/')
await page.goto(BASE + '/players'); await page.waitForTimeout(800)
await page.getByRole('button', { name: '+ Add player' }).click()
await page.locator('input[type=file]').setInputFiles(photo)
await page.getByPlaceholder('Full name').fill('Meera Photo')
await page.getByRole('button', { name: 'Save player' }).click()
await page.waitForTimeout(3000)
const url = await page.evaluate(() => fetch('/api/players').then((r) => r.json()).then((ps) => ps.filter((p) => p.name === 'Meera Photo').pop()?.photoUrl))
const status = url ? await page.evaluate((u) => fetch(u).then((r) => `${r.status} ${r.headers.get('content-type')}`), url) : 'none'
await page.reload(); await page.waitForTimeout(1500)
await page.screenshot({ path: `${out}/ph-players.png` })
console.log(JSON.stringify({ url, status }))
await browser.close()
