// Screenshots of the loading placeholders: every API call is delayed 4 s.
import { chromium, devices } from '@playwright/test'
const out = process.argv[2] ?? './e2e-shots'
const BASE = 'http://localhost:5173'
const browser = await chromium.launch()
const ctx = await browser.newContext({ ...devices['Pixel 7'] })
await ctx.addInitScript(() => localStorage.setItem('jc.mode', '"viewer"'))
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
const ids = await (async () => {
  const p = await ctx.newPage(); await p.goto(BASE + '/welcome')
  const r = await p.evaluate(async () => ({
    m: (await (await fetch('/api/matches?status=completed')).json())[0].id,
    p: (await (await fetch('/api/players')).json())[0].id,
  }))
  await p.close(); return r
})()
await ctx.route('**/api/**', async (route) => { await new Promise((r) => setTimeout(r, 4000)); await route.continue() })
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
for (const [name, path] of [['home', '/'], ['stats', '/stats'], ['match', `/m/${ids.m}`], ['player', `/players/${ids.p}`], ['day', `/days/${today}`], ['players', '/players']]) {
  await page.goto(BASE + path); await page.waitForTimeout(900)
  await page.screenshot({ path: `${out}/sk-${name}.png` })
}
console.log('ERRORS:', JSON.stringify(errors))
await browser.close()
