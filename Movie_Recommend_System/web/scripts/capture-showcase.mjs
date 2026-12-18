import { randomBytes } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const scriptDirectory = dirname(fileURLToPath(import.meta.url))
const screenshotDirectory = resolve(scriptDirectory, '../../../docs/screenshots')
const baseUrl = new URL(process.env.CINEMATE_SHOWCASE_URL || 'http://127.0.0.1:5188')

if (!['localhost', '127.0.0.1'].includes(baseUrl.hostname)) {
  throw new Error('Showcase capture is local-only. Use localhost or 127.0.0.1.')
}

await mkdir(screenshotDirectory, { recursive: true })

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({
  viewport: { width: 1600, height: 1100 },
  deviceScaleFactor: 1,
  locale: 'vi-VN',
  colorScheme: 'dark',
  reducedMotion: 'reduce',
})

await context.addInitScript(() => {
  localStorage.setItem('cinemate_locale', 'vi')
  localStorage.setItem('cinemate_theme', 'dark')
  localStorage.setItem('cinemate_onboarding_done', '1')
})

const page = await context.newPage()
const capture = async (name, fullPage = false) => {
  await page.evaluate(async () => {
    await document.fonts.ready
    const images = [...document.images]
    images.forEach((image) => { image.loading = 'eager' })
    await Promise.race([
      Promise.all(images.map((image) => image.decode().catch(() => undefined))),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ])
  })
  await page.screenshot({
    path: resolve(screenshotDirectory, `${name}.jpg`),
    type: 'jpeg',
    quality: 88,
    fullPage,
    animations: 'disabled',
  })
}

try {
  await page.goto(new URL('/profile', baseUrl).toString(), { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Tạo tài khoản' }).first().click()

  const nonce = randomBytes(6).toString('hex')
  await page.getByLabel('Email').fill(`showcase-${nonce}@example.test`)
  await page.getByLabel('Mật khẩu').fill(`Cinemate-${nonce}8!`)
  await page.locator('form button[type="submit"]').click()
  await page.getByRole('heading', { name: 'Chào mừng bạn trở lại' }).waitFor()

  const ratingButton = page.getByRole('button', { name: 'Chấm phim 5/5' }).first()
  await ratingButton.click()
  await page.locator('[role="progressbar"]').waitFor()

  await page.goto(new URL('/search?q=inception', baseUrl).toString(), { waitUntil: 'domcontentloaded' })
  await page.locator('article button[aria-pressed="false"]').first().waitFor()
  await page.locator('article button[aria-pressed="false"]').first().click()
  await page.locator('article button[aria-pressed="true"]').first().waitFor()
  await capture('02-search')

  await page.goto(new URL('/', baseUrl).toString(), { waitUntil: 'domcontentloaded' })
  await page.getByRole('heading', { level: 1 }).waitFor()
  await page.locator('article').first().waitFor({ timeout: 20_000 })
  await capture('01-home')

  await page.goto(new URL('/chat', baseUrl).toString(), { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Phim khoa học viễn tưởng giống Interstellar' }).click()
  await page.locator('article').first().waitFor({ timeout: 30_000 })
  await capture('03-ai-chat')

  await page.goto(new URL('/movie-night', baseUrl).toString(), { waitUntil: 'domcontentloaded' })
  const tasteFields = page.getByLabel('Họ thích kiểu phim nào?')
  await tasteFields.nth(0).fill('Phim khoa học viễn tưởng với nhiều ý tưởng')
  await tasteFields.nth(1).fill('Phim hài và chính kịch ấm áp')
  await page.getByLabel('Tâm trạng chung tối nay (không bắt buộc)').fill('Một tối xem phim ấm cúng')
  await page.getByRole('button', { name: 'Kết hợp gu phim' }).click()
  await page.getByRole('heading', { name: 'Danh sách phim dung hòa cho cả nhóm' }).waitFor({ timeout: 30_000 })
  await page.setViewportSize({ width: 1600, height: 1450 })
  await capture('04-movie-night')

  await page.goto(new URL('/ml-battle', baseUrl).toString(), { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'So sánh mô hình', exact: true }).click()
  await page.getByRole('heading', { name: 'Hybrid v3' }).waitFor({ timeout: 30_000 })
  await page.getByRole('heading', { name: 'RAG' }).waitFor()
  await capture('05-model-comparison')

  await page.goto(new URL('/watchlist', baseUrl).toString(), { waitUntil: 'domcontentloaded' })
  await page.locator('article').first().waitFor({ timeout: 20_000 })
  await capture('06-watchlist')

  await page.goto(new URL('/profile', baseUrl).toString(), { waitUntil: 'domcontentloaded' })
  await page.getByRole('heading', { name: 'Chào mừng bạn trở lại' }).waitFor()
  await page.setViewportSize({ width: 1600, height: 1450 })
  await capture('07-profile')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(new URL('/', baseUrl).toString(), { waitUntil: 'domcontentloaded' })
  await page.getByRole('heading', { level: 1 }).waitFor()
  await capture('08-mobile-home')

  console.log(`Captured 8 local product screenshots in ${screenshotDirectory}`)
} finally {
  await context.close()
  await browser.close()
}
