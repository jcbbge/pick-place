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
    viewport: { width: 1050, height: 820 },
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('console', (event) => {
    if (event.type() === 'error') errors.push(event.text())
  })
  page.on('pageerror', (error) => errors.push(String(error)))
  page.setDefaultTimeout(3500)
  const a = page.locator('[data-surface]').first()
  const grip = (i, list = a) => list.locator('[data-pick-place-handle]').nth(i)
  const port = a.locator('[data-port]')
  const ghost = page.locator('[data-pick-place=ghost]')
  const read = (field, list = a) => list.getAttribute('data-' + field)
  const model = async (list = a) => JSON.parse(await read('model', list))
  const order = async (list = a) => (await model(list)).map((r) => r.id)
  const keys = async (...sequence) => {
    for (const key of sequence) await page.keyboard.press(key)
  }
  const frames = () =>
    page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    )
  const test = async (name, run) => {
    await page.goto(server.base + '/?fixture=' + name)
    await page.waitForSelector('main[data-ready]')
    await run()
    await frames()
    assert.equal(await page.locator('main').getAttribute('data-frame-fault'), null)
    assert.deepEqual(errors, [])
    console.log('Verified ' + name)
  }
  const point = async (el) => {
    const rect = await el.boundingBox()
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
  }
  await test('flat-unequal', async () => {
    await grip(0).evaluate((el) => {
      el.disabled = true
    })
    await frames()
    assert.equal(await grip(1).getAttribute('tabindex'), '0')
    await grip(0).evaluate((el) => {
      el.disabled = false
    })
    await frames()
    await grip(0).focus()
    await keys('Control+Space', 'Meta+Space', 'Alt+Enter')
    assert.equal(await read('status'), 'idle')
    await keys('j', 'ArrowDown', 'k')
    assert.ok(await grip(1).evaluate((el) => el === document.activeElement))
    await keys('End')
    assert.ok(await grip(9).evaluate((el) => el === document.activeElement))
    await keys('Home')
    await page.keyboard.down('Space')
    assert.equal(await read('status'), 'idle')
    await page.keyboard.up('Space')
    assert.equal(await read('destination'), '0')
    const region = page.locator('[data-pick-place-status]')
    assert.equal(await region.count(), 1)
    assert.equal(await region.getAttribute('aria-live'), 'polite')
    assert.equal(await region.getAttribute('aria-atomic'), 'true')
    assert.match(await region.textContent(), /Picked First light, position 1 of 10/)
    await keys('Control+j', 'Alt+k', 'Meta+j', 'Control+Space', 'Meta+Space', 'ArrowRight')
    assert.equal(await read('destination'), '0')
    await keys('j', 'j', 'ArrowUp')
    assert.equal(await read('destination'), '1')
    const input = page.locator('input')
    await input.fill('hi')
    await keys('j', 'k', 'ArrowDown', 'Escape')
    assert.equal(await read('destination'), '1')
    assert.equal(await input.inputValue(), 'hijk')
    await page.waitForFunction(() =>
      document.querySelector('[data-pick-place-status]')?.textContent.includes('position 2 of 10')
    )
    await grip(0).focus()
    await keys('End', 'Home', 'j')
    await page.keyboard.down('Space')
    assert.equal(await read('status'), 'picking')
    await page.keyboard.up('Space')
    assert.equal(await read('status'), 'idle')
    assert.equal(await read('placed'), '1')
    assert.deepEqual((await order()).slice(0, 3), ['r1', 'r0', 'r2'])
    assert.ok(await grip(1).evaluate((el) => el === document.activeElement))
    await keys('Enter', 'End', 'Escape')
    assert.equal(await read('status'), 'idle')
    assert.equal(await ghost.count(), 0)
    await grip(0).click()
    await a.locator('[data-body]').nth(2).click()
    assert.equal(await read('destination'), '2')
    await keys('k')
    assert.equal(await read('destination'), '1')
    await keys('j')
    assert.equal(await read('destination'), '2')
    await page.waitForTimeout(200)
    const handle = ghost.locator('button').first()
    const g = await handle.boundingBox()
    await page.mouse.click(g.x + g.width / 2, g.y + g.height / 2)
    assert.equal(await read('status'), 'idle')
    assert.deepEqual((await order()).slice(0, 3), ['r0', 'r2', 'r1'])
  })
  await test('bounded-in-page', async () => {
    const outer = page.locator('[data-outer]')
    const outerOffset = () => outer.evaluate((el) => el.scrollTop)
    const start = await outerOffset()
    await grip(1).click()
    await frames()
    assert.equal(await read('destination'), '1')
    const picked = await ghost.boundingBox()
    assert.ok(Math.abs(picked.y - (await a.locator('[data-row]').nth(1).boundingBox()).y) <= 1)
    await point(port)
    await page.mouse.wheel(0, 350)
    await page.waitForFunction(
      () => Number(document.querySelector('[data-surface]').dataset.destination) > 1
    )
    assert.ok(Math.abs((await ghost.boundingBox()).y - picked.y) <= 1)
    await keys('End', 'Home', 'End')
    await frames()
    assert.equal(await read('destination'), '23')
    assert.equal(await outerOffset(), start)
    await page.mouse.wheel(0, 400)
    await frames()
    assert.equal(await outerOffset(), start)
    await a.locator('[data-action=place]').click()
    assert.equal((await order()).at(-1), 'r1')
    await grip(22).click()
    await point(page.locator('[data-sibling]').first())
    await page.mouse.wheel(0, 800)
    await page.waitForFunction(() => document.querySelector('[data-outer]').scrollTop > 350)
    await frames()
    assert.equal(await ghost.count(), 0)
    assert.equal(await read('status'), 'idle')
  })
  await test('horizontal', async () => {
    await grip(0).focus()
    await keys('ArrowRight', 'Enter', 'ArrowRight', 'j', 'k', 'ArrowLeft')
    assert.equal(await read('destination'), '1')
    await keys('End')
    assert.equal(await read('destination'), '9')
    assert.ok(await port.evaluate((el) => el.scrollLeft > 0))
    await keys('Home', 'Escape')
    await port.evaluate((el) => {
      el.scrollLeft = 40
    })
    await grip(2).click()
    await point(port)
    await page.mouse.wheel(0, -25)
    await page.waitForFunction(() => document.querySelector('[data-port]').scrollLeft === 15)
    assert.equal(await read('destination'), '2')
    await keys('Home', 'Escape')
    await grip(0).click()
    await point(port)
    await page.mouse.wheel(0, 420)
    await page.waitForFunction(
      () => Number(document.querySelector('[data-surface]').dataset.destination) > 0
    )
    await keys('Enter')
    assert.notEqual((await order())[0], 'r0')
  })
  await test('two-lists', async () => {
    const other = page.locator('[data-surface]').nth(1)
    const original = await order(other)
    assert.ok(await port.evaluate((el) => el.scrollHeight <= el.clientHeight))
    await grip(0).click()
    await point(port)
    await page.mouse.wheel(0, 100)
    await page.waitForFunction(
      () => document.querySelector('[data-surface]').dataset.destination === '1'
    )
    await a.locator('[data-action=place]').click()
    assert.deepEqual(await order(), ['r1', 'r0', 'r2'])
    await grip(0).click()
    await grip(1, other).click()
    assert.equal(await read('status'), 'idle')
    assert.equal(await read('status', other), 'picking')
    assert.equal(await ghost.count(), 1)
    await keys('Escape')
    assert.deepEqual(await order(other), original)
    assert.equal(await ghost.count(), 0)
  })
  await test('multi-select', async () => {
    await grip(0).focus()
    await keys('Shift+Enter', 'Shift+j', 'Shift+ArrowDown', 'Shift+Enter')
    assert.deepEqual(JSON.parse(await read('selected')), ['r0', 'r2'])
    await keys('End', 'Enter')
    assert.deepEqual(await order(), ['r1', 'r0', 'r2'])
    const other = page.locator('[data-surface]').nth(1)
    await grip(0, other).focus()
    await keys('Shift+Enter', 'Shift+j', 'Shift+j', 'Shift+Enter', 'End', 'Enter')
    assert.deepEqual((await order(other)).slice(-2), ['r0', 'r1'])
    assert.equal((await model(other)).at(-1).parent, null)
  })
  await test('grouped-flat', async () => {
    await grip(2).click()
    await a.locator('[data-row="r2"] [data-body]').click()
    assert.deepEqual(
      JSON.parse(await read('preview'))
        .slice(2, 4)
        .map((row) => row.id),
      ['r2', 'r1']
    )
    assert.equal(await ghost.getAttribute('data-pick-place-destination'), 'Morning')
    await keys('Escape')
    await grip(0).click()
    await keys('j', 'j', 'j')
    assert.equal(await ghost.getAttribute('data-pick-place-destination'), 'Morning')
    assert.equal(await ghost.getAttribute('data-pick-place-depth'), '1')
    const before = JSON.parse(await read('preview'))
    await keys('j')
    assert.equal(await ghost.getAttribute('data-pick-place-destination'), 'top level')
    assert.equal(await ghost.getAttribute('data-pick-place-depth'), '0')
    const after = JSON.parse(await read('preview'))
    assert.deepEqual(
      before.map((r) => r.id),
      after.map((r) => r.id)
    )
    assert.notEqual(
      before.find((r) => r.id === 'r0').parent,
      after.find((r) => r.id === 'r0').parent
    )
    await keys('Escape')
    await grip(0).click()
    await a.locator('[data-row="g"] [data-body]').click()
    await a.locator('[data-action=place]').click()
    assert.equal((await model()).find((r) => r.id === 'r0').parent, 'g')
  })
  await test('grouped-nested', async () => {
    await grip(5).click()
    await keys('Home', 'Enter')
    assert.equal((await order())[0], 'r3')
    assert.ok(!(await order()).includes('s'))
    assert.ok((await order()).includes('t'))
  })
  await test('table-multirow', async () => {
    await grip(1).click()
    assert.equal(await ghost.locator('tr').count(), 2)
    await keys('End', 'Enter')
    assert.deepEqual(
      await a.locator('tbody tr').evaluateAll((els) => els.slice(-2).map((el) => el.dataset.row)),
      ['r1', 'r1']
    )
  })
  await test('async-chaos', async () => {
    const original = await model()
    await a.locator('[data-action=reject]').click()
    await a.locator('[data-action=latency]').click()
    await grip(0).click()
    await keys('End', 'Enter', 'Enter')
    assert.equal(await read('status'), 'pending')
    assert.equal(await ghost.count(), 0)
    await a.locator('[data-action=width]').click()
    await page.waitForSelector('[data-result=rejected][data-status=idle]')
    assert.deepEqual(await model(), original)
    await grip(0).click()
    await a.locator('[data-action=external]').last().click()
    assert.equal(await read('status'), 'idle')
    assert.deepEqual(await model(), original.slice(1))
  })
} finally {
  await browser?.close()
  await server.close()
}
