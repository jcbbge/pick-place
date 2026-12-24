import { expect, test } from 'bun:test'
import {
  applyMove,
  computeDestination,
  displacementFor,
  pickedExtent,
  sourceDisplacement,
} from '../src/model.js'

const slots = [
  { top: 0, height: 15 },
  { top: 20, height: 30 },
  { top: 54, height: 10 },
  { top: 70, height: 12 },
  { top: 88, height: 25 },
]
const rows = ['a', 'b', 'c', 'd', 'e']

test('singleton arrays and sets exactly match legacy scalar geometry and reorder', () => {
  for (let from = 0; from < slots.length; from++) {
    for (const picked of [[from], new Set([from])]) {
      const extent = pickedExtent(slots, from)
      expect(pickedExtent(slots, picked)).toBe(extent)
      for (let to = 0; to < slots.length; to++) {
        expect(applyMove(rows, picked, to)).toEqual(applyMove(rows, from, to))
        expect(sourceDisplacement(slots, picked, to)).toBe(sourceDisplacement(slots, from, to))
        expect(computeDestination(slots, picked, slots[to]!.top)).toBe(
          computeDestination(slots, from, slots[to]!.top)
        )
        for (let i = 0; i < slots.length; i++) {
          expect(displacementFor(i, picked, to, slots)).toBe(displacementFor(i, from, to, extent))
        }
      }
    }
  }
  expect(() => applyMove(rows, -1, 0)).toThrow(RangeError)
  expect(() => applyMove(rows, 0, 5)).toThrow(RangeError)
})

test('unequal selected extents close holes before making space for the whole block', () => {
  const picked = new Set([3, 0])
  expect(applyMove(rows, picked, 2)).toEqual(['b', 'c', 'a', 'd', 'e'])
  expect(applyMove(rows, [3, 0, 0], 3)).toEqual(['b', 'c', 'e', 'a', 'd'])
  expect(pickedExtent(slots, picked)).toBe(38)
  expect(slots.map((_, i) => displacementFor(i, picked, 2, slots))).toEqual([0, -20, -20, 0, 0])
  expect(slots.map((_, i) => displacementFor(i, picked, 0, slots))).toEqual([0, 18, 18, 0, 0])
  expect(sourceDisplacement(slots, picked, 2)).toBe(50)
  expect(sourceDisplacement(slots, picked, 3)).toBe(81)
  expect(computeDestination(slots, picked, 40)).toBe(2)
  expect(computeDestination(slots, picked, 65)).toBe(3)
  expect(() => applyMove(rows, picked, 4)).toThrow(RangeError)
  expect(() => applyMove(rows, [1, 5], 0)).toThrow(RangeError)
})
