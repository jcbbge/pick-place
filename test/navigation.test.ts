import { afterEach, expect, test } from 'bun:test'
import { createRoot, createSignal, flush } from 'solid-js'
import { render } from '@solidjs/web'
import { createPickPlace } from '../src/controller.js'
import { GroupedPickPlaceList, PickPlaceList } from '../src/list.js'
import type { GroupedEntry, GroupedReorderOperation } from '../src/groups.js'
import type { GroupedPickPlace } from '../src/groupedController.js'
import type { ReorderOperation } from '../src/types.js'

let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  document.body.replaceChildren()
})

function setup(orientation?: 'horizontal') {
  return createRoot((stop) => {
    dispose = stop
    const horizontal = orientation === 'horizontal'
    const [items, setItems] = createSignal(['a', 'b', 'c'])
    const moves: ReorderOperation<string, string>[] = []
    const container = document.createElement('div')
    document.body.append(container)
    const sizes = horizontal ? [80, 130, 90] : [30, 55, 40]
    const start = horizontal ? 50 : 100
    Object.defineProperty(container, 'getBoundingClientRect', {
      value: () => new DOMRect(50, 100, 400, 300),
    })
    const pp = createPickPlace({
      items,
      getKey: (id) => id,
      orientation,
      scrollContainer: () => container,
      viewportBounds: horizontal ? () => ({ start: 90, end: 450 }) : undefined,
      onReorder: (operation) => {
        moves.push(operation)
        setItems(operation.items)
      },
    })
    let offset = 0
    const rows = items().map((id, index) => {
      const row = document.createElement('div')
      const position = start + offset
      offset += sizes[index]!
      Object.defineProperty(row, 'getBoundingClientRect', {
        configurable: true,
        value: () =>
          horizontal
            ? new DOMRect(position - container.scrollLeft, 100, sizes[index]!, 30)
            : new DOMRect(50, position - container.scrollTop, 80, sizes[index]!),
      })
      const button = document.createElement('button')
      row.append(button)
      container.append(row)
      pp.item(id)(row)
      const handle = pp.handle(id)
      handle.ref(button)
      button.addEventListener('click', handle.onClick)
      button.addEventListener('keydown', handle.onKeyDown)
      button.addEventListener('focus', handle.onFocus)
      return { row, button, handle }
    })
    flush()
    return { pp, rows, moves, container, setItems }
  })
}

function key(element: HTMLElement, value: string, modifiers: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key: value,
    bubbles: true,
    cancelable: true,
    ...modifiers,
  })
  element.dispatchEvent(event)
  flush()
  return event
}

test('Shift+Enter picks noncontiguous rows and Enter places one ordered block', () => {
  const { pp, rows, moves } = setup()
  rows[2]!.button.focus()
  expect(key(rows[2]!.button, 'Enter', { shiftKey: true }).defaultPrevented).toBe(true)
  expect(pp.pickedKeys()).toEqual(['c'])
  key(rows[2]!.button, 'ArrowUp', { shiftKey: true })
  expect(document.activeElement).toBe(rows[1]!.button)
  key(rows[1]!.button, 'ArrowUp', { shiftKey: true })
  key(rows[0]!.button, 'Enter', { shiftKey: true })
  expect(pp.pickedKeys()).toEqual(['a', 'c'])
  expect(rows.map(({ handle }) => handle['aria-pressed'])).toEqual(['true', 'false', 'true'])
  expect(document.querySelector('[data-pick-place="ghost"]')?.children).toHaveLength(2)
  expect(document.querySelector('[data-pick-place-status]')?.textContent).toContain('2 items')
  key(rows[0]!.button, 'ArrowDown')
  expect(pp.previewKeys()).toEqual(['b', 'a', 'c'])
  key(rows[0]!.button, 'Enter')
  expect(moves).toEqual([
    {
      key: 'a',
      fromIndex: 0,
      toIndex: 1,
      keysMoved: ['a', 'c'],
      fromIndexes: [0, 2],
      keys: ['b', 'a', 'c'],
      items: ['b', 'a', 'c'],
    },
  ])
})

