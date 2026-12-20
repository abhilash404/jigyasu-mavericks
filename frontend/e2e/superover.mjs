// Run-out with strike choice, late player, tie and a super over through the UI.
import { chromium, devices } from '@playwright/test'
const out = process.argv[2] ?? './e2e-shots'
const BASE = 'http://localhost:5173'
const browser = await chromium.launch()
const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
const wait = (ms = 300) => page.waitForTimeout(ms)
const pad = async (t) => { await page.locator('button.pad', { hasText: new RegExp(`^${t}$`) }).first().click(); await wait() }
const skip = async () => { await page.getByRole('button', { name: 'Skip' }).click(); await wait() }
const sheetPick = async (i) => { await page.locator('.fixed button.min-h-14').nth(i).click(); await wait() }
async function openers(label) {
  const b = page.locator('button.min-h-14'); const n = await b.count()
  await b.nth(0).click(); await b.nth(1).click(); await b.nth(n - 1).click()
  await page.getByRole('button', { name: label }).click(); await wait(500)
}
await page.goto(BASE + '/welcome')
await page.getByText("I'm a scorer").click()
await page.fill('#u', 'admin'); await page.fill('#p', 'admin123')
await page.getByRole('button', { name: 'Log in' }).click(); await page.waitForURL(BASE + '/')
await page.goto(BASE + '/new'); await wait(1000)
const fresh = page.getByRole('button', { name: 'Start fresh' }); if (await fresh.count()) await fresh.click()
await page.getByRole('button', { name: '−' }).click({ clickCount: 10 })
await page.getByRole('button', { name: 'Next' }).click()
for (const n of ['Rahul', 'Priya', 'Arjun', 'Sneha', 'Vikram', 'Anita']) await page.getByRole('button', { name: new RegExp(n) }).click()
await page.getByRole('button', { name: 'Next' }).click(); await page.getByRole('button', { name: 'Next' }).click()
await page.locator('button', { hasText: /^Team A$/ }).first().click()
await page.getByRole('button', { name: 'bat', exact: true }).click()
await page.getByRole('button', { name: 'Next' }).click()
await openers('Start match')
// innings 1: run-out of the non-striker after 1 run; new batter NOT on strike
await pad('OUT'); await page.getByRole('button', { name: 'Run out' }).click(); await wait()
await page.locator('.fixed button', { hasText: 'non-striker' }).click()
await page.locator('.fixed button', { hasText: /^1$/ }).click()
await page.getByRole('button', { name: 'Save wicket' }).click(); await wait(500)
await sheetPick(0) // next batter
await page.screenshot({ path: `${out}/s1-strike-choice.png` })
await page.locator('.fixed button.pad').nth(1).click(); await wait(400) // survivor on strike
const strikerAfterRunOut = await page.locator('section.card .text-blue').first().innerText()
for (let i = 0; i < 5; i++) await pad(0)
await wait(500)
// innings 2: add a late player first, then tie it with 1 run
await openers('Start innings')
await pad('More'); await page.getByText('+ Add a late player').click(); await wait()
await page.locator('.fixed button', { hasText: /^Team B$/ }).first().click()
const lateCount = await page.locator('.fixed button.min-h-14').count()
if (lateCount) await sheetPick(0)
for (let i = 0; i < 5; i++) await pad(0)
await pad(1); await skip(); await wait(600)
await page.screenshot({ path: `${out}/s2-tied.png` })
const tied = await page.getByText('Scores level!').count()
await page.getByRole('button', { name: 'Start super over' }).click(); await wait()
await openers('Start innings')
await pad(4); await skip(); for (let i = 0; i < 5; i++) await pad(0)
await wait(500)
await openers('Start innings')
await pad(6); await skip(); await wait(800)
await page.screenshot({ path: `${out}/s3-super-result.png` })
const result = await page.getByText(/won the super over/).first().innerText()
console.log(JSON.stringify({ strikerAfterRunOut, lateCount, tied, result, errors }))
await browser.close()
