// New phone + slow server: skeleton first, then matches appear by themselves,
// and the "offline" note never shows while online. Then a second visit.
import { chromium, devices } from '@playwright/test'
const out = process.argv[2] ?? './e2e-shots'
const BASE = 'http://localhost:5173'
const browser = await chromium.launch()
const ctx = await browser.newContext({ ...devices['Pixel 7'] })
await ctx.addInitScript(() => localStorage.setItem('jc.mode', '"viewer"'))
await ctx.route('**/api/**', async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue() })
const page = await ctx.newPage()
const state = async () => page.evaluate(() => ({
  skeleton: !!document.querySelector('.skel'),
  offlineNote: document.body.innerText.includes("You're offline"),
  matchCards: document.querySelectorAll('a[href^="/m/"]').length,
}))
await page.goto(BASE + '/'); await page.waitForTimeout(1000)
const first1 = await state(); await page.screenshot({ path: `${out}/hl-1-skeleton.png` })
await page.waitForTimeout(4500)
const first2 = await state(); await page.screenshot({ path: `${out}/hl-2-loaded.png` })
await page.reload(); await page.waitForTimeout(700)
const second = await state()
console.log(JSON.stringify({ newPhoneAt1s: first1, newPhoneAt5s: first2, secondVisitAt0_7s: second }))
await browser.close()