test('contiguous picks toggle off, cancel when empty, and Escape restores all sources', () => {
  const { pp, rows, moves } = setup()
  const toggle = (i: number) => key(rows[i]!.button, 'Enter', { shiftKey: true })
  toggle(1)
  toggle(0)
  expect(pp.pickedKeys()).toEqual(['a', 'b'])
  key(rows[0]!.button, 'ArrowDown')
  expect(pp.previewKeys()).toEqual(['c', 'a', 'b'])
  toggle(0)
  expect(pp.pickedKeys()).toEqual(['b'])
  expect(rows[0]!.row.style.opacity).toBe('')
  toggle(1)
  expect(pp.status()).toBe('idle')
  expect(pp.pickedKeys()).toEqual([])
  toggle(0)
  toggle(1)
  key(rows[2]!.button, 'Escape')
  expect(pp.previewKeys()).toEqual(['a', 'b', 'c'])
  expect(rows.every(({ row }) => row.style.opacity === '')).toBe(true)
  expect(moves).toEqual([])
})

test('the grouped drop-in list moves a header with its child and cancels on a membership-only change', () => {
  const root = document.createElement('div')
  document.body.append(root)
  const [entries, setEntries] = createSignal<readonly GroupedEntry<string>[]>([
    { kind: 'group', id: 'g', parentGroupId: null },
    { kind: 'group', id: 's', parentGroupId: 'g' },
    { kind: 'item', id: 'a', groupId: 's' },
    { kind: 'group', id: 'h', parentGroupId: null },
  ])
  let pp!: GroupedPickPlace<GroupedEntry<string>, string>
  const moves: GroupedReorderOperation<GroupedEntry<string>, string>[] = []
  dispose = render(
    () =>
      GroupedPickPlaceList({
        get entries() {
          return entries()
        },
        controllerRef: (controller) => {
          pp = controller
        },
        onReorder: (operation) => {
          moves.push(operation)
          setEntries(operation.entries)
        },
        children: (entry) => entry().id,
      }),
    root
  )
  flush()
  const grip = (id: string) => root.querySelector<HTMLButtonElement>(`[aria-label="Move ${id}"]`)!
  grip('s').focus()
  key(grip('s'), 'Enter')
  expect(pp.setDropSlot({ groupId: 's', beforeId: null })).toBe(false)
  key(grip('s'), 'ArrowDown')
  key(grip('s'), 'ArrowDown')
  expect(pp.destinationSlot()).toEqual({ groupId: 'h', beforeId: null })
  expect(document.querySelector('[data-pick-place="ghost"]')?.children).toHaveLength(2)
  expect(root.querySelector('[data-pick-place-drop-group]')).toBe(grip('h').closest('li'))
  key(grip('s'), 'Enter')
  expect(moves[0]?.entries).toEqual([
    { kind: 'group', id: 'g', parentGroupId: null },
    { kind: 'group', id: 'h', parentGroupId: null },
    { kind: 'group', id: 's', parentGroupId: 'h' },
    { kind: 'item', id: 'a', groupId: 's' },
  ])
  expect(document.activeElement).toBe(grip('s'))
  key(grip('a'), 'Enter')
  setEntries(
    entries().map((entry) => (entry.id === 'a' ? { kind: 'item', id: 'a', groupId: 'h' } : entry))
  )
  flush()
  expect(pp.ordered().map((entry) => entry.id)).toEqual(['g', 'h', 's', 'a'])
  expect(pp.status()).toBe('idle')
  expect(document.querySelector('[data-pick-place="ghost"]')).toBeNull()
  expect(moves).toHaveLength(1)
})

function groupedRows() {
  const root = document.createElement('div')
  document.body.append(root)
  const entries: GroupedEntry<string>[] = [
    { kind: 'group', id: 'g', parentGroupId: null },
    { kind: 'item', id: 'a', groupId: 'g' },
    { kind: 'item', id: 'b', groupId: 'g' },
    { kind: 'group', id: 'h', parentGroupId: null },
    { kind: 'item', id: 'c', groupId: 'h' },
  ]
  let pp!: GroupedPickPlace<GroupedEntry<string>, string>
  dispose = render(
    () =>
      GroupedPickPlaceList({
        entries,
        maxDepth: 1,
        controllerRef: (value) => {
          pp = value
        },
        onReorder: () => {},
        children: (entry) => entry().id,
      }),
    root
  )
  flush()
  const grip = (id: string) => root.querySelector<HTMLButtonElement>(`[aria-label="Move ${id}"]`)!
  const body = (id: string) => {
    grip(id).closest('li')!.click()
    flush()
  }
  return { pp, grip, body }
}

