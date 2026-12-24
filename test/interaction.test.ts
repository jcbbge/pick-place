import { afterEach, expect, test } from 'bun:test'
import { createRoot, createSignal, flush } from 'solid-js'
import { createPickPlace, type ReorderOperation } from '../src/index.js'

const dispose: Array<() => void> = []
afterEach(() => {
  while (dispose.length) dispose.pop()!()
  document.body.replaceChildren()
})

type Operation = ReorderOperation<string, string>

function setup(
  opts: {
    horizontal?: boolean
    overflow?: boolean
    reorder?: (op: Operation, update: (items: string[]) => void) => void | Promise<unknown>
  } = {}
) {
  return createRoot((stop) => {
    dispose.push(stop)
    const [items, setItems] = createSignal(['a', 'b', 'c', 'd'])
    const container = document.createElement('div')
    container.tabIndex = -1
    document.body.append(container)
    let top = 30
    const height = opts.overflow ? 90 : 220
    container.getBoundingClientRect = () => new DOMRect(10, top, 320, height)
    Object.defineProperties(container, {
      clientHeight: { value: height },
      scrollHeight: { value: Math.max(200, height) },
      clientWidth: { value: 320 },
      scrollWidth: { value: 320 },
    })
    const operations: Operation[] = []
    const pp = createPickPlace({
      items,
      getKey: (key) => key,
      orientation: opts.horizontal ? 'horizontal' : 'vertical',
      scrollContainer: () => container,
      onReorder: (op) => {
        operations.push(op)
        if (opts.reorder) return opts.reorder(op, setItems)
        setItems(op.items)
      },
    })
    const rows = items().map((key) => {
      const row = document.createElement('div')
      const button = document.createElement('button')
      row.append(button)
      container.append(row)
      row.getBoundingClientRect = () => {
        const i = items().indexOf(key)
        return opts.horizontal
          ? new DOMRect(10 + i * 80 - container.scrollLeft, top, 80, 40)
          : new DOMRect(10, top + i * 50 - container.scrollTop, 320, 50)
      }
      pp.item(key)(row)
      const handle = pp.handle(key)
      handle.ref(button)
      button.addEventListener('click', handle.onClick)
      button.addEventListener('focus', handle.onFocus)
      button.addEventListener('keydown', handle.onKeyDown)
      return { row, button, handle }
    })
    flush()
    const press = (i: number, key: string, options: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', {
        key,
        cancelable: true,
        bubbles: true,
        ...options,
      })
      rows[i]!.button.dispatchEvent(event)
      flush()
      return event.defaultPrevented
    }
    const wheel = (deltaY: number, extra: WheelEventInit = {}) => {
      const event = new WheelEvent('wheel', { deltaY, cancelable: true, bubbles: true, ...extra })
      for (const [property, value] of Object.entries(extra))
        Object.defineProperty(event, property, { value })
      container.dispatchEvent(event)
      flush()
      return event.defaultPrevented
    }
    return {
      pp,
      container,
      rows,
      press,
      wheel,
      operations,
      items,
      setItems,
      stop,
      shift: (y: number) => {
        top = y
      },
    }
  })
}

for (const horizontal of [false, true]) {
  test(
    (horizontal ? 'horizontal' : 'vertical') +
      ' keyboard navigation, boundary keys and shift selection',
    () => {
      const { rows, press, pp, operations } = setup({ horizontal })
      rows[0]!.button.focus()
      rows[1]!.button.disabled = true
      expect(press(0, 'j')).toBe(true)
      expect(document.activeElement).toBe(rows[2]!.button)
      press(2, 'End')
      expect(document.activeElement).toBe(rows[3]!.button)
      press(3, 'Home')
      expect(document.activeElement).toBe(rows[0]!.button)
      press(0, 'Enter', { shiftKey: true })
      press(0, 'J', { shiftKey: true })
      expect(document.activeElement).toBe(rows[2]!.button)
      press(2, 'Enter', { shiftKey: true })
      expect(pp.pickedKeys()).toEqual(['a', 'c'])
      press(2, 'K', { shiftKey: true })
      expect(document.activeElement).toBe(rows[0]!.button)
      press(0, 'End')
      expect(pp.previewKeys()).toEqual(['b', 'd', 'a', 'c'])
      press(0, 'k')
      expect(pp.destination()).toBe(1)
      press(0, 'Home')
      expect(pp.destination()).toBe(0)
      press(0, 'j')
      press(0, ' ', { repeat: true })
      expect(operations).toHaveLength(0)
      expect(press(0, ' ')).toBe(false)
      expect(operations).toHaveLength(0)
      rows[0]!.button.click()
      flush()
      expect(operations.map((op) => op.keys)).toEqual([['b', 'a', 'c', 'd']])
      expect(rows.filter((r) => r.handle.tabindex === 0)).toHaveLength(1)
    }
  )
}

