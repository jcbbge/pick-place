import { expect, test } from 'bun:test'
import {
  applyGroupedMove,
  computeGroupedPlaces,
  flattenGroupedEntries,
  groupedDropSlots,
  prepareGroupedMove,
  pruneEmptySubgroups,
} from '../src/groups.js'
import type { GroupedEntry, GroupDropSlot } from '../src/groups.js'

const item = (id: string, groupId: string | null = null): GroupedEntry<string> => ({
  kind: 'item',
  id,
  groupId,
})
const group = (id: string, parentGroupId: string | null = null): GroupedEntry<string> => ({
  kind: 'group',
  id,
  parentGroupId,
})
const slot = (groupId: string | null, beforeId: string | null = null): GroupDropSlot<string> => ({
  groupId,
  beforeId,
})
const fixture = () => [
  item('a'),
  group('g'),
  item('b', 'g'),
  group('s', 'g'),
  item('c', 's'),
  group('h'),
  item('d'),
]
const ids = (entries: readonly GroupedEntry<string>[]) => entries.map((e) => e.id)

test('flattening preserves sibling order and emits membership boundaries in visual order', () => {
  const entries = [
    item('a'),
    item('b', 'g'),
    group('g'),
    item('c', 's'),
    group('s', 'g'),
    group('h'),
    item('d'),
  ]
  expect(flattenGroupedEntries(entries)).toEqual(fixture())
  expect(groupedDropSlots(entries, ['a'])).toEqual([
    slot(null, 'g'),
    slot('g', 'b'),
    slot('g', 's'),
    slot('s', 'c'),
    slot('s'),
    slot('g'),
    slot(null, 'h'),
    slot('h'),
    slot(null, 'd'),
    slot(null),
  ])
})

test('an item flows from top level through a group, subgroup, another group and out', () => {
  const original = fixture().map((entry) => Object.freeze(entry))
  let entries = original
  for (const [destination, order] of [
    [slot('g', 'b'), ['g', 'a', 'b', 's', 'c', 'h', 'd']],
    [slot('s'), ['g', 'b', 's', 'c', 'a', 'h', 'd']],
    [slot('h'), ['g', 'b', 's', 'c', 'h', 'a', 'd']],
    [slot(null), ['g', 'b', 's', 'c', 'h', 'd', 'a']],
  ] as const) {
    const op = applyGroupedMove<string, GroupedEntry<string>>(entries, ['a'], destination)!
    expect(ids(op.items)).toEqual([...order])
    expect(op.items[op.toIndex]).toEqual(item('a', destination.groupId))
    entries = op.items
  }
  expect(original).toEqual(fixture())
})

test('an empty group and empty subgroup each have a real placement slot', () => {
  const entries = [group('g'), group('s', 'g'), group('h'), item('a')]
  for (const parent of ['h', 's']) {
    expect(groupedDropSlots(entries, ['a'])).toContainEqual(slot(parent))
    expect(applyGroupedMove(entries, ['a'], slot(parent))?.items).toContainEqual(item('a', parent))
  }
})

test('a group moves as one block, normalizes redundant selection and rejects cycles and excess depth', () => {
  const entries = fixture()
  expect(applyGroupedMove(entries, ['g'], slot('g'))).toBeUndefined()
  expect(applyGroupedMove(entries, ['g'], slot('s'))).toBeUndefined()
  expect(applyGroupedMove(entries, ['g'], slot('h'))).toBeUndefined()
  expect(groupedDropSlots(entries, ['g'])).not.toContainEqual(slot('s'))
  const op = applyGroupedMove(entries, ['b', 'g', 'c'], slot(null))!
  expect(op.keysMoved).toEqual(['g'])
  expect(op.fromIndexes).toEqual([1])
  expect(op.toIndex).toBe(3)
  expect(op.items).toEqual([entries[0]!, entries[5]!, entries[6]!, ...entries.slice(1, 5)])
})

test('a subgroup carries its members to a different group or to top level', () => {
  const moved = applyGroupedMove(fixture(), ['s'], slot('h'))!
  expect(moved.keys).toEqual(['a', 'g', 'b', 'h', 's', 'c', 'd'])
  expect(moved.items.slice(4, 6)).toEqual([group('s', 'h'), item('c', 's')])
  const promoted = applyGroupedMove(moved.items, ['s'], slot(null, 'g'))!
  expect(promoted.items.slice(1, 3)).toEqual([group('s'), item('c', 's')])
})

