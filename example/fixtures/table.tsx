import { For, Show, createSignal } from 'solid-js'
import { createPickPlace } from '../../src/index.js'
import { makeTableItems } from '../data'
import type { TableItem } from '../data'
import { makeOnReorder } from '../save'

// One logical item is several <tr>s. Every row is registered under the item's
// key, so the controller moves them together and the ghost carries all three.
export function TableFixture() {
  const [items, setItems] = createSignal(makeTableItems())
  const [saves, setSaves] = createSignal(0)
  let scroller!: HTMLDivElement

  const pp = createPickPlace({
    items,
    getKey: (item: TableItem) => item.id,
    getLabel: (item: TableItem) => item.label,
    scrollContainer: () => scroller,
    onReorder: (op) => makeOnReorder(setItems, 'sync', () => setSaves((n) => n + 1))(op),
  })

  return (
    <section data-fixture-instance="table">
      <h2>table</h2>
      <p>
        Status:{' '}
        <span data-testid="status">
          {`status=${pp.status()} dest=${pp.destination() === undefined ? '-' : (pp.destination() as number) + 1} err=${pp.error()?.kind ?? 'none'}`}
        </span>
      </p>
      <p>
        Saves: <span data-testid="saves">{saves()}</span>
      </p>
      <div class="scroller" data-testid="scroller" ref={scroller} tabindex="0">
        <table>
          <thead>
            <tr>
              <th>Move</th>
              <th>Item</th>
            </tr>
          </thead>
          <tbody>
            <For each={items()} keyed={(item) => item.id}>
              {(item) => (
                <>
                  <tr data-label={item().label} data-item={item().id} ref={pp.item(item().id)}>
                    <td>
                      <button type="button" {...pp.handle(item().id)}>
                        Move
                      </button>
                    </td>
                    <td>{item().label}</td>
                  </tr>
                  <For each={item().details}>
                    {(detail) => (
                      <tr class="detail" data-item={item().id} ref={pp.item(item().id)}>
                        <td />
                        <td>{detail}</td>
                      </tr>
                    )}
                  </For>
                </>
              )}
            </For>
          </tbody>
        </table>
      </div>
      <Show when={pp.status() === 'picking'}>
        <div class="bar">
          <button type="button" onClick={() => pp.place()}>
            Place
          </button>
          <button type="button" onClick={() => pp.cancel()}>
            Cancel
          </button>
        </div>
      </Show>
    </section>
  )
}