test('ordinary input, shortcuts, composition and cancelled events are untouched', () => {
  const { rows, pp, press } = setup()
  expect(press(0, ' ')).toBe(false)
  expect(pp.status()).toBe('idle')
  rows[0]!.button.click()
  flush()
  for (const mods of [
    { altKey: true },
    { metaKey: true },
    { ctrlKey: true },
    { isComposing: true },
  ]) {
    expect(press(0, 'j', mods)).toBe(false)
  }
  const input = document.createElement('input')
  rows[0]!.button.append(input)
  const e = new KeyboardEvent('keydown', { key: 'j', bubbles: true, cancelable: true })
  input.dispatchEvent(e)
  expect(e.defaultPrevented).toBe(false)
  const blocked = new KeyboardEvent('keydown', { key: 'j', bubbles: true, cancelable: true })
  blocked.preventDefault()
  rows[0]!.button.dispatchEvent(blocked)
  flush()
  expect(pp.destination()).toBe(0)
  expect(press(0, 'Escape')).toBe(true)
  expect(pp.status()).toBe('idle')
})

test('Space on another grip after a shift move places instead of choosing that row', () => {
  const { rows, pp, press, operations } = setup()
  rows[0]!.button.focus()
  press(0, 'Enter')
  press(0, 'End')
  press(0, 'J', { shiftKey: true })
  expect(document.activeElement).toBe(rows[1]!.button)
  expect(press(1, ' ')).toBe(true)
  expect(pp.status()).toBe('idle')
  expect(operations.map((op) => op.keys)).toEqual([['b', 'c', 'd', 'a']])
})

test('short-list wheel steps are contained, zoom is ignored and listeners are released', async () => {
  const { pp, wheel, press, container } = setup()
  container.style.setProperty('overscroll-behavior-y', 'auto')
  expect(wheel(100)).toBe(false)
  press(0, 'Enter')
  expect(wheel(100, { ctrlKey: true })).toBe(false)
  expect(wheel(80)).toBe(true)
  expect(pp.destination()).toBe(1)
  expect(wheel(-100)).toBe(true)
  expect(pp.destination()).toBe(0)
  expect(wheel(-100)).toBe(true)
  press(0, 'Escape')
  await new Promise(requestAnimationFrame)
  expect(wheel(80)).toBe(false)
  expect(container.style.getPropertyValue('overscroll-behavior-y')).toBe('auto')
  expect(container.style.getPropertyValue('overflow-anchor')).toBe('')
})

test('scrolling back to the original offset restores the original destination', async () => {
  const { pp, press, container } = setup({ overflow: true })
  press(0, 'Enter')
  for (const y of [100, 0]) {
    container.scrollTop = y
    container.dispatchEvent(new Event('scroll'))
    await new Promise(requestAnimationFrame)
    flush()
    expect(pp.destination()).toBe(y / 50)
  }
})

test('starting a different list cancels the former pick without moving either model', () => {
  const a = setup(),
    b = setup()
  a.press(1, 'Enter')
  a.press(1, 'End')
  b.rows[2]!.button.click()
  flush()
  expect(a.pp.status()).toBe('idle')
  expect(b.pp.status()).toBe('picking')
  expect(document.querySelectorAll('[data-pick-place=ghost]')).toHaveLength(1)
  expect(document.activeElement).toBe(b.rows[2]!.button)
  expect(a.operations).toEqual([])
  expect(b.operations).toEqual([])
})

test('focus appearance belongs to the consumer and ghost controls do not duplicate source identity', () => {
  const { press, rows } = setup()
  const first = rows[0]!
  first.row.style.cssText = 'opacity:0.73;transform:scale(1);transition:color 50ms;--local:23px'
  first.button.id = 'grip'
  first.button.setAttribute('aria-pressed', 'true')
  first.button.tabIndex = 0
  first.button.focus()
  press(0, 'Enter')
  const ghost = document.querySelector<HTMLElement>('[data-pick-place=ghost]')!
  expect(ghost.hasAttribute('data-pick-place-active')).toBe(true)
  expect(ghost.hasAttribute('data-pick-place-focus')).toBe(true)
  expect(ghost.style.outline).toBe('')
  expect(ghost.querySelector('[id],[tabindex],[aria-pressed]')).toBeNull()
  press(0, 'j')
  press(0, 'Escape')
  expect(first.row.style.opacity).toBe('0.73')
  expect(first.row.style.transform).toBe('scale(1)')
  expect(first.row.style.transition).toBe('color 50ms')
  expect(first.row.style.getPropertyValue('--local')).toBe('23px')
})

