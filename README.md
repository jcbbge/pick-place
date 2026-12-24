# @infinity-hospitality/pick-place

Pick an item, scroll or step to its destination, then place it. The pointer can leave the item. No drag or long press is required. The interaction is inspired by [picknplace.js](https://jgthms.com/picknplace.js/).

The root export is a headless Solid 2.0 controller. It manages selection, focus, live announcements, scrolling, geometry and temporary preview styles. You supply the markup, labels, colors, grip, toolbar and persistence. The JSX components and stylesheet are separate opt-in imports.

## Installation

The source is public at [jcbbge/pick-place](https://github.com/jcbbge/pick-place). The release target is a private package on GitHub Packages. Use an account authorized for the organization and [authenticate with the registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-npm-registry). Keep credentials in your user configuration or CI secret store.

After publication, add this scope mapping to the consuming project’s `.npmrc` and install the pinned version.

```ini
@infinity-hospitality:registry=https://npm.pkg.github.com
```

```sh
bun add --exact @infinity-hospitality/pick-place@0.2.0
```

Use matching `2.0.x` releases of `solid-js`, `@solidjs/signals` and `@solidjs/web`. Keep one instance of each in the app. The supported peer range is `~2.0.0`. The package is ESM. The root import works on the server. The `/list` subpath ships preserved JSX under the `solid` export condition for a Solid 2 compiler, including SSR builds.

## Headless list

```tsx
import { For, Show, createSignal } from 'solid-js'
import { createPickPlace } from '@infinity-hospitality/pick-place'

export function ReadingOrder() {
  let port!: HTMLDivElement
  const [books, setBooks] = createSignal([
    { id: 'a', title: 'The river' },
    { id: 'b', title: 'The crossing' },
    { id: 'c', title: 'Home' },
  ])
  const move = createPickPlace({
    items: books,
    getKey: (book) => book.id,
    getLabel: (book) => book.title,
    scrollContainer: () => port,
    onReorder(op) {
      setBooks(op.items)
    },
  })

  return (
    <>
      <div ref={port} tabindex="-1" style={{ 'max-height': '20rem', overflow: 'auto' }}>
        <ol>
          <For each={books()} keyed={(book) => book.id}>
            {(book) => (
              <li ref={move.item(book().id)}>
                <button
                  type="button"
                  {...move.handle(book().id)}
                  aria-label={'Move ' + book().title}
                >
                  Move
                </button>
                {book().title}
              </li>
            )}
          </For>
        </ol>
      </div>
      <Show when={move.status() === 'picking'}>
        <output>
          {move.destination()! + 1} of {move.destinationCount()}
        </output>
        <button type="button" onClick={move.cancel}>
          Cancel
        </button>
        <button type="button" onClick={move.place}>
          Place
        </button>
      </Show>
    </>
  )
}
```

Create a controller under a Solid owner. Use stable, unique string or number keys. Render the canonical order during a pick. Rendering `previewKeys()` as well as the controller's translations applies the move twice. For a logical item spanning several table rows, register each `tr` with `item(key)` and give the item one grip. Use a button with an accessible label and spread all handle props, including the ref. Other buttons, links and editors in the row keep their normal interactions.

## Controls

| Action                                          | Result                                                                                            |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Click a grip, Enter or Space                    | Pick. Activate the picked grip again, press Enter or Space on a grip, or use Place to commit.     |
| Click a row body or a different grip            | Choose a destination without saving.                                                              |
| Scroll or swipe over the list                   | Move the destination under the ghost. Short lists and scroll limits step between available slots. |
| Up / Down, or Left / Right in a horizontal list | Move focus when idle and the destination while picking.                                           |
| j / k                                           | Next / previous on either axis.                                                                   |
| Home / End                                      | First / last focusable grip or available destination.                                             |
| Shift + Enter                                   | Toggle the focused key. Removing the last key cancels.                                            |
| Shift + arrow or Shift + j / k while picking    | Visit another grip without changing the destination. Use Shift + Enter to include or remove it.   |
| Escape on a grip or Cancel                      | Restore the original order and clear the preview.                                                 |

Keyboard handling is local to grips. On a native button, Space picks or activates the selected grip on key release. Text editing, composition and shortcuts with Ctrl, Alt or Meta stay with the app. Each list has one roving tab stop. Disabled grips and structural rows without a grip are skipped. The grip's `aria-pressed` reflects explicit picks. Starting another list's pick interrupts the first. Supply `getLabel` for announcements and override individual `messages` formatters as needed.

## Scrolling and layout

Pass `scrollContainer` as a getter for the actual scrollable element. Omit it for a document-scrolled list or return the document's scrolling element. Put siblings outside the scroller. The controller intersects the row span, scroller, clipping ancestors and visible viewport. It repositions a fixed, inert ghost after layout changes and cancels if the list leaves view. The component does not need an overflow threshold. A short list responds to wheel and touch input while picked.

Set `orientation: 'horizontal'` for a left-to-right strip. Supply `viewportBounds: () => ({ start, end })` in viewport CSS pixels to exclude overlays such as a pinned column. Use left and right coordinates for horizontal movement and top and bottom for vertical movement. Oversized selections are clipped to the visible span.

Register mounted rows in logical order. One axis is measured at a time. Keep application transforms and animations on a child if they need to keep running during a move. The controller uses the row's inline transform, opacity and transition during preview, restores the previous values and respects reduced motion. The ghost is a visual clone outside the list. The clone mirrors local custom properties, measured column widths and layout styles. Style the ghost using a selector that can match under `body`. Custom properties set on the ghost take precedence over inherited list values. Keep controls on the real list.

## Controller API

`createPickPlace({ items, getKey, onReorder, ...options })` accepts item and scroll accessors, `getLabel`, `orientation`, `viewportBounds`, `messages` and a reactive `disabled` getter.

| Members                                           | Use                                                                            |
| ------------------------------------------------- | ------------------------------------------------------------------------------ |
| `item(key)`, `handle(key)`                        | Row ref and grip props.                                                        |
| `status()`, `pickedKey()`, `pickedKeys()`         | Idle, picking or pending state and explicit selection.                         |
| `destination()`, `destinationCount()`             | Zero-based destination during a pick and the number of legal positions.        |
| `pick(key)`, `togglePick(key)`                    | Begin or change a selection. A false return means the request could not start. |
| `moveDestination(delta)`, `setDestination(index)` | Navigate by relative or absolute slot index.                                   |
| `previewKeys()`                                   | Proposed key order for ancillary displays.                                     |
| `place()`, `cancel()`                             | Commit or discard. An unchanged order does not call `onReorder`.               |
| `error()`, `clearError()`                         | Inspect and dismiss duplicate-key or reorder errors.                           |

The operation has `key`, `fromIndex`, `toIndex`, `keysMoved`, `fromIndexes`, `keys` and `items`. The latter two are complete post-move sequences. Return a promise to keep the controller pending. Update the canonical list on success. On rejection the controller clears the preview, reports the cause and restores the prior view if the model is unchanged. The controller cannot undo a write already made by the caller. External order or membership changes during a pick interrupt it.

For a data source that acknowledges saves later, `createPlacedOrder(rows, getKey)` can supply the rendered order and let users start a second move immediately.

```ts
const order = createPlacedOrder(rows, (row) => row.id)
const move = createPickPlace({
  items: order.ordered,
  getKey: (row) => row.id,
  onReorder(op) {
    order.place(op.keys, () => persist(op.keys))
  },
})
```

Render `order.ordered()`. Fresh fields come from the live rows. Acknowledging the order, changing membership or calling `clear()` releases the hold. `saving()` tracks outstanding saves. `error()?.cause` and `clearError()` expose failures. A late failure cannot roll back a newer hold. Serialize or version writes at the persistence boundary when the server can accept them out of order.

## Groups

`createGroupedPickPlace({ entries, maxDepth, onReorder })` accepts the same common options. Each entry has an `id` and either `kind: 'group'` with `parentGroupId` or `kind: 'item'` with `groupId`. Use `null` at the root. Parents must exist, groups must be acyclic and IDs must be unique. Use `maxDepth: 1` for top-level groups only, or the default `2` for one additional subgroup level. Supply a tree that already respects the selected depth.

Render `ordered()`. A group carries its descendants. `previewEntries()` exposes the projected membership. `dropSlots()` returns destinations identified by `{ groupId, beforeId }`. A null `beforeId` appends to that parent. The end of a group and the first position after it can share a row index. Their labels, membership and active group markers differ. Use `destinationSlot()`, `destinationLabel()` and `setDropSlot(slot)` for a custom picker. Clicking a group chooses its first legal internal slot when possible. A row click moves down to just after that row or up to just before it. If a depth limit prevents nesting there, the move stops at the next legal boundary in that direction.

The grouped operation adds `entries` and `slot`. `createGroupedPlacedOrder(entries)` holds entries with their projected parents. Apply `pruneEmptySubgroups(before, after)` explicitly when moving the last child should prune a subgroup. The pure helpers include `flattenGroupedEntries`, `prepareGroupedMove`, `groupedDropSlots`, `applyGroupedMove`, `sameDropSlot`, `sameGroupedOrder` and `computeGroupedPlaces`. For flat data use `applyMove`, `validateKeys`, `pickedExtent`, `computeDestination`, `sourceDisplacement` and `displacementFor`.

## Styling and optional components

```tsx
import { PickPlaceList, GroupedPickPlaceList } from '@infinity-hospitality/pick-place/list'
import '@infinity-hospitality/pick-place/styles.css'
```

Pass `items` and `getKey` to `PickPlaceList`, or `entries` and optional `maxDepth` to `GroupedPickPlaceList`. Pass arrays as reactive props and use a child function `(item, index) => JSX.Element` with accessors. Both accept `onReorder`, `getLabel`, `disabled`, `scrollContainer`, `orientation`, `viewportBounds`, `controllerRef`, `class`, `labels` and `messages`. The CSS import is optional for either component.

| Attribute                                              | Meaning                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------ |
| `data-pick-place="source"` or `"displaced"`            | Hidden source or an offset row.                                    |
| `data-pick-place="ghost"`, `data-pick-place-active`    | Floating clone and explicit picked state for pointer and keyboard. |
| `data-pick-place-focus`                                | A selected grip has focus.                                         |
| `data-pick-place-handle`                               | Real grip, with value `active` while selected.                     |
| `data-pick-place-depth`, `data-pick-place-destination` | Group destination depth and label on the ghost.                    |
| `data-pick-place-drop-group`                           | Destination group header.                                          |
| `data-pick-place-status`                               | Controller's polite live region.                                   |

Use `--pick-place-duration`, `--pick-place-easing` and `--pick-place-z` to configure transitions and layering. The optional CSS uses `--pick-place-focus-ring` and `--pick-place-depth`. For example, the following styles are enough to make the current group visible without importing the stylesheet.

```css
[data-pick-place='ghost'][data-pick-place-active] {
  outline: 2px solid currentColor;
  outline-offset: -2px;
}
[data-pick-place-drop-group] {
  outline: 1px dashed currentColor;
}
```

## Local verification

See the [0.2.0 verification report](https://github.com/jcbbge/pick-place/blob/main/verification/0.2.0.md) for the tested archive digest, fixture counts and reproduction commands. The report covers the archive independently of registry availability.

Use Node 22.12+ and Bun 1.3.14. Install the locked development dependencies and Chrome. Browser checks use the Chrome channel or `CHROME_PATH`. [Bombadil](https://antithesishq.github.io/bombadil/browser/2.1-installation.html) is installed locally as a development dependency and uses its own browser discovery.

```sh
bun install --frozen-lockfile
bun run check
bun run test
bun run build
bun run consumer:check
bun run browser:check
bun run bombadil:controls
bun run bombadil --proof --time 180s
```

`bun run fixtures` opens a local Vite testbed. `bun run example` serves the small integration examples. The consumer check packs a release archive, installs it outside the checkout and tests the emitted types, Node import, SSR, client build, JSX and optional CSS in Chrome. Set `ARCHIVE` to check an existing package archive or `SOLID_PEER` to select a specific 2.0 patch. To explore the installed release, run `bun run consumer:check --bombadil --time 180s`. This mode checks that the fixture build included the installed entry point and records the archive digest with each result.

Bombadil visits nine fixture pages. The duration is per page. Pass one or more fixture names to narrow a run. The spec also samples animation frames so a violation between actions remains observable. `--proof` checks actual coverage, including mid-transition frames, destination changes, cancellations, placements, keyboard bursts, resizing and relevant scroll or save activity. `bombadil:controls` tests a known-good document and seven independently corrupted ones.

Results go under `bombadil-results/`. A failure retains its binary trace and prints a replay command with the original port. Use `--keep` for passing traces, or `--screenshots` for visual debugging. Exact replay of timers, browser layout and network scheduling can diverge. Confirm fixes with deterministic regressions and fresh exploration.

## License

UNLICENSED. No redistribution license is granted.
