// PickPlaceList — a drop-in list over createPickPlace. Shipped as preserved JSX
// (the `solid` export condition) so the consumer's Solid compiler builds it
// against the consumer's single runtime.

import { For, Show, createMemo, onSettled, untrack } from 'solid-js'
import type { Accessor } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { createPickPlace } from './controller.js'
import { createGroupedPickPlace } from './groupedController.js'
import type { GroupedPickPlace } from './groupedController.js'
import type { GroupedEntry, GroupedReorderOperation, GroupKey } from './groups.js'
import type { PickPlace, PickPlaceMessages, ReorderOperation } from './types.js'

const Grip = () => (
  <svg
    viewBox="0 0 16 16"
    width="16"
    height="16"
    fill="currentColor"
    aria-hidden="true"
    data-pick-place-grip=""
  >
    <circle cx="6" cy="4" r="1.25" />
    <circle cx="10" cy="4" r="1.25" />
    <circle cx="6" cy="8" r="1.25" />
    <circle cx="10" cy="8" r="1.25" />
    <circle cx="6" cy="12" r="1.25" />
    <circle cx="10" cy="12" r="1.25" />
  </svg>
)

export interface PickPlaceListLabels {
  move: string
  place: string
  cancel: string
  dismiss: string
  controls: string
  position: (position: number, total: number) => string
  selected: (count: number) => string
  saveFailed: string
  duplicateKeys: string
}

export const defaultListLabels: PickPlaceListLabels = {
  move: 'Move',
  place: 'Place',
  cancel: 'Cancel',
  dismiss: 'Dismiss',
  controls: 'Move controls',
  position: (p, t) => `Position ${p} of ${t}`,
  selected: (count) => `${count} selected`,
  saveFailed: 'Saving the move failed.',
  duplicateKeys: 'Some items share a key. Moving is unavailable until keys are unique.',
}

export interface PickPlaceListProps<T, K extends string | number> {
  items: readonly T[]
  getKey: (item: T) => K
  onReorder: (op: ReorderOperation<T, K>) => void | Promise<unknown>
  children: (item: Accessor<T>, index: Accessor<number>) => JSX.Element
  getLabel?: (item: T) => string
  scrollContainer?: () => HTMLElement | null | undefined
  orientation?: 'vertical' | 'horizontal'
  viewportBounds?: () => { start: number; end: number }
  messages?: Partial<PickPlaceMessages>
  disabled?: boolean
  labels?: Partial<PickPlaceListLabels>
  class?: string
  controllerRef?: (controller: PickPlace<T, K>) => void
}

export function PickPlaceList<T, K extends string | number>(
  props: PickPlaceListProps<T, K>
): JSX.Element {
  const pp = createPickPlace<T, K>({
    items: () => props.items,
    getKey: (i) => props.getKey(i),
    onReorder: (op) => props.onReorder(op),
    scrollContainer: () => props.scrollContainer?.(),
    orientation: props.orientation,
    viewportBounds: props.viewportBounds,
    getLabel: (i) => (props.getLabel ? props.getLabel(i) : String(props.getKey(i))),
    messages: props.messages,
    disabled: () => props.disabled === true,
  })
  onSettled(() => {
    props.controllerRef?.(pp)
  })

  return <ListView props={props} pp={pp} />
}

export interface GroupedPickPlaceListProps<
  T extends GroupedEntry<K>,
  K extends GroupKey,
> extends Omit<PickPlaceListProps<T, K>, 'items' | 'getKey' | 'onReorder' | 'controllerRef'> {
  entries: readonly T[]
  maxDepth?: 1 | 2
  onReorder: (op: GroupedReorderOperation<T, K>) => void | Promise<unknown>
  controllerRef?: (controller: GroupedPickPlace<T, K>) => void
}

