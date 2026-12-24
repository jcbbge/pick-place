import { For, Show, createSignal, onCleanup, onSettled } from 'solid-js'
import { render } from '@solidjs/web'
import {
  createGroupedPickPlace,
  createPickPlace,
  pruneEmptySubgroups,
  type ReorderOperation,
} from '../src/index.js'
import { fixtureNames } from './cases.mjs'
import { describe, initial, item, parent, type Row } from './data.js'
import { instrument } from './probe.js'
import './style.css'

const params = new URLSearchParams(location.search)
const fixture = params.get('fixture') ?? 'flat-unequal'
if (!fixtureNames.includes(fixture)) throw new Error('Unknown fixture ' + fixture)
const horizontal = fixture === 'horizontal'
const table = fixture === 'table-multirow'
const bounded = fixture === 'bounded-in-page'
const asyncMode = fixture === 'async-chaos'
const paired = ['two-lists', 'multi-select'].includes(fixture)
const pin = horizontal ? 48 : 0

function Surface(props: { name: string; depth: 0 | 1 | 2; length: number }) {
  let list!: HTMLElement
  let port!: HTMLDivElement
  let sequence = 0
  let placed = 0
  let rejected = 0
  let nextId = 100
  const [rows, setRows] = createSignal(initial(props.depth, props.length))
  const [banner, setBanner] = createSignal(false)
  const [narrow, setNarrow] = createSignal(false)
  const [delay, setDelay] = createSignal<number | null>(null)
  const [fail, setFail] = createSignal(false)
  const [result, setResult] = createSignal('ready')
  const save = (op: ReorderOperation<Row, string>) => {
    const before = rows()
    if (
      op.items.length !== before.length ||
      op.keys.length !== before.length ||
      op.items.some((row, i) => row.id !== op.keys[i]) ||
      new Set(op.keys).size !== before.length ||
      before.some((row) => !op.keys.includes(row.id))
    ) {
      list.dataset.orderFault = 'Non-conserving operation'
      throw new Error(list.dataset.orderFault)
    }
    const next = props.depth === 2 ? pruneEmptySubgroups(before, op.items) : op.items
    const changed = () => {
      list.dataset.placed = String(++placed)
      setRows(next)
      setResult('placed')
    }
    if (!asyncMode) return changed()
    const n = ++sequence
    const reject = fail() || n % 4 === 0
    setResult('pending')
    return new Promise<void>((resolve, rejectSave) =>
      setTimeout(
        () => {
          if (reject) {
            list.dataset.rejected = String(++rejected)
            list.dataset.restore = describe(before)
            setResult('rejected')
            rejectSave(new Error('Intentional save rejection'))
          } else {
            changed()
            resolve()
          }
        },
        delay() ?? (n * 137) % 301
      )
    )
  }
  const options = {
    scrollContainer: () => port,
    orientation: horizontal ? ('horizontal' as const) : ('vertical' as const),
    viewportBounds: horizontal
      ? () => {
          const start = port.getBoundingClientRect().left + port.clientLeft
          return { start: start + pin, end: start + port.clientWidth }
        }
      : undefined,
    getLabel: (row: Row) => row.name,
    onReorder: save,
  }
  const grouped = props.depth
    ? createGroupedPickPlace<Row, string>({
        ...options,
        entries: rows,
        maxDepth: props.depth,
      })
    : undefined
  const pp =
    grouped ?? createPickPlace<Row, string>({ ...options, items: rows, getKey: (row) => row.id })
  const preview = () =>
    grouped
      ? grouped.previewEntries()
      : pp.previewKeys().map((key) => rows().find((row) => row.id === key)!)
  const change = (add: boolean) => {
    const current = rows()
    const index = Math.max(
      0,
      current.findIndex((row) => row.id === pp.pickedKey())
    )
    setRows(add ? [item(nextId++), ...current] : current.filter((_, i) => index !== i))
    setResult('external')
  }
  const grip = (row: Row) => (
    <button type="button" {...pp.handle(row.id)} aria-label={'Move ' + row.name}>
      <svg width="14" height="18" viewBox="0 0 14 18" aria-hidden="true">
        <path
          d="M4 3h0m6 0h0M4 9h0m6 0h0M4 15h0m6 0h0"
          stroke="currentColor"
          stroke-width="3.5"
          stroke-linecap="round"
        />
      </svg>
    </button>
  )
  return (
    <section
      ref={list}
      data-surface={props.name}
      data-status={pp.status()}
      data-depth={props.depth}
      data-model={describe(rows())}
      data-selected={JSON.stringify(pp.pickedKeys())}
      data-preview={describe(preview())}
      data-destination={pp.destination()}
      data-axis={options.orientation}
      data-pin={pin}
      data-result={result()}
      class={narrow() ? 'narrow' : ''}
    >
      <header>
        <strong>{props.name}</strong>
        <button data-action="width" onClick={() => setNarrow(!narrow())}>
          Resize
        </button>
        <button data-action="banner" onClick={() => setBanner(!banner())}>
          Banner
        </button>
        <Show when={bounded}>
          <button
            data-action="outer"
            onClick={() => {
              const outer = list.closest<HTMLElement>('[data-outer]')!
              outer.scrollTop = outer.scrollTop > 160 ? 0 : 240
            }}
          >
            Page
          </button>
        </Show>
      </header>
      <Show when={asyncMode}>
        <aside>
          <button
            data-action="latency"
            onClick={() => setDelay(delay() === null ? 300 : delay() ? 0 : null)}
          >
            Delay {delay() ?? 'auto'}
          </button>
          <button
            data-action="reject"
            aria-pressed={fail() ? 'true' : 'false'}
            onClick={() => setFail(!fail())}
          >
            Reject
          </button>
          <button
            data-action="external"
            disabled={pp.status() === 'pending' || rows().length > 18}
            onClick={() => change(true)}
          >
            Add
          </button>
          <button
            data-action="external"
            disabled={pp.status() === 'pending' || rows().length < 4}
            onClick={() => change(false)}
          >
            Remove
          </button>
        </aside>
      </Show>
      <Show when={banner()}>
        <div class="banner">Layout shift above the list</div>
      </Show>
      <Show when={bounded && pp.status() === 'picking'}>
        <div class="banner">Choose a destination</div>
      </Show>
      <div ref={port} data-port="" tabindex="-1" aria-label={props.name}>
        <Show
          when={table}
          fallback={
            <ol>
              <For each={rows()} keyed={(row) => row.id}>
                {(row, i) => (
                  <li
                    ref={pp.item(row().id)}
                    data-row={row().id}
                    data-parent={parent(row()) ?? undefined}
                    data-kind={row().kind}
                    style={{ '--size': (horizontal ? 110 + row().size : row().size) + 'px' }}
                  >
                    {grip(row())}
                    <span data-body="">{row().name}</span>
                    <small>{String(i() + 1).padStart(2, '0')}</small>
                  </li>
                )}
              </For>
            </ol>
          }
        >
          <table>
            <tbody>
              <For each={rows()} keyed={(row) => row.id}>
                {(row, i) => (
                  <>
                    <tr ref={pp.item(row().id)} data-row={row().id}>
                      <td>{grip(row())}</td>
                      <td data-body="">{row().name}</td>
                      <td>{i() + 1}</td>
                    </tr>
                    <tr data-detail="" ref={pp.item(row().id)} data-row={row().id}>
                      <td></td>
                      <td data-body="" colspan="2" style={{ height: row().size / 2 + 'px' }}>
                        Details for {row().name}
                      </td>
                    </tr>
                  </>
                )}
              </For>
            </tbody>
          </table>
        </Show>
      </div>
      <footer>
        <output>
          {pp.status() === 'picking'
            ? pp.pickedKeys().length +
              ' picked · ' +
              (pp.destination()! + 1) +
              ' / ' +
              pp.destinationCount() +
              (grouped ? ' · ' + grouped.destinationLabel() : '')
            : pp.status() === 'pending'
              ? 'Saving…'
              : result()}
        </output>
        <button data-action="cancel" disabled={pp.status() !== 'picking'} onClick={pp.cancel}>
          Cancel
        </button>
        <button data-action="place" disabled={pp.status() !== 'picking'} onClick={pp.place}>
          Place
        </button>
      </footer>
    </section>
  )
}

