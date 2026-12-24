import { expect, test } from 'bun:test'
import { For, createSignal, flush, untrack } from 'solid-js'
import { render } from '@solidjs/web'
import { createPickPlace } from '../src/controller.js'

for (const picking of [false, true]) {
  test(`replacing keyed rows disposes ${picking ? 'active' : 'idle'} nested controllers`, async () => {
    const [rows, setRows] = createSignal(['first', 'second'])
    const container = document.createElement('div')
    document.body.append(container)
    const controllers: ReturnType<typeof createPickPlace<{ id: string }, string>>[] = []
    const elements: HTMLElement[] = []
    const moves: unknown[] = []
    const stop = render(
      () =>
        For({
          get each() {
            return rows()
          },
          keyed: (id: string) => id,
          children: (id) => {
            const pp = createPickPlace<{ id: string }, string>({
              items: () => [{ id: 'a' }, { id: 'b' }],
              getKey: (row) => row.id,
              onReorder: (operation) => {
                moves.push(operation)
              },
            })
            controllers.push(pp)
            const element = document.createElement('span')
            element.textContent = untrack(id)
            for (const key of ['a', 'b']) {
              const row = document.createElement('span')
              element.append(row)
              pp.item(key)(row)
              elements.push(row)
            }
            return element
          },
        }),
      container
    )
    try {
      flush()
      expect(container.textContent).toBe('firstsecond')
      if (picking) {
        expect(controllers[0]!.pick('a')).toBe(true)
        controllers[0]!.setDestination(1)
        flush()
        expect(document.querySelector('[data-pick-place="ghost"]')).not.toBeNull()
        window.dispatchEvent(new Event('resize'))
        window.dispatchEvent(new Event('scroll'))
      }
      setRows(['replacement'])
      expect(() => flush()).not.toThrow()
      expect(container.textContent).toBe('replacement')
      expect(document.querySelector('[data-pick-place="ghost"]')).toBeNull()
      elements[1]!.click()
      window.dispatchEvent(new Event('resize'))
      window.dispatchEvent(new Event('scroll'))
      // Cross the existing destination-announcement timer and scheduled resize frame.
      await Bun.sleep(180)
      expect(document.querySelector('[data-pick-place="ghost"]')).toBeNull()
      expect(document.querySelector('[data-pick-place-status]')).toBeNull()
      expect(moves).toEqual([])
    } finally {
      stop()
      container.remove()
    }
  })
}