export function GroupedPickPlaceList<T extends GroupedEntry<K>, K extends GroupKey = T['id']>(
  props: GroupedPickPlaceListProps<T, K>
): JSX.Element {
  const pp = createGroupedPickPlace<T, K>({
    entries: () => props.entries,
    maxDepth: props.maxDepth,
    getLabel: (entry) => props.getLabel?.(entry) ?? String(entry.id),
    onReorder: (op) => props.onReorder(op),
    scrollContainer: () => props.scrollContainer?.(),
    orientation: props.orientation,
    viewportBounds: props.viewportBounds,
    messages: props.messages,
    disabled: () => props.disabled === true,
  })
  const depths = createMemo(() => {
    const result = new Map<K, number>()
    for (const entry of pp.ordered()) {
      const parent = entry.kind === 'group' ? entry.parentGroupId : entry.groupId
      result.set(entry.id, parent === null ? 0 : (result.get(parent) ?? 0) + 1)
    }
    return result
  })
  onSettled(() => {
    props.controllerRef?.(pp)
  })
  return (
    <ListView
      props={{
        get items() {
          return pp.ordered()
        },
        get getLabel() {
          return props.getLabel
        },
        get labels() {
          return props.labels
        },
        get class() {
          return props.class
        },
        getKey: (entry: T) => entry.id,
        children: (entry, index) => props.children(entry, index),
      }}
      pp={pp}
      depth={(entry) => depths().get(entry.id) ?? 0}
      destinationLabel={pp.destinationLabel}
    />
  )
}

function ListView<T, K extends string | number>(view: {
  props: Pick<
    PickPlaceListProps<T, K>,
    'items' | 'getKey' | 'getLabel' | 'children' | 'class' | 'labels'
  >
  pp: PickPlace<T, K>
  depth?: (item: T) => number
  destinationLabel?: () => string | undefined
}): JSX.Element {
  const label = <L extends keyof PickPlaceListLabels>(name: L): PickPlaceListLabels[L] =>
    view.props.labels?.[name] ?? defaultListLabels[name]
  const position = () => {
    const count = view.pp.pickedKeys().length
    const group = view.destinationLabel?.()
    return `${count > 1 ? `${label('selected')(count)} · ` : ''}${label('position')((view.pp.destination() ?? 0) + 1, view.pp.destinationCount())}${group === undefined ? '' : ` · ${group}`}`
  }

  return (
    <div class={view.props.class} data-pick-place-list="" data-status={view.pp.status()}>
      <ol data-pick-place-items="" aria-busy={view.pp.status() === 'pending' ? 'true' : undefined}>
        <For each={view.props.items} keyed={(i: T) => view.props.getKey(i)}>
          {(item, index) => {
            const key = untrack(() => view.props.getKey(item()))
            return (
              <li
                ref={view.pp.item(key)}
                data-pick-place-row=""
                style={view.depth ? { '--pick-place-depth': view.depth(item()) } : undefined}
              >
                <button
                  type="button"
                  data-pick-place-move=""
                  {...view.pp.handle(key)}
                  aria-label={`${label('move')} ${view.props.getLabel ? view.props.getLabel(item()) : String(key)}`}
                >
                  <Grip />
                </button>
                <div data-pick-place-content="">{view.props.children(item, index)}</div>
              </li>
            )
          }}
        </For>
      </ol>
      <Show when={view.pp.status() === 'picking'}>
        <div
          role="group"
          aria-label={label('controls')}
          data-pick-place-toolbar=""
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              view.pp.cancel()
            }
          }}
        >
          <span data-pick-place-position="">{position()}</span>
          <button type="button" data-pick-place-place="" onClick={() => view.pp.place()}>
            {label('place')}
          </button>
          <button type="button" data-pick-place-cancel="" onClick={() => view.pp.cancel()}>
            {label('cancel')}
          </button>
        </div>
      </Show>
      <Show when={view.pp.error()}>
        {(err) => (
          <p data-pick-place-error="">
            {err().kind === 'reorder-failed' ? label('saveFailed') : label('duplicateKeys')}{' '}
            <button type="button" onClick={() => view.pp.clearError()}>
              {label('dismiss')}
            </button>
          </p>
        )}
      </Show>
    </div>
  )
}