test('noncontiguous picks across boundaries collapse in visual order, regardless of selection order', () => {
  const op = applyGroupedMove(fixture(), new Set(['c', 'a', 'b']), slot('h'))!
  expect(op.keys).toEqual(['g', 's', 'h', 'a', 'b', 'c', 'd'])
  expect(op.keysMoved).toEqual(['a', 'b', 'c'])
  expect(op.fromIndexes).toEqual([0, 2, 4])
  expect(op.items.slice(3, 6)).toEqual(['a', 'b', 'c'].map((id) => item(id, 'h')))
})

test('invalid parent graphs and destinations are refused rather than losing entries', () => {
  expect(() => flattenGroupedEntries([item('a', 'missing')])).toThrow()
  expect(() => flattenGroupedEntries([group('g', 's'), group('s', 'g')])).toThrow()
  expect(() => flattenGroupedEntries([item('a'), group('a')])).toThrow()
  expect(applyGroupedMove(fixture(), ['a'], slot('g', 'd'))).toBeUndefined()
  expect(applyGroupedMove(fixture(), ['missing'], slot(null))).toBeUndefined()
  expect(applyGroupedMove(fixture(), [], slot(null))).toBeUndefined()
})

test('computeGroupedPlaces assigns P/G/S badges, group chains and frame closes', () => {
  const places = computeGroupedPlaces(fixture())
  expect(places.get('a')).toEqual({ groups: [], level: 0, badge: 'P1', opens: false, closes: 0 })
  expect(places.get('g')).toEqual({ groups: ['g'], level: 0, badge: 'P2', opens: true, closes: 0 })
  expect(places.get('b')).toEqual({ groups: ['g'], level: 1, badge: 'G1', opens: false, closes: 0 })
  expect(places.get('s')).toEqual({
    groups: ['g', 's'],
    level: 1,
    badge: 'G2',
    opens: true,
    closes: 0,
  })
  expect(places.get('c')).toEqual({
    groups: ['g', 's'],
    level: 2,
    badge: 'S1',
    opens: false,
    closes: 2,
  })
  expect(places.get('h')).toEqual({ groups: ['h'], level: 0, badge: 'P3', opens: true, closes: 1 })
  expect(places.get('d')?.badge).toBe('P4')
})

test('computeGroupedPlaces accepts custom slot letters', () => {
  const places = computeGroupedPlaces(fixture(), ['A', 'B', 'C'])
  expect([...places.values()].map((place) => place.badge)).toEqual([
    'A1',
    'A2',
    'B1',
    'B2',
    'C1',
    'A3',
    'A4',
  ])
})

test('pruneEmptySubgroups drops a subgroup emptied by the move', () => {
  const before = fixture()
  const after = applyGroupedMove(before, ['c'], slot(null))!.entries
  expect(ids(pruneEmptySubgroups(before, after))).toEqual(['a', 'g', 'b', 'h', 'd', 'c'])
})

test('pruneEmptySubgroups keeps fresh empty subgroups and emptied top-level groups', () => {
  const before = [...fixture(), group('fresh', 'g')]
  const after = applyGroupedMove(before, ['b'], slot(null))!.entries
  expect(ids(pruneEmptySubgroups(before, after))).toEqual(ids(after))
  expect(ids(after)).toContain('fresh')
  expect(ids(after)).toContain('g')
})

test('maxDepth 1 keeps moved groups at top level while items still enter groups', () => {
  const entries = [group('g'), item('a', 'g'), group('h'), item('b', 'h')]
  const groupPlan = prepareGroupedMove<string, GroupedEntry<string>>(entries, ['h'], 1)!
  expect(groupPlan.targets.every((target) => target.slot.groupId === null)).toBe(true)
  const itemPlan = prepareGroupedMove<string, GroupedEntry<string>>(entries, ['b'], 1)!
  expect(itemPlan.targets.some((target) => target.slot.groupId === 'g')).toBe(true)
})
