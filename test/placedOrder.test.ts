import { expect, test } from 'bun:test'
import { createRoot, createSignal, flush } from 'solid-js'
import type { Setter } from 'solid-js'
import { createPlacedOrder } from '../src/placedOrder.js'

type Row = { id: string }

// Builds the helper inside a root; every write happens outside it, as in an app.
function setup(initial: Row[]) {
  return createRoot((dispose) => {
    const [rows, setRows] = createSignal<Row[]>(initial)
    return {
      order: createPlacedOrder(rows, (r) => r.id),
      setRows: setRows as Setter<Row[]>,
      dispose,
    }
  })
}
const ids = (rows: readonly Row[]) => rows.map((r) => r.id).join()

test('a placed order shows at once and holds until the rows arrive in that order', () => {
  const { order, setRows, dispose } = setup([{ id: 'a' }, { id: 'b' }, { id: 'c' }])
  {
    flush()
    expect(ids(order.ordered())).toBe('a,b,c')

    order.place(['c', 'a', 'b'])
    flush()
    expect(ids(order.ordered())).toBe('c,a,b')

    // An unrelated sync echo in the old order does not undo the place.
    setRows([{ id: 'a' }, { id: 'b' }, { id: 'c' }])
    flush()
    expect(ids(order.ordered())).toBe('c,a,b')

    // The saved order arrives: the rows lead again.
    setRows([{ id: 'c' }, { id: 'a' }, { id: 'b' }])
    flush()
    setRows([{ id: 'b' }, { id: 'c' }, { id: 'a' }])
    flush()
    expect(ids(order.ordered())).toBe('b,c,a')
    dispose()
  }
})

test('clear falls back to the rows when a save fails', () => {
  const { order, dispose } = setup([{ id: 'a' }, { id: 'b' }])
  {
    order.place(['b', 'a'])
    flush()
    expect(ids(order.ordered())).toBe('b,a')
    order.clear()
    flush()
    expect(ids(order.ordered())).toBe('a,b')
    dispose()
  }
})

test('placing the order the rows already have lets go at once', () => {
  const { order, setRows, dispose } = setup([{ id: 'a' }, { id: 'b' }])
  order.place(['a', 'b'])
  flush()
  setRows([{ id: 'b' }, { id: 'a' }])
  flush()
  expect(ids(order.ordered())).toBe('b,a')
  dispose()
})
