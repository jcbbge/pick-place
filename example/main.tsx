import '../src/styles.css'
import './example.css'
import { For } from 'solid-js'
import { render } from '@solidjs/web'
import { ComponentFixture } from './fixtures/component'
import { LongFixture } from './fixtures/long'
import { ShortFixture } from './fixtures/short'
import { TableFixture } from './fixtures/table'
import { TwoFixture } from './fixtures/two'
import { WindowFixture } from './fixtures/window'

const fixtures = {
  long: LongFixture,
  window: WindowFixture,
  short: ShortFixture,
  table: TableFixture,
  two: TwoFixture,
  component: ComponentFixture,
}

type FixtureName = keyof typeof fixtures

const names = Object.keys(fixtures) as FixtureName[]

function App() {
  const requested = new URLSearchParams(location.search).get('fixture') ?? 'long'
  const Fixture =
    fixtures[(requested as FixtureName) in fixtures ? (requested as FixtureName) : 'long']
  return (
    <>
      <header>
        <nav>
          <For each={names}>{(name) => <a href={`?fixture=${name}`}>{name}</a>}</For>
        </nav>
        <input aria-label="Notes" placeholder="Notes (keys here must not reach the list)" />
      </header>
      <main>
        <Fixture />
      </main>
    </>
  )
}

render(() => <App />, document.getElementById('root')!)
