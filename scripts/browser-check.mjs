import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

export async function checkBrowser(directory) {
  const server = await preview({
    root: directory,
    configFile: false,
    logLevel: 'warn',
    preview: { host: '127.0.0.1', port: 0, strictPort: true },
  })
  let browser
  try {
    const port = server.httpServer.address().port
    browser = await chromium.launch(
      process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }
    )
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text())
    })
    page.setDefaultTimeout(5000)
    await page.goto('http://127.0.0.1:' + port)
    const lists = page.locator('main [data-pick-place-list]')
    await lists.first().waitFor()
    assert.equal(await lists.count(), 2)
    const first = lists.first()
    await first.locator('[data-pick-place-handle]').first().focus()
    await page.keyboard.press('Space')
    const ghost = page.locator('[data-pick-place=ghost]')
    assert.equal(await ghost.count(), 1)
    assert.ok(await ghost.evaluate((el) => getComputedStyle(el).outlineStyle !== 'none'))
    await page.keyboard.press('j')
    await first.locator('[data-pick-place-place]').click()
    assert.deepEqual(await first.locator('b').allTextContents(), ['Beta', 'Alpha'])
    const second = lists.nth(1)
    await second.locator('[data-pick-place-handle]').nth(1).click()
    await page.keyboard.press('Home')
    await second.locator('[data-pick-place-cancel]').click()
    assert.deepEqual(await second.locator('i').allTextContents(), ['Section', 'Gamma'])
    assert.equal(await ghost.count(), 0)
    assert.deepEqual(errors, [])
    console.log('Installed JSX lists and optional CSS passed in Chrome')
  } finally {
    try {
      await browser?.close()
    } finally {
      await server.close()
    }
  }
}