test('a consumer ghost style overrides a scoped property without copying global defaults', () => {
  const { rows, press } = setup()
  const sheet = document.createElement('style')
  sheet.textContent =
    'body { --global-ring: blue } [data-pick-place="ghost"] { --local-ring: gold }'
  document.body.append(sheet)
  rows[0]!.row.style.setProperty('--local-ring', 'purple')
  rows[0]!.row.style.setProperty('--spacing', '15px')
  press(0, 'Enter')
  const ghost = document.querySelector<HTMLElement>('[data-pick-place=ghost]')!
  expect(ghost.style.getPropertyValue('--global-ring')).toBe('')
  expect(getComputedStyle(ghost).getPropertyValue('--local-ring').trim()).toBe('gold')
  expect(getComputedStyle(ghost).getPropertyValue('--spacing').trim()).toBe('15px')
  press(0, 'Escape')
})

test('a save rejection rolls back the preview and a pending pick cannot commit twice', async () => {
  const save = Promise.withResolvers<void>()
  const { pp, press, operations, rows } = setup({ reorder: () => save.promise })
  press(0, 'Enter')
  press(0, 'End')
  press(0, 'Enter')
  expect(pp.status()).toBe('pending')
  expect(pp.pick('d')).toBe(false)
  press(2, 'Enter')
  expect(operations).toHaveLength(1)
  expect(pp.previewKeys()).toEqual(['b', 'c', 'd', 'a'])
  expect(rows.every((r) => r.row.style.transition === 'none')).toBe(true)
  save.reject('refused')
  await Promise.resolve()
  flush()
  expect(pp.status()).toBe('idle')
  expect(pp.error()?.kind).toBe('reorder-failed')
  expect(pp.previewKeys()).toEqual(['a', 'b', 'c', 'd'])
  expect(rows.every((r) => r.row.style.transform === '')).toBe(true)
})

test('a synchronous model flush inside onReorder is atomic and cannot reenter place', () => {
  const { pp, press, operations } = setup({
    reorder: (op, update) => {
      update(op.items)
      flush()
      pp.place()
    },
  })
  press(0, 'Enter')
  press(0, 'j')
  expect(() => pp.place()).not.toThrow()
  flush()
  expect(pp.status()).toBe('idle')
  expect(pp.error()).toBeUndefined()
  expect(operations).toHaveLength(1)
  expect(pp.previewKeys()).toEqual(['b', 'a', 'c', 'd'])
})

test('an ancestor moving the list entirely off screen ends the pick without saving', () => {
  const { pp, press, operations, shift } = setup()
  press(0, 'Enter')
  shift(-400)
  document.dispatchEvent(new Event('scroll', { bubbles: true }))
  flush()
  expect(pp.status()).toBe('idle')
  expect(operations).toHaveLength(0)
  expect(document.querySelector('[data-pick-place=ghost]')).toBeNull()
})

test('a fractional wheel hit at the padding edge scrolls the list instead of its ancestor', () => {
  const { pp, press, container, wheel } = setup({ overflow: true })
  press(1, 'Enter')
  expect(wheel(50, { clientX: 100, clientY: 119.75 })).toBe(true)
  expect(container.scrollTop).toBe(50)
  container.dispatchEvent(new Event('scroll'))
  flush()
  expect(pp.destination()).toBe(2)
  expect(wheel(25, { clientX: 100, clientY: 58 })).toBe(false)
})

test('inner inputs do not release ongoing outer momentum, but an outer wheel takes over', () => {
  const { pp, press, container, wheel } = setup({ overflow: true })
  const outer = document.createElement('div')
  outer.style.overflowY = 'auto'
  const banner = document.createElement('button')
  document.body.append(outer)
  outer.append(banner, container)
  const scroll = (top: number) => {
    outer.scrollTop = top
    outer.dispatchEvent(new Event('scroll'))
  }
  scroll(35)
  press(0, 'Enter')
  scroll(36)
  expect(outer.scrollTop).toBe(35)
  banner.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }))
  scroll(37)
  expect(outer.scrollTop).toBe(35)
  wheel(0, { deltaX: -145 })
  scroll(38)
  expect(outer.scrollTop).toBe(35)
  press(0, 'j')
  scroll(39)
  expect(outer.scrollTop).toBe(35)
  expect(pp.destination()).toBe(1)
  banner.dispatchEvent(new WheelEvent('wheel', { deltaY: 22, bubbles: true }))
  scroll(57)
  expect(outer.scrollTop).toBe(57)
})

