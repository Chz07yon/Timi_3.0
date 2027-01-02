import { test, expect } from '@playwright/test'

const VIEWPORTS = [
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '3840x2160', width: 3840, height: 2160 },
  { name: '1024x768', width: 1024, height: 768 },
]

const EXPECTED_COLORS: Record<string, string> = {
  running: 'rgb(232, 232, 234)',
  paused: 'rgb(255, 183, 0)',
  under10min: 'rgb(255, 183, 0)',
  under1min: 'rgb(255, 77, 77)',
  timesUp: 'rgb(255, 77, 77)',
}

const STORAGE_KEY = 'event-clock-state'

function storeState(endMs: number | null, pausedMs: number | null, isPaused: boolean) {
  return JSON.stringify({
    eventName: 'Playwright Test',
    timezone: 'UTC',
    mode: 'end',
    durationMinutes: 60,
    endMs,
    pausedMs,
    isPaused,
  })
}

async function getTextWidth(page: any) {
  return page.evaluate(() => {
    const el = document.querySelector('.countdown')!
    const range = document.createRange()
    range.selectNodeContents(el)
    const rect = range.getBoundingClientRect()
    return rect.width
  })
}

async function getTextRect(page: any) {
  return page.evaluate(() => {
    const el = document.querySelector('.countdown')!
    const range = document.createRange()
    range.selectNodeContents(el)
    const rect = range.getBoundingClientRect()
    return { left: rect.left, right: rect.right, width: rect.width }
  })
}

async function getComputedColor(page: any) {
  return page.evaluate(() => getComputedStyle(document.querySelector('.countdown')!).color)
}

async function assertNotClipped(page: any, vp: any) {
  const countdown = page.locator('.countdown')
  const box = await countdown.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.width).toBeGreaterThan(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width)
  expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height)
}

async function assertTextWidthPct(page: any, vp: any, minPct: number, maxPct: number) {
  const textWidth = await getTextWidth(page)
  const pct = (textWidth / vp.width) * 100
  expect(pct).toBeGreaterThanOrEqual(minPct)
  expect(pct).toBeLessThanOrEqual(maxPct)
}

for (const vp of VIEWPORTS) {
  test.use({ viewport: { width: vp.width, height: vp.height } })

  test(`running countdown text width 80-90% and not clipped [${vp.name}]`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    const endMs = Date.now() + 60 * 60000
    await page.goto('/settings')
    await page.evaluate(
      ({ key, val }) => localStorage.setItem(key, val),
      { key: STORAGE_KEY, val: storeState(endMs, null, false) }
    )
    await page.goto('/display')

    const countdown = page.locator('.countdown')
    await expect(countdown).toBeVisible()

    await assertNotClipped(page, vp)
    await assertTextWidthPct(page, vp, 80, 90)

    const color = await getComputedColor(page)
    expect(color).toBe(EXPECTED_COLORS.running)

    await page.screenshot({ path: `test-results/display-${vp.name}-running.png`, fullPage: true })
  })

  test(`paused countdown text width 80-90% and not clipped [${vp.name}]`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    const pausedMs = 20 * 60000
    await page.goto('/settings')
    await page.evaluate(
      ({ key, val }) => localStorage.setItem(key, val),
      { key: STORAGE_KEY, val: storeState(null, pausedMs, true) }
    )
    await page.goto('/display')

    const countdown = page.locator('.countdown')
    await expect(countdown).toBeVisible()
    await expect(page.locator('.countdown__label')).toHaveText('Paused')

    await assertNotClipped(page, vp)
    await assertTextWidthPct(page, vp, 80, 90)

    const color = await getComputedColor(page)
    expect(color).toBe(EXPECTED_COLORS.paused)

    await page.screenshot({ path: `test-results/display-${vp.name}-paused.png`, fullPage: true })
  })

  test(`under 10 minutes shows amber, text width 80-90%, not clipped [${vp.name}]`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    const endMs = Date.now() + 8 * 60000
    await page.goto('/settings')
    await page.evaluate(
      ({ key, val }) => localStorage.setItem(key, val),
      { key: STORAGE_KEY, val: storeState(endMs, null, false) }
    )
    await page.goto('/display')

    const countdown = page.locator('.countdown')
    await expect(countdown).toBeVisible()

    await assertNotClipped(page, vp)
    await assertTextWidthPct(page, vp, 80, 90)

    const color = await getComputedColor(page)
    expect(color).toBe(EXPECTED_COLORS.under10min)

    await page.screenshot({ path: `test-results/display-${vp.name}-under10min.png`, fullPage: true })
  })

  test(`under 1 minute shows red, text width 80-90%, not clipped [${vp.name}]`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    const endMs = Date.now() + 30000
    await page.goto('/settings')
    await page.evaluate(
      ({ key, val }) => localStorage.setItem(key, val),
      { key: STORAGE_KEY, val: storeState(endMs, null, false) }
    )
    await page.goto('/display')

    const countdown = page.locator('.countdown')
    await expect(countdown).toBeVisible()

    await assertNotClipped(page, vp)
    await assertTextWidthPct(page, vp, 80, 90)

    const color = await getComputedColor(page)
    expect(color).toBe(EXPECTED_COLORS.under1min)

    await page.screenshot({ path: `test-results/display-${vp.name}-under1min.png`, fullPage: true })
  })

  test(`"Time's up" text width 70-90%, not clipped [${vp.name}]`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    const endMs = Date.now() - 600000
    await page.goto('/settings')
    await page.evaluate(
      ({ key, val }) => localStorage.setItem(key, val),
      { key: STORAGE_KEY, val: storeState(endMs, null, false) }
    )
    await page.goto('/display')

    const countdown = page.locator('.countdown')
    await expect(countdown).toHaveText("Time's up")

    await assertNotClipped(page, vp)

    // Measure rendered text width using Range (not element width, which is capped by max-width)
    const textRect = await getTextRect(page)
    const textPct = (textRect.width / vp.width) * 100
    expect(textPct).toBeGreaterThanOrEqual(70)
    expect(textPct).toBeLessThanOrEqual(90)
    expect(textRect.left).toBeGreaterThanOrEqual(0)
    expect(textRect.right).toBeLessThanOrEqual(vp.width)

    await page.waitForFunction(
      (expectedColor) => {
        const el = document.querySelector('.countdown')!
        return getComputedStyle(el).color === expectedColor
      },
      EXPECTED_COLORS.timesUp,
      { timeout: 5000 }
    )

    const color = await getComputedColor(page)
    expect(color).toBe(EXPECTED_COLORS.timesUp)

    await page.screenshot({ path: `test-results/display-${vp.name}-times-up.png`, fullPage: true })
  })
}