test('choosing a grouped neighbour moves in the same direction as a flat row', () => {
  const { pp, grip, body } = groupedRows()
  grip('a').click()
  body('b')
  expect(pp.previewKeys()).toEqual(['g', 'b', 'a', 'h', 'c'])
  expect(pp.destinationSlot()).toEqual({ groupId: 'g', beforeId: null })
  pp.cancel()
  flush()
  grip('b').click()
  body('a')
  expect(pp.destinationSlot()).toEqual({ groupId: 'g', beforeId: 'a' })
  expect(pp.previewKeys()).toEqual(['g', 'b', 'a', 'h', 'c'])
})

test('a group pointed at an ineligible child lands outside the whole target group', () => {
  const { pp, grip, body } = groupedRows()
  grip('g').click()
  body('c')
  expect(pp.destinationSlot()).toEqual({ groupId: null, beforeId: null })
  expect(pp.previewKeys()).toEqual(['h', 'c', 'g', 'a', 'b'])
  pp.cancel()
  flush()
  grip('h').click()
  body('a')
  expect(pp.destinationSlot()).toEqual({ groupId: null, beforeId: 'g' })
  expect(pp.previewKeys()).toEqual(['h', 'c', 'g', 'a', 'b'])
})

test('horizontal scrolling changes the destination under the fixed ghost without saving', async () => {
  const { pp, rows, container, moves } = setup('horizontal')
  rows[0]!.button.click()
  flush()
  const ghost = document.querySelector<HTMLElement>('[data-pick-place="ghost"]')!
  Object.defineProperty(ghost, 'getBoundingClientRect', {
    value: () => new DOMRect(parseFloat(ghost.style.left), 100, 80, 30),
  })
  container.scrollLeft = 200
  container.dispatchEvent(new Event('scroll'))
  await new Promise(requestAnimationFrame)
  flush()
  expect(pp.previewKeys()).toEqual(['b', 'c', 'a'])
  expect(ghost.style.left).toBe('90px')
  expect(moves).toEqual([])
  pp.cancel()
  flush()
  expect(pp.previewKeys()).toEqual(['a', 'b', 'c'])
})

for (const orientation of [undefined, 'horizontal'] as const) {
  const horizontal = orientation === 'horizontal'
  const previous = horizontal ? 'ArrowLeft' : 'ArrowUp'
  const next = horizontal ? 'ArrowRight' : 'ArrowDown'
  const cross = horizontal ? 'ArrowDown' : 'ArrowRight'
  const axis = horizontal ? 'horizontal' : 'default vertical'

  test(`${axis}: drop-in list forwards navigation and commits through its Place button`, () => {
    const root = document.createElement('div')
    document.body.append(root)
    const moves: string[][] = []
    dispose = render(
      () =>
        PickPlaceList({
          items: ['a', 'b', 'c'],
          getKey: (id) => id,
          orientation,
          onReorder: ({ keys }) => {
            moves.push(keys)
          },
          children: (item) => item(),
        }),
      root
    )
    flush()
    const handles = root.querySelectorAll<HTMLButtonElement>('[data-pick-place-move]')
    handles[0]!.focus()
    key(handles[0]!, next)
    expect(document.activeElement).toBe(handles[1]!)
    handles[1]!.click()
    key(handles[1]!, previous)
    expect(root.querySelector('[data-pick-place-position]')?.textContent).toBe('Position 1 of 3')
    expect(moves).toEqual([])
    root.querySelector<HTMLButtonElement>('[data-pick-place-place]')!.click()
    flush()
    expect(moves).toEqual([['b', 'a', 'c']])
  })

  test(`${axis}: idle navigation goes both directions, stops at ends and leaves other keys alone`, () => {
    const { rows, moves } = setup(orientation)
    const first = rows[0]!.button
    const second = rows[1]!.button
    first.focus()
    key(first, next)
    expect(document.activeElement).toBe(second)
    key(second, previous)
    expect(document.activeElement).toBe(first)
    key(first, previous)
    expect(document.activeElement).toBe(first)
    expect(key(first, cross).defaultPrevented).toBe(false)
    expect(key(first, next, { altKey: true, shiftKey: true }).defaultPrevented).toBe(false)
    expect(moves).toEqual([])
  })

  test(`${axis}: destination previews on the right axis, changes both ways, and saves only on Place`, () => {
    const { pp, rows, moves } = setup(orientation)
    const first = rows[0]!.button
    first.focus()
    first.click()
    flush()
    expect(pp.status()).toBe('picking')
    const ghost = document.querySelector<HTMLElement>('[data-pick-place="ghost"]')!
    expect(ghost.getAttribute('aria-hidden')).toBe('true')
    if (horizontal) expect(parseFloat(ghost.style.left)).toBeGreaterThanOrEqual(90)
    key(first, next)
    key(first, next)
    expect(pp.previewKeys()).toEqual(['b', 'c', 'a'])
    expect(rows[1]!.row.style.transform).toBe(
      horizontal ? 'translateX(-80px)' : 'translateY(-30px)'
    )
    key(first, previous)
    expect(pp.previewKeys()).toEqual(['b', 'a', 'c'])
    expect(key(first, next, { ctrlKey: true }).defaultPrevented).toBe(false)
    expect(key(first, cross).defaultPrevented).toBe(false)
    expect(moves).toEqual([])
    first.click()
    flush()
    expect(moves.map((move) => move.keys)).toEqual([['b', 'a', 'c']])
    expect(document.querySelector('[data-pick-place="ghost"]')).toBeNull()
    expect(document.activeElement).toBe(first)
  })

  test(`${axis}: Escape and external key changes cancel without saving or leaving previews`, () => {
    const { pp, rows, moves, setItems } = setup(orientation)
    rows[0]!.button.click()
    key(rows[0]!.button, next)
    key(rows[0]!.button, 'Escape')
    expect(pp.status()).toBe('idle')
    expect(pp.previewKeys()).toEqual(['a', 'b', 'c'])
    expect(rows[1]!.row.style.transform).toBe('')
    rows[0]!.button.click()
    flush()
    setItems(['a', 'c'])
    flush()
    expect(pp.status()).toBe('idle')
    expect(document.querySelector('[data-pick-place="ghost"]')).toBeNull()
    expect(moves).toEqual([])
  })
}

