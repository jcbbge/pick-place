import { test, expect } from 'bun:test'
import { applyMove, createMoveGeometry } from '../src/model.js'
import { measureSlots, renderedTranslate } from '../src/geometry.js'
import {
  applyGroupedMove,
  groupedDropSlots,
  prepareGroupedMove,
  type GroupedEntry,
} from '../src/index.js'
import { nearestTargetStart } from '../src/flatTrack.js'

test('variable gaps never cause intersecting previews or placed blocks', () => {
  let checked = 0
  for (let seed = 0; seed < 20; seed++) {
    let top = 0
    const slots = [17, 43, 60, 27, 90, 11].map((height, i) => {
      const slot = { top, height }
      top += height + (((9 * seed + 1) * (i + 1)) % 70)
      return slot
    })
    const ids = slots.map((_, i) => i)
    for (let mask = 1; mask < 64; mask++) {
      const selected = ids.filter((i) => mask & (1 << i))
      const geometry = createMoveGeometry(slots, selected)
      for (let dest = 0; dest <= slots.length - selected.length; dest++) {
        const order = applyMove(ids, selected, dest)
        let previous = -Infinity
        for (const i of order) {
          const row = slots[i]!
          const offset = selected.includes(i)
            ? geometry.sourceOffset(dest, i)
            : geometry.displacement(i, dest)
          if (row.top + offset < previous)
            throw Error(JSON.stringify({ seed, mask, dest, i, previous }))
          previous = row.top + offset + row.height
        }
        checked++
      }
    }
  }
  expect(checked).toBe(4980)
})

test('live 3D translations are subtracted on the selected axis, including multi-row unions', () => {
  const root = document.createElement('div')
  document.body.append(root)
  try {
    const block = [0, 1].map((i) => {
      const el = document.createElement('div')
      root.append(el)
      el.getBoundingClientRect = () => new DOMRect(25.25, 100 + i * 30 - 8.75, 90, 30)
      el.style.transform = 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,5.25,-8.75,0,1)'
      return el
    })
    expect(renderedTranslate(block[0]!, true, 90)).toBe(5.25)
    const measured = measureSlots(
      ['a'],
      new Map([['a', new Set(block)]]),
      new Map([['a', -42]]),
      root
    )
    expect(measured).toEqual([{ top: 100, height: 60 }])
  } finally {
    root.remove()
  }
})

test('direction disambiguates coincident group boundaries while a tied current destination stays fixed', () => {
  const targets = [{ index: 0 }, { index: 1 }, { index: 1 }, { index: 2 }]
  const start = (index: number) => index * 50
  expect(nearestTargetStart(targets, start, 50, 0, true)).toBe(1)
  expect(nearestTargetStart(targets, start, 50, 3, false)).toBe(2)
  expect(nearestTargetStart(targets, start, 50, 2, true)).toBe(2)
})

test('the same maxDepth policy governs planning, listing slots and applying a drop', () => {
  const entries: GroupedEntry<string>[] = [
    { kind: 'group', id: 'g', parentGroupId: null },
    { kind: 'item', id: 'a', groupId: 'g' },
    { kind: 'group', id: 'h', parentGroupId: null },
    { kind: 'item', id: 'b', groupId: null },
  ]
  const slot = { groupId: 'g', beforeId: null }
  const plan = prepareGroupedMove<string, GroupedEntry<string>>(entries, ['h'], 1)!
  expect(groupedDropSlots(entries, ['h'], 1)).toEqual(plan.targets.map((target) => target.slot))
  expect(applyGroupedMove(entries, ['h'], slot, 1)).toBeUndefined()
  expect(applyGroupedMove(entries, ['h'], slot, 2)?.entries[2]).toMatchObject({
    id: 'h',
    parentGroupId: 'g',
  })
  expect(applyGroupedMove(entries, ['b'], slot, 1)?.entries[2]).toMatchObject({
    id: 'b',
    groupId: 'g',
  })
})
