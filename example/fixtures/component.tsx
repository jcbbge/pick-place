import { For, createSignal } from 'solid-js'
import type { PickPlace } from '../../src/index.js'
import { PickPlaceList } from '../../src/list.jsx'
import { makeRows } from '../data'
import type { Row } from '../data'
import { makeOnReorder } from '../save'
import type { SaveMode } from '../save'

export function ComponentFixture() {
  const [items, setItems] = createSignal(makeRows('c', 40))
  const [ctrl, setCtrl] = createSignal<PickPlace<Row, string> | undefined>()
  const [mode, setMode] = createSignal<SaveMode>('sync')
  const [saves, setSaves] = createSignal(0)
  let scroller!: HTMLDivElement

  return (
    <section data-fixture-instance="component">
      <h2>component</h2>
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
          {`status=${ctrl()?.status()} dest=${ctrl()?.destination() === undefined ? '-' : (ctrl()?.destination() as number) + 1} err=${ctrl()?.error()?.kind ?? 'none'}`}
        </span>
      </p>
      <p>
        Saves: <span data-testid="saves">{saves()}</span>
      </p>
      <div data-testid="scroller" ref={scroller} tabindex="0" style="height:70vh;overflow:auto">
        <PickPlaceList
          items={items()}
          getKey={(r: Row) => r.id}
          getLabel={(r: Row) => r.label}
          onReorder={(op) => makeOnReorder(setItems, mode(), () => setSaves((n) => n + 1))(op)}
          scrollContainer={() => scroller}
          controllerRef={(c) => setCtrl(() => c)}
        >
          {(row) => (
            <>
              <span data-label={row().label}>{row().label}</span>
              <For each={Array.from({ length: row().lines })}>{() => <p>detail</p>}</For>
            </>
          )}
        </PickPlaceList>
      </div>
    </section>
  )
}
