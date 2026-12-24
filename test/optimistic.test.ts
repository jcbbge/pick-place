import { expect, test } from 'bun:test'
import { createRoot, createSignal, flush } from 'solid-js'
import { createGroupedPlacedOrder, createPlacedOrder, type GroupedEntry } from '../src/index.js'

test('typed keys and commas cannot acknowledge another order', () => {
  const { items, set, order, stop } = createRoot((dispose) => {
    const [items, set] = createSignal<(string | number)[]>(['a,b', 'a', 'b,a', 'b', 1, '1'])
    const order = createPlacedOrder(items, (id) => id)
    return { items, set, order, stop: dispose }
  })
  try {
    order.place(['a', 'b,a', 'b', 'a,b', '1', 1])
    flush()
    expect(order.ordered()).toEqual(['a', 'b,a', 'b', 'a,b', '1', 1])
    set(['a,b', 'a', 'b,a', 'b', '1', 1])
    flush()
    expect(order.ordered()).toEqual(['a', 'b,a', 'b', 'a,b', '1', 1])
    set(['new', 'a', 'a,b', 'b,a', 1, '1'])
    flush()
    expect(order.ordered()).toEqual(items())
    set(['a,b', 'a', 'b,a', 'b', 1, '1'])
    flush()
    expect(order.ordered()).toEqual(items())
  } finally {
    stop()
  }
})

test('overlapping saves discard stale rejection and roll back only the latest failure', async () => {
  const old = Promise.withResolvers<void>()
  const next = Promise.withResolvers<void>()
  const { order, stop } = createRoot((dispose) => ({
    order: createPlacedOrder(
      () => ['a', 'b', 'c'],
      (id) => id
    ),
    stop: dispose,
  }))
  try {
    order.place(['b', 'a', 'c'], () => old.promise)
    order.place(['c', 'b', 'a'], () => next.promise)
    flush()
    expect(order.saving()).toBe(true)
    old.reject('stale')
    await Promise.resolve()
    flush()
    expect(order.ordered()).toEqual(['c', 'b', 'a'])
    expect(order.error()).toBeUndefined()
    expect(order.saving()).toBe(true)
    next.reject('latest')
    await Promise.resolve()
    flush()
    expect(order.ordered()).toEqual(['a', 'b', 'c'])
    expect(order.error()).toEqual({ cause: 'latest' })
    expect(order.saving()).toBe(false)
    order.clearError()
    flush()
    expect(order.error()).toBeUndefined()
  } finally {
    stop()
  }
})

test('group membership holds across same-key refresh, acknowledges and rolls back', async () => {
  type Entry = GroupedEntry<string> & { label: string }
  const group: Entry = { kind: 'group', id: 'g', parentGroupId: null, label: 'one' }
  const row: Entry = { kind: 'item', id: 'r', groupId: null, label: 'before' }
  const member: Entry = { ...row, groupId: 'g' }
  const { order, set, stop } = createRoot((dispose) => {
    const [entries, set] = createSignal<Entry[]>([group, row])
    return { order: createGroupedPlacedOrder(entries), set, stop: dispose }
  })
  try {
    order.place([group, member])
    set([group, { ...row, label: 'after' }])
    flush()
    expect(order.ordered()[1]).toMatchObject({ groupId: 'g', label: 'after' })
    set([group, member])
    flush()
    set([group, row])
    flush()
    expect(order.ordered()).toEqual([group, row])
    order.place([group, member], () => {
      throw Error('cannot save')
    })
    await Promise.resolve()
    flush()
    expect(order.ordered()).toEqual([group, row])
    expect(order.error()?.cause).toBeInstanceOf(Error)
  } finally {
    stop()
  }
})
