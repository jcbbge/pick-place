import { applyMove } from './model.js'
import type { GroupDropSlot } from './groups.js'
import type { PickPlaceOptions, ReorderOperation } from './types.js'

export type Key = string | number

export interface Target<K extends Key> {
  index: number
  slot?: GroupDropSlot<K>
}

export interface MovePlan<T, K extends Key, Op> {
  sources: readonly number[]
  targets: readonly Target<K>[]
  initial: number
  findTarget?: (slot: GroupDropSlot<K>) => number
  operation: (destination: number, current: readonly T[]) => Op
}

export interface Track<T, K extends Key, Op> {
  prepare: (items: readonly T[], selected: readonly K[]) => MovePlan<T, K, Op>
  sameOrder: (a: readonly T[], b: readonly T[]) => boolean
  depth?: (items: readonly T[], id: K) => 1 | 2
  chooseRow?: (item: T, targets: readonly Target<K>[], rank: number, forward: boolean) => number
}

export const INTERACTIVE =
  'a,button,input,select,textarea,label,summary,[contenteditable],[tabindex]'

export const sameSequence = <K>(a: readonly K[], b: readonly K[]): boolean =>
  a.length === b.length && a.every((key, index) => key === b[index])

export const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { then?: unknown }).then === 'function'

export function nearestTargetIndex<K extends Key>(
  targets: readonly Target<K>[],
  projected: number,
  current: number
): number {
  let next = current
  for (let i = 0; i < targets.length; i++) {
    if (Math.abs(targets[i]!.index - projected) < Math.abs(targets[next]!.index - projected)) {
      next = i
    }
  }
  return next
}

export function nearestTargetStart<K extends Key>(
  targets: readonly Target<K>[],
  startOf: (index: number) => number,
  position: number,
  current: number,
  forward = true
): number {
  let next = current
  let best = Math.abs(startOf(targets[current]!.index) - position)
  for (let i = 0; i < targets.length; i++) {
    const candidate = forward ? i : targets.length - 1 - i
    const distance = Math.abs(startOf(targets[candidate]!.index) - position)
    if (distance < best) {
      best = distance
      next = candidate
    }
  }
  return next
}

export function resolveNextDestination<T, K extends Key, Op>(
  plan: MovePlan<T, K, Op>,
  previous: Target<K>,
  atOrigin: boolean,
  anchor: number
): number {
  const retained = previous.slot === undefined ? -1 : (plan.findTarget?.(previous.slot) ?? -1)
  if (atOrigin) return plan.initial
  if (retained >= 0) return retained
  const index = anchor - plan.sources.filter((i) => i < anchor).length
  return nearestTargetIndex(plan.targets, index, 0)
}

export function bindItemElement<K extends Key>(
  registry: Map<K, Set<HTMLElement>>,
  listeners: Map<HTMLElement, (e: MouseEvent) => void>,
  key: K,
  el: HTMLElement,
  onClick: (event: MouseEvent) => void
): void {
  if (!registry.has(key)) registry.set(key, new Set())
  registry.get(key)!.add(el)
  const previous = listeners.get(el)
  if (previous) el.removeEventListener('click', previous)
  listeners.set(el, onClick)
  el.addEventListener('click', onClick)
}

export function isInteractiveTarget(item: HTMLElement, target: EventTarget | null): boolean {
  const hit = (target as Element | null)?.closest?.(INTERACTIVE)
  return Boolean(hit && hit !== item && item.contains(hit))
}

export function resolveItemLabel<T, K extends Key>(
  items: readonly T[],
  getKey: (item: T) => K,
  getLabel: ((item: T) => string) | undefined,
  key: K
): string {
  const item = items.find((candidate) => getKey(candidate) === key)
  return item !== undefined && getLabel ? getLabel(item) : String(key)
}

export function toggleSelectionAnchor<K extends Key>(
  keys: readonly K[],
  picked: readonly K[],
  sources: ReadonlySet<number>,
  key: K,
  targetIndex: number,
  atOrigin: boolean
): { nextPicked: K[]; anchor: number } | undefined {
  const next = new Set(picked)
  if (!next.delete(key)) next.add(key)
  if (!next.size) return undefined
  const anchor = atOrigin
    ? -1
    : (keys.map((_, i) => i).filter((i) => !sources.has(i))[targetIndex] ?? keys.length)
  return { nextPicked: keys.filter((candidate) => next.has(candidate)), anchor }
}

export function clearListeners(
  listeners: Map<HTMLElement, (e: MouseEvent) => void>,
  removed?: Iterable<HTMLElement>
): void {
  if (removed) {
    for (const el of removed) {
      const listener = listeners.get(el)
      if (listener) el.removeEventListener('click', listener)
      listeners.delete(el)
    }
    return
  }
  for (const [el, listener] of listeners) el.removeEventListener('click', listener)
  listeners.clear()
}

export function observeElements(
  container: HTMLElement | null,
  registry: Map<unknown, Set<HTMLElement>>,
  onResize: () => void
): ResizeObserver | undefined {
  if (typeof ResizeObserver === 'undefined') return undefined
  const observer = new ResizeObserver(onResize)
  if (container) observer.observe(container)
  for (const elements of registry.values()) for (const el of elements) observer.observe(el)
  return observer
}

export function createFlatTrack<T, K extends Key>(
  options: PickPlaceOptions<T, K>
): Track<T, K, ReorderOperation<T, K>> {
  const { getKey } = options
  return {
    sameOrder: (a, b) => sameSequence(a.map(getKey), b.map(getKey)),
    prepare: (items, picked) => {
      const keys = items.map(getKey)
      const selected = new Set(picked)
      const sources = keys.flatMap((key, i) => (selected.has(key) ? [i] : []))
      const source = sources.length === 1 ? sources[0]! : sources
      return {
        sources,
        initial: sources[0]!,
        targets: Array.from({ length: items.length - sources.length + 1 }, (_, index) => ({
          index,
        })),
        operation: (toIndex, current) => ({
          key: keys[sources[0]!]!,
          fromIndex: sources[0]!,
          toIndex,
          keysMoved: sources.map((i) => keys[i]!),
          fromIndexes: [...sources],
          keys: applyMove(keys, source, toIndex),
          items: applyMove(current, source, toIndex),
        }),
      }
    },
  }
}
