import { trackScrolls } from './momentum.js'
import { createEffect, createMemo, createSignal, getOwner, onCleanup, untrack } from 'solid-js'
import { createAnnouncer } from './announce.js'
import { connectedElements, pruneRegistry, type Registry } from './geometry.js'
import { createLayout } from './layout.js'
import { createHandles } from './handle.js'
import { mirrorFocus, restoreFocus as focusHandle } from './focus.js'
import { validateKeys } from './model.js'
import type { GroupDropSlot } from './groups.js'
import { createPreview } from './preview.js'
import { settlePlacement } from './settlement.js'
import { bindViewport } from './viewport.js'
import { mountGhost } from './ghost.js'
import { normalizeScroller, revealRows } from './containment.js'
import {
  bindItemElement,
  clearListeners,
  createFlatTrack,
  isInteractiveTarget,
  resolveNextDestination,
  sameSequence,
  toggleSelectionAnchor,
  type Key,
  type MovePlan,
  type Track,
} from './flatTrack.js'
import type {
  PickPlace,
  PickPlaceError,
  PickPlaceOptions,
  PickPlaceStatus,
  ReorderOperation,
} from './types.js'

export function createPickPlace<T, K extends Key>(
  options: PickPlaceOptions<T, K>
): PickPlace<T, K> {
  return createPickPlaceController(options, createFlatTrack(options))
}
export function createPickPlaceController<T, K extends Key, Op extends ReorderOperation<T, K>>(
  options: Omit<PickPlaceOptions<T, K>, 'onReorder'> & {
    onReorder: (op: Op) => void | Promise<unknown>
  },
  track: Track<T, K, Op>
) {
  if (getOwner() == null) throw new Error('createPickPlace must be called under a Solid owner')

  const stopTracking = options.scrollContainer ? trackScrolls() : undefined
  const horizontal = options.orientation === 'horizontal'
  const { say, context: describe, groupLabel, dispose } = createAnnouncer(options)
  const preview = createPreview<K>(horizontal)
  const registry: Registry<K> = new Map()
  const listeners = new Map<HTMLElement, (e: MouseEvent) => void>()
  const handles = new Map<K, HTMLElement>()

  let status: PickPlaceStatus = 'idle'
  let picked: readonly K[] = []
  let focusedKey: K | undefined
  let dest = 0
  let plan: MovePlan<T, K, Op> | undefined
  let sources = new Set<number>()
  let snapshot: readonly T[] = []
  let keys: K[] = []
  let ghost: HTMLDivElement | null = null
  let stopMirror: (() => void) | undefined
  let placedKey: K | undefined
  let container: HTMLElement | null = null
  let unbind: (() => void) | undefined
  let clearFrame = 0
  let token = 0
  let opBefore: readonly T[] | undefined
  let disposed = false

  const [statusSignal, setStatusSignal] = createSignal<PickPlaceStatus>('idle')
  const [selection, setSelection] = createSignal<{
    keys: readonly K[]
    plan: MovePlan<T, K, Op>
    dest: number
  }>()
  const [errorSignal, setErrorSignal] = createSignal<PickPlaceError<T, K, Op>>()
  const [opSignal, setOpSignal] = createSignal<{ items: T[]; before: readonly T[] }>()
  const setStatus = (next: PickPlaceStatus) => ((status = next), setStatusSignal(next))
  const setOp = (op: { items: T[]; before: readonly T[] } | undefined) => (
    (opBefore = op?.before),
    setOpSignal(op)
  )
  const publish = () => setSelection({ keys: picked, plan: plan!, dest })
  const canonicalKeys = (): K[] => options.items().map(options.getKey)

  const previewItems = createMemo<readonly T[]>(() => {
    const canonical = options.items()
    const op = opSignal()
    if (op) return track.sameOrder(canonical, op.before) ? op.items : canonical
    const active = selection()
    if (active && track.sameOrder(canonical, snapshot)) {
      return active.plan.operation(active.dest, canonical).items
    }
    return canonical
  })
  const previewKeys = createMemo(() => previewItems().map(options.getKey))

  const messageContext = (index = dest) => describe(picked, plan!.targets, index)

  const restoreFocus = (key: K | undefined) => {
    focusHandle(key === undefined ? undefined : handles.get(key), container)
  }
  const focusGhost = (key: K) => {
    focusedKey = key
    stopMirror?.()
    stopMirror =
      ghost && sources.has(keys.indexOf(key)) ? mirrorFocus(handles.get(key), ghost) : undefined
  }
  const prune = () => {
    clearListeners(listeners, pruneRegistry(registry))
    for (const [key, handle] of handles) if (!handle.isConnected) handles.delete(key)
  }

  const sourceRows = () => plan!.sources.flatMap((i) => connectedElements(registry, keys[i]!))
  const applyPreview = (snap = false) => {
    const slot = plan!.targets[dest]?.slot
    if (ghost && slot) {
      ghost.dataset.pickPlaceDepth = String(
        slot.groupId === null ? 0 : (track.depth?.(snapshot, slot.groupId) ?? 1)
      )
      ghost.dataset.pickPlaceDestination = groupLabel(slot)!
    }
    preview.apply(keys, registry, sources, layout.displacement, slot?.groupId, snap)
  }
  const layout = createLayout<K>({
    horizontal,
    registry,
    offsets: preview.offsets,
    prune,
    rows: sourceRows,
    ghost: () => ghost,
    container: () => container,
    bounds: options.viewportBounds,
    keys: () => keys,
    sources: () => plan!.sources,
    targets: () => plan!.targets,
    destination: () => dest,
    repaint: () => applyPreview(true),
    interrupt: () => stopPick('interrupted'),
    moved: (next) => {
      dest = next
      applyPreview()
      publish()
      say('destination', messageContext(), true)
    },
  })

  const removeGhost = () => {
    stopMirror?.()
    stopMirror = undefined
    ghost?.remove()
    ghost = null
  }
  const detach = () => {
    unbind?.()
    unbind = undefined
    removeGhost()
  }
  const clearPreview = () => {
    if (clearFrame) cancelAnimationFrame(clearFrame)
    clearFrame = 0
    preview.clear()
  }
  const finishPreview = () => {
    clearPreview()
    setOp(undefined)
  }
  const endPick = () => {
    picked = []
    plan = undefined
    setSelection(undefined)
  }

  const stopPick = (
    kind: 'interrupted' | 'cancelled' | 'unchanged',
    error?: PickPlaceError<T, K, Op>,
    returnFocus = true
  ) => {
    const key = picked.length === 1 ? picked[0] : (focusedKey ?? picked[0])
    const context = untrack(() => messageContext(plan!.initial))
    detach()
    finishPreview()
    setStatus('idle')
    if (error) setErrorSignal(() => error)
    say(kind, context)
    endPick()
    if (returnFocus) restoreFocus(key)
  }
  const cancel = () => {
    if (status === 'picking') stopPick('cancelled')
  }

  const buildGhost = (key: K) => {
    layout.prepare()
    ghost = mountGhost(sourceRows(), horizontal)
    focusGhost(key)
    applyPreview(true)
    return layout.align(false)
  }
  const pick = (key: K): boolean => {
    if (disposed || status !== 'idle' || options.disabled?.() === true) return false
    const current = options.items()
    const nextKeys = current.map(options.getKey)
    if (!nextKeys.includes(key)) return false
    const duplicates = validateKeys(nextKeys)
    if (duplicates.length > 0) {
      setErrorSignal(() => ({ kind: 'duplicate-key', keys: duplicates }))
      return false
    }
    finishPreview()
    prune()
    if (connectedElements(registry, key).length === 0) return false

    token += 1
    container = normalizeScroller(options.scrollContainer?.())
    snapshot = [...current]
    keys = nextKeys
    picked = [key]
    plan = track.prepare(snapshot, picked)
    sources = new Set(plan.sources)
    dest = plan.initial
    if (!buildGhost(key)) {
      detach()
      finishPreview()
      endPick()
      return false
    }
    unbind = bindViewport({
      container,
      horizontal,
      registry: registry as Registry<unknown>,
      onGesture: layout.onGesture,
      onScroll: layout.scroll,
      onResize: layout.resize,
      track: layout.track,
      bounds: options.viewportBounds,
      interrupt: () => stopPick('interrupted', undefined, false),
      ghost: () => ghost,
      move: (delta) => setDestination(dest + delta),
      place,
    })
    setErrorSignal(undefined)
    setStatus('picking')
    publish()
    say('picked', messageContext())
    return true
  }

  const togglePick = (key: K): boolean => {
    if (status === 'idle') return pick(key)
    if (status !== 'picking' || !plan || options.disabled?.() === true) return false
    if (!keys.includes(key) || !connectedElements(registry, key).length) return false
    if (!track.sameOrder(options.items(), snapshot)) {
      stopPick('interrupted')
      return false
    }
    focusedKey = key
    const previous = plan.targets[dest]!
    const atOrigin = dest === plan.initial
    const toggled = toggleSelectionAnchor(keys, picked, sources, key, previous.index, atOrigin)
    if (!toggled) {
      cancel()
      return true
    }
    const { anchor } = toggled
    picked = toggled.nextPicked
    plan = track.prepare(snapshot, picked)
    sources = new Set(plan.sources)
    dest = resolveNextDestination(plan, previous, atOrigin, anchor)
    removeGhost()
    clearPreview()
    if (!buildGhost(key)) {
      stopPick('interrupted')
      return false
    }
    publish()
    say('picked', messageContext())
    return true
  }

  const setDestination = (index: number) => {
    if (status !== 'picking' || !plan || !Number.isFinite(index)) return
    dest = Math.min(Math.max(Math.trunc(index), 0), plan.targets.length - 1)
    applyPreview()
    publish()
    if (!layout.align(true)) {
      stopPick('interrupted')
      return
    }
    say('destination', messageContext(), true)
  }
  const setDropSlot = (slot: GroupDropSlot<K>): boolean => {
    const index = plan?.findTarget?.(slot) ?? -1
    if (status !== 'picking' || index < 0) return false
    setDestination(index)
    return true
  }
  const chooseRow = (key: K) => {
    const index = keys.indexOf(key)
    if (!plan || index < 0 || sources.has(index)) return
    const rank = index - plan.sources.filter((i) => i < index).length
    const forward = index > plan.sources[0]!
    const next =
      track.chooseRow?.(snapshot[index]!, plan.targets, rank, forward) ?? rank + Number(forward)
    if (next >= 0) {
      setDestination(next)
      if (document.activeElement === document.body || document.activeElement === container)
        restoreFocus(focusedKey ?? picked[0])
    }
  }

  const place = () => {
    if (status !== 'picking' || !plan) return
    const current = options.items()
    if (!track.sameOrder(current, snapshot)) {
      stopPick('interrupted')
      return
    }
    const operation = plan.operation(dest, current)
    if (track.sameOrder(snapshot, operation.items)) {
      stopPick('unchanged')
      return
    }
    const before = snapshot
    const context = messageContext()
    const failureContext = messageContext(plan.initial)
    const focus = picked.length === 1 ? operation.key : (focusedKey ?? operation.key)
    detach()

    const mine = ++token
    placedKey = focus
    const active = document.activeElement
    if (active instanceof HTMLElement && [...handles.values()].includes(active)) active.blur()
    preview.freeze()
    for (const index of plan.sources) {
      const key = keys[index]!
      preview.showPlaced(connectedElements(registry, key), key, layout.sourceOffset(index))
    }
    setOp({ items: operation.items, before })
    endPick()
    setStatus('pending')
    const failure = (cause: unknown) => {
      setErrorSignal(() => ({ kind: 'reorder-failed', cause, operation }))
      say('failed', failureContext)
    }
    let result: unknown
    try {
      result = options.onReorder(operation)
    } catch (cause) {
      if (disposed) return
      finishPreview()
      setStatus('idle')
      failure(cause)
      restoreFocus(focus)
      return
    }
    if (disposed) {
      void Promise.resolve(result).catch(() => {})
      return
    }
    say('placed', context)
    settlePlacement({
      result,
      isActive: () => !disposed && token === mine,
      setStatus,
      restoreFocus: () => {
        queueMicrotask(() => {
          if (
            !disposed &&
            token === mine &&
            (document.activeElement === document.body || document.activeElement === active)
          )
            restoreFocus(focus)
        })
      },
      finishPreview,
      scheduleClear: (fn) => {
        clearFrame = requestAnimationFrame(() => {
          clearFrame = 0
          fn()
        })
      },
      onReject: failure,
    })
  }

  const onItemClick = (key: K, event: MouseEvent) => {
    if (status !== 'picking' || picked.includes(key)) return
    if (isInteractiveTarget(event.currentTarget as HTMLElement, event.target)) return
    chooseRow(key)
  }
  const handle = createHandles<K>({
    keys: canonicalKeys,
    status: () => status,
    selected: (key) => picked.includes(key),
    pressed: (key) => selection()?.keys.includes(key) ?? false,
    handles,
    horizontal,
    pick,
    togglePick,
    place,
    cancel,
    chooseRow,
    focus: focusGhost,
    reveal: (key) => {
      const port = normalizeScroller(options.scrollContainer?.())
      revealRows(connectedElements(registry, key), port, horizontal, options.viewportBounds?.())
      if (status === 'picking') layout.acknowledge()
    },
    moveDestination: (delta) => setDestination(dest + delta),
  })

  createEffect(
    () => {
      const items = options.items()
      return { items, nextKeys: items.map(options.getKey) }
    },
    ({ items, nextKeys }) => {
      if (disposed) return
      if (status === 'idle') {
        const present = new Set(nextKeys)
        for (const [key, rows] of registry) {
          if (present.has(key)) continue
          clearListeners(listeners, rows)
          registry.delete(key)
          handles.delete(key)
        }
      }
      if (status === 'picking') {
        const duplicates = validateKeys(nextKeys)
        if (duplicates.length > 0)
          stopPick('interrupted', { kind: 'duplicate-key', keys: duplicates })
        else if (!sameSequence(nextKeys, keys) || !untrack(() => track.sameOrder(items, snapshot)))
          stopPick('interrupted')
        else layout.resize()
        return
      }
      if (
        opBefore &&
        (!sameSequence(nextKeys, keys) || !untrack(() => track.sameOrder(items, opBefore!)))
      ) {
        finishPreview()
        if (placedKey !== undefined && document.activeElement === document.body)
          restoreFocus(placedKey)
      }
    }
  )
  createEffect(
    () => options.disabled?.() === true,
    (isDisabled) => {
      if (isDisabled) cancel()
    }
  )
  onCleanup(() => {
    stopTracking?.()
    disposed = true
    token += 1
    detach()
    clearPreview()
    clearListeners(listeners)
    registry.clear()
    handles.clear()
    dispose()
  })

  const destinationSlot = () => {
    const active = selection()
    return active?.plan.targets[active.dest]?.slot
  }
  const empty: readonly K[] = []
  return {
    status: statusSignal,
    pickedKey: () => selection()?.keys[0],
    pickedKeys: () => selection()?.keys ?? empty,
    destination: () => selection()?.dest,
    destinationCount: () => selection()?.plan.targets.length ?? options.items().length,
    dropSlots: () =>
      selection()?.plan.targets.flatMap(({ slot }) => (slot === undefined ? [] : [slot])) ?? [],
    destinationSlot,
    destinationLabel: () => groupLabel(destinationSlot()),
    previewKeys,
    previewItems,
    error: errorSignal,
    pick,
    togglePick,
    place,
    cancel,
    setDestination,
    setDropSlot,
    moveDestination: (delta: number) => setDestination(dest + delta),
    clearError: () => setErrorSignal(undefined),
    item: (key: K) => (el: HTMLElement) =>
      bindItemElement(registry, listeners, key, el, (event) => onItemClick(key, event)),
    handle,
  }
}