test('mid-transition resize reads live computed transform instead of target offset', async () => {
  const { pp, rows, container } = setup()
  const sizes = [30, 55, 40]
  const tops = [100, 130, 185]
  const liveShift = [0, 0, 0]
  const originalComputed = window.getComputedStyle
  rows.forEach(({ row }, index) => {
    Object.defineProperty(row, 'getBoundingClientRect', {
      value: () =>
        new DOMRect(50, tops[index]! + liveShift[index]! - container.scrollTop, 80, sizes[index]!),
    })
  })
  window.getComputedStyle = ((el: Element, pseudo?: string | null) => {
    const base = originalComputed.call(window, el, pseudo)
    const index = rows.findIndex((entry) => entry.row === el)
    if (index < 0) return base
    const shift = liveShift[index]!
    return new Proxy(base, {
      get(target, prop) {
        if (prop === 'transform') return shift === 0 ? 'none' : `matrix(1, 0, 0, 1, 0, ${shift})`
        const value = Reflect.get(target, prop, target)
        return typeof value === 'function' ? value.bind(target) : value
      },
    })
  }) as typeof window.getComputedStyle
  try {
    rows[0]!.button.click()
    flush()
    key(rows[0]!.button, 'ArrowDown')
    expect(rows[1]!.row.style.transform).toBe('translateY(-30px)')
    liveShift[1] = -4
    window.dispatchEvent(new Event('resize'))
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    expect(rows[1]!.row.style.transform).toBe('translateY(-30px)')
    key(rows[0]!.button, 'ArrowDown')
    expect(rows[2]!.row.style.transform).toBe('translateY(-30px)')
  } finally {
    window.getComputedStyle = originalComputed
  }
})

test('scroll-anchored layout shift above the list keeps the picked item at its origin', async () => {
  const { pp, rows, container } = setup()
  let layoutShift = 0
  const sizes = [30, 55, 40]
  const tops = [100, 130, 185]
  rows.forEach(({ row }, index) => {
    Object.defineProperty(row, 'getBoundingClientRect', {
      value: () =>
        new DOMRect(50, tops[index]! + layoutShift - container.scrollTop, 80, sizes[index]!),
    })
  })
  rows[1]!.button.click()
  flush()
  const ghost = document.querySelector<HTMLElement>('[data-pick-place="ghost"]')!
  Object.defineProperty(ghost, 'getBoundingClientRect', {
    value: () => new DOMRect(50, parseFloat(ghost.style.top), 80, 55),
  })
  expect(pp.destination()).toBe(1)
  layoutShift = 56
  container.scrollTop = 56
  container.dispatchEvent(new Event('scroll'))
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  expect(pp.destination()).toBe(1)
  expect(rows[0]!.row.style.transform).toBe('translateY(0px)')
  expect(rows[2]!.row.style.transform).toBe('translateY(0px)')
})
