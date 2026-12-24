import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'pick-place-controls-'))
const bombadil = resolve('node_modules/.bin/bombadil')
const cases = {
  no_row_overlap: "rows[1].style.marginTop='-3px'",
  single_bounded_ghost: 'document.body.append(ghost)',
  no_jump_on_pick: `
    surface.dataset.status='picking'
    surface.dataset.selected='["a"]'
    surface.dataset.untouched='true'
    surface.dataset.origin='0'
    surface.dataset.destination='1'
    rows[0].dataset.pickPlace='source'
    rows[0].style.opacity='0'
    rows[0].firstElementChild.setAttribute('aria-pressed','true')
    document.body.append(ghost)
  `,
  order_and_key_conservation: "rows[1].dataset.row='a'",
  clean_teardown_on_idle: "surface.dataset.restore='[]'",
  scroll_containment: "surface.dataset.outerLock='1'",
  focus_and_aria_consistency: 'rows[1].firstElementChild.tabIndex=0',
}

const doc = (mutation) => {
  const keys = ['a', 'b']
  const model = JSON.stringify(keys.map((id) => ({ id, group: false, parent: null })))
  return `<!doctype html><title>Invariant control</title><link rel="icon" href="data:,">
    <style>[data-row]{display:flex;height:42px} [data-body]{flex:1}</style>
    <main data-ready="1" data-outer>
    <section data-surface="one" data-status="idle" data-depth="0"
      data-model='${model}' data-preview='${model}' data-selected="[]">
    <div data-port>
    ${keys.map((id, i) => `<div data-row="${id}"><button data-pick-place-handle="" tabindex="${-i}" aria-pressed="false">Move ${id}</button><span data-body>${id}</span></div>`).join('')}
    </div></section></main>
    <script>
    const surface=document.querySelector('section')
    const rows=surface.querySelectorAll('[data-row]')
    const ghost=document.createElement('div')
    ghost.dataset.pickPlace='ghost'
    ghost.dataset.pickPlaceActive=''
    ghost.inert=true
    ghost.setAttribute('aria-hidden','true')
    ghost.style='position:fixed;inset:8px 8px auto;height:42px;pointer-events:none'
    ${mutation}
    </script>`
}

try {
  for (const [name, mutation] of Object.entries({ healthy: '', ...cases })) {
    const file = join(dir, name + '.html')
    const trace = join(dir, name + '.bin')
    writeFileSync(file, doc(mutation))
    const args = [
      'browser',
      'test',
      '--headless',
      '--no-screenshots',
      '--time-limit',
      '3s',
      '--exit-on-violation',
      '--output-path',
      trace,
      pathToFileURL(file).href,
      'bombadil/specification.ts',
    ]
    const result = spawnSync(bombadil, args, { encoding: 'utf8', timeout: 20_000 })
    const log = result.stdout + result.stderr
    assert.equal(result.status, name === 'healthy' ? 0 : 2, log)
    if (name !== 'healthy') {
      const failures = [...log.matchAll(/(\w+) was violated/g)].map((match) => match[1])
      assert.deepEqual(failures, [name], log)
    }
    console.log(name === 'healthy' ? 'Healthy control passed' : 'Detected ' + name)
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
