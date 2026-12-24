import {
  actions,
  extract,
  getFingerprint,
  registerCustomAction,
  weighted,
  type ActionTemplate,
} from '@antithesishq/bombadil/browser'
import { clicks, inputs, scroll, waitOnce } from '@antithesishq/bombadil/browser/defaults/actions'

const targets = extract(({ document, window }) => {
  const point = (el: Element) => {
    const r = el.getBoundingClientRect()
    const x = (Math.max(0, r.left) + Math.min(window.innerWidth, r.right)) / 2
    const y = (Math.max(0, r.top) + Math.min(window.innerHeight, r.bottom)) / 2
    const hit = document.elementFromPoint(x, y)
    return hit && el.contains(hit) ? { x, y } : null
  }
  const collect = (selector: string) =>
    Array.from(document.querySelectorAll(selector)).flatMap((el) => {
      const p = point(el)
      return p ? [{ point: p, fingerprint: getFingerprint(el) }] : []
    })
  const main = document.querySelector<HTMLElement>('main[data-ready]')
  const grip = document.activeElement?.closest('[data-pick-place-handle]')
  const owner = grip?.closest<HTMLElement>('[data-surface]')
  return {
    fixture: main?.dataset.fixture ?? '',
    saves: Array.from(document.querySelectorAll<HTMLElement>('[data-surface]')).reduce(
      (counts, list) => ({
        placed: counts.placed + Number(list.dataset.placed ?? 0),
        rejected: counts.rejected + Number(list.dataset.rejected ?? 0),
      }),
      { placed: 0, rejected: 0 }
    ),
    activity: JSON.parse(main?.dataset.activity ?? '{}') as Record<string, number>,
    grips: collect('main [data-pick-place-handle]'),
    rowBodies: collect('main [data-status="picking"] [data-body]'),
    controls: collect('main [data-action]:not(:disabled)'),
    ports: collect('main [data-port]'),
    outer: collect('main [data-sibling]'),
    focused: !!grip,
    across: owner?.dataset.axis === 'horizontal',
    picking: !!document.querySelector('main [data-status="picking"]'),
    info: Array.from(document.querySelectorAll<HTMLElement>('[data-port]')).map((port) => {
      const outer = port.closest<HTMLElement>('[data-outer]')
      const box = port.getBoundingClientRect()
      return [
        port.scrollTop,
        port.scrollLeft,
        outer?.scrollTop ?? 0,
        box.top,
        box.bottom,
        outer?.getBoundingClientRect().top ?? 0,
        port.parentElement?.dataset.outerLock ?? '',
        port.parentElement?.dataset.lockEvent ?? '',
      ]
    }),
    stats: Array.from(document.querySelectorAll<HTMLElement>('[data-surface]')).map((list) => [
      list.dataset.status ?? '',
      list.dataset.destination ?? '',
      list.dataset.selected ?? '',
      list.dataset.result ?? '',
    ]),
  }
})

const burst = registerCustomAction('burst', async (doc, win, sequence: string[], pause: number) => {
  for (const raw of sequence) {
    const grip = doc.activeElement
    if (!grip?.matches('[data-pick-place-handle]')) break
    const shiftKey = raw.startsWith('+')
    const key = shiftKey ? raw.slice(1) : raw
    grip.dispatchEvent(
      new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })
    )
    await new Promise<void>((done) => win.setTimeout(done, pause))
  }
})

const gripClicks = actions(() => targets.current.grips.map((Click) => ({ Click })))
const rowClicks = actions(() => targets.current.rowBodies.map((Click) => ({ Click })))
const controls = actions(() => targets.current.controls.map((Click) => ({ Click })))
const keys = actions(() => {
  const { focused, across, picking } = targets.current
  if (!focused) return []
  const prev = across ? 37 : 38
  const next = across ? 39 : 40
  const plain = [prev, next, 74, 75, 13, 32, 36, 35, ...(picking ? [27] : [13, 32])]
  return [
    ...plain.map((code) => ({ PressKey: { code } })),
    ...[prev, next, 74, 75, 13].map((code) => ({ PressKey: { code, shift: true } })),
  ]
})
const bursts = actions(() => {
  const { focused, across } = targets.current
  if (!focused) return []
  const prev = across ? 'ArrowLeft' : 'ArrowUp'
  const next = across ? 'ArrowRight' : 'ArrowDown'
  return [
    burst([next, next, prev, 'j', 'k', next], 15),
    burst(['End', 'Home', 'End', prev, prev, next], 24),
    burst(['+Enter', '+J', '+J', '+Enter', 'j', 'k'], 40),
    burst(['+' + prev, '+Enter', '+' + next, '+Enter', 'End'], 20),
    burst(['j', prev, 'k', 'Enter', 'Enter', 'Escape'], 32),
  ]
})
const wheels = (area: 'ports' | 'outer') =>
  actions(() =>
    targets.current[area].flatMap(({ point: origin }): ActionTemplate[] =>
      [-1, 1].flatMap((direction) => [
        { Scroll: { origin, delta: { x: 0, y: direction * 96 } } },
        { Scroll: { origin, delta: { x: 0, y: direction * 310 } } },
        ...(area === 'ports' ? [{ Scroll: { origin, delta: { x: direction * 145, y: 0 } } }] : []),
      ])
    )
  )
const resize = actions(() => [{ SetViewport: { width: [390, 1360], height: [580, 970] } }])
export const interactions = weighted([
  [16, gripClicks],
  [8, rowClicks],
  [8, controls],
  [18, keys],
  [6, bursts],
  [12, wheels('ports')],
  [3, wheels('outer')],
  [4, resize],
  [5, clicks],
  [2, inputs],
  [3, scroll],
  [3, waitOnce],
])
