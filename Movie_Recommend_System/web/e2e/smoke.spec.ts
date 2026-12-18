import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cinemate_onboarding_done', '1'))
})

test('home page loads and shows hero', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('banner').getByText('Cinemate', { exact: true })).toBeVisible()
})

test('search page accepts query', async ({ page }) => {
  await page.goto('/search?q=inception')
  await expect(page.getByRole('heading', { name: /search/i })).toBeVisible()
})

test('chat offers one-tap movie prompts', async ({ page }) => {
  await page.goto('/chat')
  const prompt = page.getByRole('button', { name: 'Sci-fi like Interstellar' })
  await expect(prompt).toBeVisible()
  await prompt.click()
  await expect(page.getByText('Sci-fi like Interstellar', { exact: true })).toBeVisible()
})

test('moods page lists mood chips', async ({ page }) => {
  await page.goto('/moods')
  await expect(page.getByRole('heading', { name: /mood/i })).toBeVisible()
})

test('movie night route stays in the frontend and blends group tastes', async ({ page }) => {
  await page.goto('/movie-night')
  await expect(page.getByRole('heading', { level: 1, name: /find a film everyone will enjoy|tìm phim hợp gu mọi người/i })).toBeVisible()
  const tasteFields = page.getByLabel('What films do they enjoy?')
  await tasteFields.nth(0).fill('Thoughtful science fiction with big ideas')
  await tasteFields.nth(1).fill('Warm comedies and heartfelt stories')
  await page.getByRole('button', { name: 'Blend our tastes' }).click()
  await expect(page.getByRole('heading', { name: 'A shortlist for the whole group' })).toBeVisible()
})

test('leaderboard shows ranked movies', async ({ page }) => {
  await page.goto('/leaderboard')
  await expect(page.getByRole('heading', { name: /leaderboard/i })).toBeVisible()
})

test('ml battle page renders compare form', async ({ page }) => {
  await page.goto('/ml-battle', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: /compare/i })).toBeVisible()
})

test('keyboard slash focuses quick search on home', async ({ page }) => {
  await page.goto('/')
  const focused = page.getByRole('textbox', { name: /quick search/i })
  await expect(focused).toBeVisible()
  await page.keyboard.press('/')
  await expect(focused).toBeFocused()
})

test('signup, rating, and personalized picks work through an HttpOnly session', async ({ page }) => {
  const email = `e2e-${Date.now()}@cinemate.test`
  await page.goto('/profile')
  await page.getByRole('button', { name: 'Create account' }).first().click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('cinemate-e2e-2026')
  const signupResponsePromise = page.waitForResponse((response) =>
    response.url().includes('/api/auth/register') && response.request().method() === 'POST',
  )
  await page.locator('form button[type="submit"]').click()
  const signupPayload = await (await signupResponsePromise).json() as { token?: string }
  expect(signupPayload.token).toBeUndefined()

  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  const accessCookie = (await page.context().cookies()).find((cookie) => cookie.name === 'cinemate_access')
  expect(accessCookie?.httpOnly).toBe(true)
  expect(await page.evaluate(() => localStorage.getItem('cinemate_token'))).toBeNull()

  const ratedTitle = await page.locator('article').first().getByRole('heading', { level: 3 }).innerText()
  const ratingResponsePromise = page.waitForResponse((response) =>
    response.url().includes('/api/users/ratings') && response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Rate movie 5/5' }).first().click()
  const ratingResponse = await ratingResponsePromise
  expect(ratingResponse.status(), await ratingResponse.text()).toBe(200)
  await expect(page.locator('[role="progressbar"]')).toHaveAttribute('aria-valuenow', '1')
  const personalizedFeed = await page.evaluate(async () => {
    const response = await fetch('/api/personalized', { credentials: 'include' })
    return { status: response.status, data: await response.json() as { movies: { personalized?: boolean }[] } }
  })
  expect(personalizedFeed.status).toBe(200)
  expect(personalizedFeed.data.movies.some((movie) => movie.personalized)).toBe(true)
  await expect(page.getByRole('heading', { name: 'Made around your taste' })).toBeVisible({ timeout: 20_000 })

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Your profile' })).toBeVisible()
  expect((await page.context().cookies()).some((cookie) => cookie.name === 'cinemate_access')).toBe(false)

  await page.evaluate(() => localStorage.removeItem('cinemate_ratings'))
  await page.getByRole('button', { name: 'Sign in' }).first().click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('cinemate-e2e-2026')
  await page.locator('form button[type="submit"]').click()
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await expect.poll(async () => {
    const cloudRatings = await page.evaluate(() => JSON.parse(localStorage.getItem('cinemate_ratings') || '{}') as Record<string, number>)
    return cloudRatings[ratedTitle]
  }, { timeout: 10_000 }).toBe(5)
})
