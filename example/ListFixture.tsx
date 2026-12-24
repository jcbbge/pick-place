import { For, Show, createSignal } from 'solid-js'
import { createPickPlace } from '../src/index.js'
import type { Row } from './data'
import { makeOnReorder } from './save'
import type { SaveMode } from './save'

const lineNumbers = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

export function ListFixture(props: { title: string; initial: Row[]; container: boolean }) {
  const [items, setItems] = createSignal(props.initial)
  const [mode, setMode] = createSignal<SaveMode>('sync')
  const [saves, setSaves] = createSignal(0)
  let scroller!: HTMLDivElement

  const pp = createPickPlace({
    items,
    getKey: (row: Row) => row.id,
    getLabel: (row: Row) => row.label,
    scrollContainer: () =>
      props.container
        ? scroller
        : new URLSearchParams(location.search).has('scrolling-element')
          ? (document.scrollingElement as HTMLElement | null)
          : undefined,
    onReorder: (op) => makeOnReorder(setItems, mode(), () => setSaves((n) => n + 1))(op),
  })

  const list = () => (
    <ol class="rows">
      <For each={items()} keyed={(row) => row.id}>
        {(row) => (
          <li data-label={row().label} ref={pp.item(row().id)}>
            <button type="button" {...pp.handle(row().id)}>
              Move
            </button>
            <strong>{row().label}</strong>
            <For each={lineNumbers(row().lines)}>{(n) => <p>Line {n}</p>}</For>
          </li>
        )}
      </For>
    </ol>
  )

  return (
    <section data-fixture-instance={props.title}>
      <h2>{props.title}</h2>
      <label>
        Save mode{' '}
        <select aria-label="Save mode" onChange={(e) => setMode(e.currentTarget.value as SaveMode)}>
          <option value="sync">sync</option>
          <option value="async">async (600 ms)</option>
          <option value="reject">reject (400 ms)</option>
        </select>
      </label>
      <p>
        Status:{' '}
        <span data-testid="status">
          {`status=${pp.status()} dest=${pp.destination() === undefined ? '-' : (pp.destination() as number) + 1} err=${pp.error()?.kind ?? 'none'}`}
        </span>
      </p>
      <p>
        Saves: <span data-testid="saves">{saves()}</span>
      </p>
      <Show when={props.container} fallback={list()}>
        <div class="scroller" data-testid="scroller" ref={scroller} tabindex="0">
          {list()}
        </div>
      </Show>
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
