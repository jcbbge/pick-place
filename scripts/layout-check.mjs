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
    viewport: { width: 1108, height: 778 },
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('console', (event) => {
    if (event.type() === 'error') errors.push(event.text())
  })
  page.on('pageerror', (error) => errors.push(String(error)))
  page.setDefaultTimeout(4000)
  const main = page.locator('main')
  const lists = main.locator('[data-surface]')
  const ports = main.locator('[data-port]')
  const grips = main.locator('[data-pick-place-handle]')
  const ghost = page.locator('[data-pick-place=ghost]')
  const load = async (name) => {
    await page.goto(server.base + '/?fixture=' + name)
    await page.waitForSelector('main[data-ready]')
  }
  const clean = async () => {
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    )
    assert.equal(await main.getAttribute('data-frame-fault'), null)
    assert.deepEqual(errors, [])
  }
  for (const target of ['outer', 'port']) {
    await load('bounded-in-page')
    await grips.first().focus()
    const held = await page.evaluate(async (target) => {
      const layer = document.querySelector('[data-' + target + ']')
      layer.scrollTo({ top: 240, behavior: 'smooth' })
      for (let i = 0; i < 8 && !layer.scrollTop; i++) await new Promise(requestAnimationFrame)
      const before = layer.scrollTop
      document.activeElement.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      )
      const samples = []
      for (let i = 0; i < 15; i++) {
        await new Promise(requestAnimationFrame)
        samples.push(layer.scrollTop)
      }
      return { before, samples }
    }, target)
    assert.ok(held.before > 0 && held.before < 240)
    assert.ok(held.samples.every((y) => y === held.before))
    assert.equal(await lists.first().getAttribute('data-destination'), '0')
    await clean()
    console.log('Interrupted smooth scroll at pick', target, held.before)
  }

  await load('bounded-in-page')
  const outer = page.locator('[data-outer]')
  await grips.first().focus()
  const residualSteps = await outer.evaluate(async (el) => {
    const port = el.querySelector('[data-port]')
    const grip = document.activeElement
    const banner = el.querySelector('[data-action=banner]')
    const scroll = (top) => {
      el.scrollTop = top
      el.dispatchEvent(new Event('scroll'))
      return el.scrollTop
    }
    const steps = [scroll(35)]
    grip.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    )
    await Promise.resolve()
    steps.push(scroll(36))
    banner.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    banner.click()
    await Promise.resolve()
    steps.push(scroll(37))
    port.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaX: -145 }))
    steps.push(scroll(38))
    grip.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true, cancelable: true }))
    steps.push(scroll(39))
    banner.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 22 }))
    steps.push(scroll(57))
    return steps
  })
  assert.deepEqual(residualSteps, [35, 35, 35, 35, 35, 57])
  await clean()
  console.log('Toolbar, wheel and keys preserved interrupted momentum until an outer gesture')
  await load('bounded-in-page')
  await outer.evaluate((el) => {
    el.scrollTop = 120
  })
  await grips.nth(1).click()
  await clean()
  const box = await ports.first().boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height - 0.75
  assert.ok(
    await page.evaluate(
      ([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-port]'),
      [Math.floor(x), Math.floor(y)]
    )
  )
  await page.mouse.move(x, y)
  await page.mouse.wheel(0, 170)
  await page.waitForFunction(() => document.querySelector('[data-port]').scrollTop > 0)
  assert.equal(await outer.evaluate((el) => el.scrollTop), 120)
  await clean()
  console.log('Fractional border wheel stayed in the list')

  await load('bounded-in-page')
  await grips.first().click()
  await outer.evaluate((el) => {
    el.querySelector('[data-sibling]').dispatchEvent(
      new WheelEvent('wheel', { bubbles: true, deltaY: el.scrollHeight })
    )
    el.scrollTop = el.scrollHeight - el.clientHeight - 75
  })
  await page.waitForFunction(
    () => document.querySelector('[data-surface]').dataset.status === 'idle'
  )
  assert.equal(await ghost.count(), 0)
  assert.equal(await grips.first().evaluate((button) => document.activeElement === button), true)
  assert.equal(
    await outer.evaluate(
      (el) =>
        el.querySelector('[data-port]').getBoundingClientRect().bottom <
        el.getBoundingClientRect().top
    ),
    true
  )
  const residual = await outer.evaluate((el) => {
    const before = el.scrollTop
    for (const key of ['ArrowUp', 'Enter', 'ArrowDown', 'Enter', 'End']) {
      document.activeElement.dispatchEvent(
        new KeyboardEvent('keydown', {
          key,
          shiftKey: key !== 'End',
          bubbles: true,
          cancelable: true,
        })
      )
      el.scrollTop++
    }
    document.activeElement.click()
    el.scrollTop++
    return el.scrollTop - before
  })
  assert.equal(residual, 6)
  assert.equal(await lists.first().getAttribute('data-status'), 'idle')
  assert.equal(await ghost.count(), 0)
  await clean()
  console.log('Outer scrolling continued after interruption with offscreen grip focus')

  await page.setViewportSize({ width: 660, height: 915 })
  await load('two-lists')
  await lists.nth(1).locator('[data-pick-place-handle]').first().click()
  const at = await ghost.boundingBox()
  await lists.first().locator('[data-action=banner]').click()
  await clean()
  const moved = await ghost.boundingBox()
  assert.ok(moved.y >= at.y + 40)
  assert.equal(await lists.nth(1).getAttribute('data-destination'), '0')
  assert.ok(
    Math.abs(moved.y - (await main.locator('[data-pick-place=source]').boundingBox()).y) <= 1
  )
  console.log('Sibling insertion preserved the original destination')

  await load('flat-unequal')
  await page.addStyleTag({
    content: `
      :root { --pick-place-focus-ring: 2px solid Highlight; }
      [data-port] { --limited: 27px; --local-choice: source }
      [data-pick-place=ghost][data-pick-place-active] {
        --pick-place-focus-ring: 3px solid rgb(196, 164, 122);
        --local-choice: ghost;
        outline: var(--pick-place-focus-ring);
      }
      @media (max-width: 640px) {
        [data-port] { --limited: initial }
        [data-pick-place=ghost][data-pick-place-active] { --local-choice: narrow }
      }
    `,
  })
  const tokenState = () =>
    ghost.evaluate((el) => {
      const style = getComputedStyle(el)
      return [
        style.outlineColor,
        style.outlineWidth,
        style.getPropertyValue('--local-choice').trim(),
        style.getPropertyValue('--limited').trim(),
      ]
    })
  await grips.first().click()
  assert.deepEqual(await tokenState(), ['rgb(196, 164, 122)', '3px', 'ghost', '27px'])
  await page.keyboard.press('Escape')
  await grips.first().press('Enter')
  assert.deepEqual(await tokenState(), ['rgb(196, 164, 122)', '3px', 'ghost', '27px'])
  await page.setViewportSize({ width: 620, height: 740 })
  await clean()
  assert.deepEqual(await tokenState(), ['rgb(196, 164, 122)', '3px', 'narrow', ''])
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 1108, height: 778 })
  console.log('Explicit ghost styles won over inherited defaults and stale scoped tokens cleared')

  const compare = async () => {
    const layout = (root) => {
      const row = root.querySelector('[data-row]')
      const label = row.querySelector('[data-body]')
      const grip = row.querySelector('button')
      return [
        row.offsetWidth,
        row.offsetHeight,
        getComputedStyle(row).gridTemplateColumns,
        getComputedStyle(row).getPropertyValue('--column-size'),
        getComputedStyle(label).fontWeight,
        getComputedStyle(label).color,
        getComputedStyle(grip).color,
      ]
    }
    const actual = await ghost.evaluate(layout)
    const source = await ports.first().evaluate(layout)
    const tracks = (value) => value.split(' ').map(parseFloat)
    const a = tracks(actual[2])
    const b = tracks(source[2])
    assert.equal(a.length, 3)
    assert.equal(a.length, b.length)
    for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) <= 0.5)
    assert.deepEqual(actual.slice(0, 2), source.slice(0, 2))
    assert.deepEqual(actual.slice(3), source.slice(3))
    assert.equal(actual[3], '39px')
    assert.equal(await ghost.getAttribute('data-pick-place-active'), '')
    assert.equal(await ghost.evaluate((el) => getComputedStyle(el).outlineStyle), 'solid')
    await clean()
    return actual
  }
  await load('flat-unequal')
  await page.addStyleTag({
    content:
      '[data-surface] [data-pick-place-handle] { width:23px; height:27px; margin-left:3px; border:1px solid red }',
  })
  const authored = main.locator('[data-row="r1"]')
  await authored.evaluate((row) => row.style.setProperty('transition-duration', '1s', 'important'))
  await grips.first().click()
  const wide = await compare()
  const size = (el) => [
    el.offsetWidth,
    el.offsetHeight,
    getComputedStyle(el).marginLeft,
    getComputedStyle(el).borderLeft,
  ]
  assert.deepEqual(await ghost.locator('button').evaluate(size), await grips.first().evaluate(size))
  await page.keyboard.press('Escape')
  assert.deepEqual(
    await authored.evaluate((row) => [
      row.style.transitionDuration,
      row.style.getPropertyPriority('transition-duration'),
    ]),
    ['1s', 'important']
  )
  await authored.evaluate((row) => row.style.removeProperty('transition-duration'))
  await page.keyboard.press('Enter')
  assert.deepEqual(await compare(), wide)
  await page.setViewportSize({ width: 390, height: 770 })
  await clean()
  const narrow = await compare()
  assert.notEqual(narrow[2], wide[2])
  assert.notEqual(narrow[4], wide[4])
  console.log('Pointer and keyboard ghosts retained grid, inherited variables and container styles')

  await grips.first().focus()
  await page.keyboard.press('j')
  await page.waitForFunction(() =>
    document
      .querySelector('main')
      .getAnimations({ subtree: true })
      .some(
        (anim) =>
          anim instanceof CSSTransition &&
          anim.transitionProperty === 'transform' &&
          anim.effect.getTiming().duration === 160 &&
          anim.currentTime > 0 &&
          anim.currentTime < 160
      )
  )
  for (const key of ['k', 'End', 'j', 'Home', 'j', 'k', 'End']) {
    await page.keyboard.press(key)
    await page.waitForTimeout(19)
  }
  await page.keyboard.press('Enter')
  await clean()
  assert.equal(JSON.parse(await lists.first().getAttribute('data-model')).at(-1).id, 'r0')
  assert.equal(await ghost.count(), 0)
  console.log('Live 160ms reversals and immediate placement stayed disjoint')

  await load('table-multirow')
  await grips.first().click()
  const widths = (parent) =>
    Array.from(
      parent.querySelectorAll('tr[data-row="r0"] td'),
      (cell) => cell.getBoundingClientRect().width
    )
  const source = await ports.first().evaluate(widths)
  const clone = await ghost.evaluate(widths)
  assert.equal(source.length, 5)
  assert.equal(clone.length, source.length)
  for (let i = 0; i < source.length; i++)
    assert.ok(Math.abs(source[i] - clone[i]) <= 1, JSON.stringify({ source, clone }))
  await clean()
  console.log('Table cell widths and multirow layout survived cloning')
} finally {
  try {
    await browser?.close()
  } finally {
    await server.close()
  }
}
