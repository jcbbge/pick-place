import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { serveFixtures } from './fixture-server.mjs'

const server = await serveFixtures()
let browser
try {
  browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }
  )
  const page = await browser.newPage({
    viewport: { width: 390, height: 840 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
  })
  const cdp = await page.context().newCDPSession(page)
  const errors = []
  page.on('console', (event) => {
    if (event.type() === 'error') errors.push(event.text())
  })
  page.on('pageerror', (error) => errors.push(String(error)))
  page.setDefaultTimeout(4000)
  const list = page.locator('[data-surface]').first()
  const port = list.locator('[data-port]')
  const ghost = page.locator('[data-pick-place=ghost]')
  const swipe = async (across, distance) => {
    const box = await port.boundingBox()
    const x = box.x + box.width * (across ? 0.89 : 0.5)
    const y = box.y + box.height * (across ? 0.5 : 0.85)
    const touch = (type, offset) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints:
          type === 'touchEnd'
            ? []
            : [
                {
                  x: x - (across ? offset : 0),
                  y: y - (across ? 0 : offset),
                },
              ],
      })
    await touch('touchStart', 0)
    for (let i = 1; i <= 7; i++) {
      await touch('touchMove', (distance * i) / 7)
      await page.waitForTimeout(24)
    }
    await page.waitForTimeout(100)
    await touch('touchEnd')
  }
  for (const fixture of ['two-lists', 'bounded-in-page', 'horizontal']) {
    const across = fixture === 'horizontal'
    const short = fixture === 'two-lists'
    await page.goto(server.base + '/?fixture=' + fixture)
    await page.waitForSelector('main[data-ready]')
    await list.locator('[data-pick-place-handle]').first().tap()
    await ghost.waitFor()
    const before = await page.evaluate(() => [
      scrollY,
      document.querySelector('[data-outer]')?.scrollTop ?? 0,
    ])
    const start = await ghost.boundingBox()
    await swipe(across, short ? 64 : 170)
    await page.waitForFunction(
      () => Number(document.querySelector('[data-surface]').dataset.destination) > 0
    )
    const dest = Number(await list.getAttribute('data-destination'))
    const after = await page.evaluate(() => [
      scrollY,
      document.querySelector('[data-outer]')?.scrollTop ?? 0,
    ])
    assert.deepEqual(after, before)
    const offset = await port.evaluate(
      (el, across) => (across ? el.scrollLeft : el.scrollTop),
      across
    )
    if (short) assert.equal(offset, 0)
    else {
      assert.ok(offset > 0)
      const axis = across ? 'x' : 'y'
      assert.ok(Math.abs((await ghost.boundingBox())[axis] - start[axis]) <= 1)
    }
    await list.locator('[data-action=place]').tap()
    assert.equal(await ghost.count(), 0)
    assert.equal(JSON.parse(await list.getAttribute('data-model'))[dest].id, 'r0')
    assert.equal(await page.locator('main').getAttribute('data-frame-fault'), null)
    assert.deepEqual(errors, [])
    console.log('Tap, swipe, place passed', fixture, offset, dest)
  }
} finally {
  try {
    await browser?.close()
  } finally {
    await server.close()
  }
}