test('residual scroll before the first gesture keeps the ghost at the unmodified source', () => {
  const { pp, press, container, rows } = setup({ overflow: true })
  press(1, 'Enter')
  const ghost = document.querySelector<HTMLElement>('[data-pick-place=ghost]')!
  for (const offset of [1, 2, 3, 4]) {
    container.scrollTop = offset
    container.dispatchEvent(new Event('scroll'))
    flush()
    expect(pp.destination()).toBe(1)
    expect(parseFloat(ghost.style.top)).toBe(rows[1]!.row.getBoundingClientRect().top)
  }
})

test('choosing a noninteractive row restores keyboard control from a focusable viewport', () => {
  const { pp, press, container, rows } = setup()
  rows[0]!.button.focus()
  press(0, 'Enter')
  container.focus()
  rows[2]!.row.click()
  flush()
  expect(pp.destination()).toBe(2)
  expect(document.activeElement).toBe(rows[0]!.button)
  press(0, 'k')
  expect(pp.destination()).toBe(1)
})

test('cleanup preserves an author-supplied transition longhand and its priority', () => {
  const { rows, press } = setup()
  const el = rows[1]!.row
  el.style.setProperty('transition-duration', '1s', 'important')
  press(0, 'Enter')
  press(0, 'j')
  press(0, 'Escape')
  expect(el.style.getPropertyValue('transition-duration')).toBe('1s')
  expect(el.style.getPropertyPriority('transition-duration')).toBe('important')
})

test('modified native clicks do not pick or place a grip', () => {
  const { rows, press, pp, operations } = setup()
  const gesture = () => {
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    Object.defineProperty(click, 'metaKey', { value: true })
    rows[0]!.button.dispatchEvent(click)
    flush()
  }
  gesture()
  expect(pp.status()).toBe('idle')
  press(0, 'Enter')
  press(0, 'j')
  gesture()
  expect(pp.status()).toBe('picking')
  expect(operations).toHaveLength(0)
})

test('the roving stop skips structural rows without a grip', () => {
  const { pp, rows, setItems, container, press } = setup()
  const separator = document.createElement('div')
  container.prepend(separator)
  pp.item('divider')(separator)
  setItems(['divider', 'a', 'b', 'c', 'd'])
  flush()
  expect(rows.map((r) => r.handle.tabindex)).toEqual([0, -1, -1, -1])
  rows[2]!.button.focus()
  press(2, 'Home')
  expect(document.activeElement).toBe(rows[0]!.button)
  rows[1]!.button.focus()
  flush()
  expect(rows.map((r) => r.handle.tabindex)).toEqual([-1, 0, -1, -1])
})

test('the tab stop follows a dynamically disabled handle', async () => {
  const { rows } = setup()
  const [first, second, third] = rows
  expect(first!.handle.tabindex).toBe(0)
  first!.button.disabled = true
  await new Promise(requestAnimationFrame)
  flush()
  expect(first!.handle.tabindex).toBe(-1)
  expect(second!.handle.tabindex).toBe(0)
  second!.button.setAttribute('aria-disabled', 'true')
  await new Promise(requestAnimationFrame)
  flush()
  expect(third!.handle.tabindex).toBe(0)
})

test('an immediate second move cannot be cleared by the first placement frame', async () => {
  const { rows, pp, press, items } = setup()
  press(0, 'Enter')
  press(0, 'End')
  press(0, 'Enter')
  expect(items()).toEqual(['b', 'c', 'd', 'a'])
  expect(pp.pick('b')).toBe(true)
  flush()
  await new Promise(requestAnimationFrame)
  flush()
  expect(pp.pickedKeys()).toEqual(['b'])
  expect(rows[1]!.row.dataset.pickPlace).toBe('source')
  expect(document.querySelectorAll('[data-pick-place=ghost]')).toHaveLength(1)
})

test('a model deletion interrupts an active move and removes stale registration', () => {
  const { rows, pp, press, setItems, operations } = setup()
  press(2, 'Enter')
  press(2, 'Home')
  setItems(['a', 'b', 'd'])
  rows[2]!.row.remove()
  flush()
  expect(pp.status()).toBe('idle')
  expect(pp.previewKeys()).toEqual(['a', 'b', 'd'])
  expect(document.querySelector('[data-pick-place=ghost]')).toBeNull()
  expect(operations).toHaveLength(0)
})
