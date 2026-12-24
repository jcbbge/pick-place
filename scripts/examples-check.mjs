import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { serveFixtures } from './fixture-server.mjs'

export async function checkExamples(base) {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }
  )
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text())
    })
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(4500)
    const first = page.locator('[data-fixture-instance]').first()
    const grips = (list = first) => list.locator('[data-pick-place-handle]')
    const labels = (list = first) =>
      list.locator('[data-label]').evaluateAll((rows) => rows.map((row) => row.dataset.label))
    const saves = async (list = first) => Number(await list.getByTestId('saves').textContent())
    const focused = (row) => row.evaluate((el) => el === document.activeElement)
    const status = (list = first) => list.getByTestId('status').textContent()
    const ghost = page.locator('[data-pick-place=ghost]')
    const key = (value) => page.keyboard.press(value)
    const scroll = async () => {
      await first.getByTestId('scroller').evaluate((el) => {
        el.scrollTop += 250
      })
      await page.waitForSelector('[data-pick-place=displaced]')
    }
    const check = async (name, fixture, run) => {
      await page.setViewportSize({ width: 1100, height: 900 })
      await page.emulateMedia({
        reducedMotion: name === 'reduced-motion' ? 'reduce' : 'no-preference',
      })
      await page.goto(base + '/?fixture=' + fixture)
      await grips().first().waitFor()
      await run(await labels())
      assert.equal(await ghost.count(), 0)
      assert.deepEqual(errors, [])
      console.log('Example passed', name)
    }
    await check('long', 'long', async (before) => {
      await grips().nth(1).click()
      assert.equal(await ghost.count(), 1)
      assert.equal(await ghost.getAttribute('aria-hidden'), 'true')
      const top = (await ghost.boundingBox()).y
      await scroll()
      assert.ok(Math.abs((await ghost.boundingBox()).y - top) <= 1)
      assert.ok(
        await first
          .locator('[data-pick-place=displaced]')
          .first()
          .evaluate((el) => getComputedStyle(el).transform !== 'none')
      )
      assert.match(await status(), /^status=picking/)
      assert.ok(Number(/dest=(\d+)/.exec(await status())[1]) > 2)
      await first.getByRole('button', { name: 'Place', exact: true }).click()
      const after = await labels()
      assert.notEqual(after[1], before[1])
      assert.deepEqual(
        after.filter((x) => x !== before[1]),
        before.filter((x) => x !== before[1])
      )
      assert.equal(await saves(), 1)
    })
    await check('cancel', 'long', async (before) => {
      await grips().nth(2).click()
      await scroll()
      await key('Escape')
      assert.equal(await first.locator('[data-pick-place]').count(), 0)
      assert.deepEqual(await labels(), before)
      assert.equal(await saves(), 0)
      assert.match(await status(), /^status=idle/)
    })
    await check('resize', 'long', async (before) => {
      await grips().nth(1).click()
      await page.setViewportSize({ width: 390, height: 800 })
      await page.waitForFunction(() => {
        const box = (selector) => document.querySelector(selector)?.getBoundingClientRect()
        return (
          Math.abs(
            box('[data-pick-place=ghost]')?.width - box('[data-pick-place=source]')?.width
          ) <= 1
        )
      })
      await key('ArrowDown')
      await key('Enter')
      assert.equal(await saves(), 1)
      assert.notDeepEqual(await labels(), before)
    })
    await check('short', 'short', async (before) => {
      const top = () => first.getByTestId('scroller').evaluate((el) => el.scrollTop)
      const start = await top()
      await grips().first().click()
      await key('ArrowDown')
      await key('ArrowDown')
      assert.match(await status(), /dest=3 /)
      await grips().nth(1).click()
      assert.match(await status(), /dest=2 /)
      assert.equal(await top(), start)
      await key('Enter')
      assert.deepEqual(await labels(), [before[1], before[0], before[2]])
      assert.equal(await saves(), 1)
    })
    await check('key scoping', 'long', async (before) => {
      const notes = page.getByLabel('Notes')
      await notes.fill('ab')
      for (const k of ['Enter', 'Escape', 'ArrowDown']) await key(k)
      assert.ok(await focused(notes))
      assert.equal(await notes.inputValue(), 'ab')
      assert.match(await status(), /^status=idle/)
      await grips().first().click()
      await notes.focus()
      for (const k of ['Enter', 'Escape', 'k', 'j']) await key(k)
      assert.match(await status(), /^status=picking/)
      assert.deepEqual(await labels(), before)
      assert.equal(await saves(), 0)
      await first.getByRole('button', { name: 'Cancel', exact: true }).click()
      assert.match(await status(), /^status=idle/)
    })
    await check('table', 'table', async () => {
      await first.locator('[data-label=Gamma] button').click()
      assert.equal(await ghost.locator('tr').count(), 3)
      await key('ArrowDown')
      await key('Enter')
      const ids = await first
        .locator('tr[data-item]')
        .evaluateAll((rows) => rows.map((row) => row.dataset.item))
      const blocks = ids.filter((id, i) => ids[i - 1] !== id)
      assert.equal(blocks.length, new Set(ids).size)
      assert.equal(blocks[3], 't3')
      assert.equal(ids.filter((id) => id === 't3').length, 3)
      assert.equal(await saves(), 1)
    })
    await check('two instances', 'two', async (before) => {
      const other = page.locator('[data-fixture-instance=two]')
      await grips().first().focus()
      await key('ArrowDown')
      assert.ok(await focused(grips().nth(1)))
      assert.deepEqual(
        await grips(other).evaluateAll((nodes) =>
          nodes.map((node) => node.tabIndex).filter((x) => x === 0)
        ),
        [0]
      )
      assert.equal(await grips(other).first().getAttribute('tabindex'), '0')
      await grips().first().click()
      assert.match(await status(), /^status=picking/)
      assert.match(await status(other), /^status=idle/)
      await key('Escape')
      await grips(other).first().click()
      await key('ArrowDown')
      await key('Enter')
      assert.equal(await saves(other), 1)
      assert.equal(await saves(), 0)
      assert.deepEqual(await labels(), before)
    })
    await check('reduced-motion', 'long', async () => {
      await grips().nth(1).click()
      await key('j')
      assert.equal(
        await first
          .locator('[data-pick-place=displaced]')
          .first()
          .evaluate((el) => getComputedStyle(el).transitionDuration),
        '0s'
      )
      assert.equal(await first.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
      await key('Escape')
    })
    await check('component', 'component', async (before) => {
      await grips().nth(1).focus()
      await key('Enter')
      assert.ok(await focused(grips().nth(1)))
      assert.equal(await ghost.count(), 1)
      assert.equal(await ghost.getAttribute('data-pick-place-focus'), '')
      assert.notEqual(await ghost.evaluate((el) => getComputedStyle(el).outlineStyle), 'none')
      const bar = first.locator('[data-pick-place-toolbar]')
      assert.ok(
        await bar.evaluate((el) => {
          const r = el.getBoundingClientRect()
          return (
            r.height > 0 &&
            r.top >= 0 &&
            r.bottom <= innerHeight &&
            !el.closest('[inert],[aria-hidden]')
          )
        })
      )
      assert.equal(await bar.locator('[data-pick-place-place],[data-pick-place-cancel]').count(), 2)
      await key('ArrowDown')
      await key('ArrowDown')
      assert.equal(
        await bar.locator('[data-pick-place-position]').textContent(),
        'Position 4 of 40'
      )
      await key('Enter')
      const after = await labels()
      assert.equal(after[3], before[1])
      assert.deepEqual(
        after.filter((x) => x !== before[1]),
        before.filter((x) => x !== before[1])
      )
      assert.equal(await bar.count(), 0)
      assert.ok(await focused(grips().nth(3)))
      await grips().first().click()
      await bar.locator('[data-pick-place-cancel]').click()
      assert.deepEqual(await labels(), after)
      assert.equal(await saves(), 1)
      assert.ok(await focused(grips().first()))
    })
    await check('explicit document scroller', 'window&scrolling-element', async (before) => {
      await grips().nth(12).click()
      assert.ok(await page.evaluate(() => window.scrollY > 0))
      assert.equal(await ghost.count(), 1)
      const top = (await ghost.boundingBox()).y
      await page.evaluate(() => scrollBy(0, 260))
      await page.waitForSelector('[data-pick-place=displaced]')
      assert.ok(Math.abs((await ghost.boundingBox()).y - top) <= 1)
      await key('Enter')
      assert.notEqual((await labels())[12], before[12])
      assert.equal(await saves(), 1)
    })
    await check('window', 'window', async (before) => {
      await grips().first().click()
      const top = (await ghost.boundingBox()).y
      await page.evaluate(() => scrollBy(0, 260))
      await page.waitForSelector('[data-pick-place=displaced]')
      assert.ok(Math.abs((await ghost.boundingBox()).y - top) <= 1)
      await key('Enter')
      assert.notEqual((await labels())[0], before[0])
      assert.equal(await saves(), 1)
    })
  } finally {
    await browser.close()
  }
}

const server = await serveFixtures(0, 'example')
try {
  await checkExamples(server.base)
} finally {
  await server.close()
}
