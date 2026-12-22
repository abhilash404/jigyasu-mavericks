// Coin toss on the toss step, photo crop on upload, and tap-to-enlarge.
import { chromium, devices } from '@playwright/test'
const [out, photo] = [process.argv[2] ?? './e2e-shots', process.argv[3]]
const BASE = 'http://localhost:5173'
const browser = await chromium.launch()
const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(BASE + '/welcome')
await page.getByText("I'm a scorer").click()
await page.fill('#u', 'admin'); await page.fill('#p', 'admin123')
await page.getByRole('button', { name: 'Log in' }).click(); await page.waitForURL(BASE + '/')

// --- coin toss
await page.goto(BASE + '/new'); await page.waitForTimeout(1000)
const fresh = page.getByRole('button', { name: 'Start fresh' }); if (await fresh.count()) await fresh.click()
await page.getByRole('button', { name: 'Next' }).click()
for (const n of ['Rahul', 'Priya', 'Arjun', 'Sneha']) await page.getByRole('button', { name: new RegExp(n) }).first().click()
await page.getByRole('button', { name: 'Next' }).click(); await page.getByRole('button', { name: 'Next' }).click()
await page.getByRole('button', { name: /^tails$/i }).click()
await page.getByRole('button', { name: 'Toss the coin' }).click()
await page.waitForTimeout(800); await page.screenshot({ path: `${out}/t1-in-air.png` })
await page.waitForTimeout(1600); await page.screenshot({ path: `${out}/t2-landed.png`, fullPage: true })
const tossText = await page.locator('[aria-live=polite]').innerText()
const winnerSelected = await page.locator('button.bg-red', { hasText: /Team/ }).allInnerTexts()

// --- photo crop
await page.goto(BASE + '/players'); await page.waitForTimeout(800)
await page.getByRole('button', { name: '+ Add player' }).click()
await page.locator('input[type=file]').setInputFiles(photo)
await page.waitForTimeout(600); await page.screenshot({ path: `${out}/t3-cropper.png` })
const box = await page.locator('.touch-none.overflow-hidden').boundingBox()
await page.mouse.move(box.x + 140, box.y + 140); await page.mouse.down(); await page.mouse.move(box.x + 140, box.y + 60, { steps: 5 }); await page.mouse.up()
await page.locator('input[type=range]').fill('2')
await page.waitForTimeout(300); await page.screenshot({ path: `${out}/t4-cropper-moved.png` })
await page.getByRole('button', { name: 'Use photo' }).click(); await page.waitForTimeout(400)
await page.getByPlaceholder('Full name').fill('Crop Test')
await page.getByRole('button', { name: 'Save player' }).click(); await page.waitForTimeout(3000)
const info = await page.evaluate(async () => {
  const p = (await (await fetch('/api/players')).json()).filter((x) => x.name === 'Crop Test').pop()
  const blob = await (await fetch(p.photoUrl)).blob()
  const bmp = await createImageBitmap(blob)
  return { size: `${bmp.width}x${bmp.height}`, kb: Math.round(blob.size / 1024) }
})
// --- enlarge
await page.reload(); await page.waitForTimeout(1500)
await page.locator('a', { hasText: 'Crop Test' }).last().locator('img').click(); await page.waitForTimeout(500)
await page.screenshot({ path: `${out}/t5-enlarged.png` })
const stillOnList = page.url().endsWith('/players')
await page.mouse.click(50, 50); await page.waitForTimeout(300)
const closed = (await page.locator('[role=dialog]').count()) === 0
console.log(JSON.stringify({ tossText, winnerSelected, photo: info, stillOnList, closed, errors }))
await browser.close()