function App() {
  let main!: HTMLElement
  let dispose: (() => void) | undefined
  onSettled(() => {
    dispose = instrument(main)
  })
  onCleanup(() => dispose?.())
  const depth = fixture === 'grouped-flat' ? 1 : fixture === 'grouped-nested' ? 2 : 0
  return (
    <main ref={main} data-fixture={fixture}>
      <header>
        <h1>Pick &amp; place</h1>
        <select
          aria-label="Fixture"
          disabled={params.has('explore')}
          value={fixture}
          onChange={(event) => {
            location.search = '?fixture=' + event.currentTarget.value
          }}
        >
          <For each={fixtureNames}>{(name) => <option value={name}>{name}</option>}</For>
        </select>
        <input placeholder="Type here" aria-label="Notes" />
      </header>
      <div data-outer={bounded ? '' : undefined} class={paired ? 'pair' : ''}>
        <Show when={bounded}>
          <div data-sibling="">Earlier section</div>
        </Show>
        <Surface
          name={paired ? 'First' : 'Sequence'}
          depth={depth}
          length={bounded ? 24 : paired ? 3 : 10}
        />
        <Show when={paired}>
          <Surface name="Second" depth={fixture === 'multi-select' ? 1 : 0} length={10} />
        </Show>
        <Show when={bounded}>
          <div data-sibling="">Later section</div>
        </Show>
      </div>
      <p>
        Pick a grip, scroll or press j / k, then Enter to place. Escape cancels. Shift + Enter
        toggles a row.
      </p>
    </main>
  )
}
render(() => <App />, document.getElementById('root')!)
