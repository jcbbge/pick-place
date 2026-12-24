import { audit } from '../bombadil/audit.js'

export function instrument(root: HTMLElement) {
  const outer = root.querySelector<HTMLElement>('[data-outer]')
  const lists = Array.from(root.querySelectorAll<HTMLElement>('[data-surface]'))
  const hits: Record<string, number> = {}
  const seen = (key: string) => {
    hits[key] = (hits[key] ?? 0) + 1
    root.dataset.activity = JSON.stringify(hits)
  }
  const unlock = () => lists.forEach((list) => delete list.dataset.outerLock)
  const controller = new AbortController()
  const options = { capture: true, passive: true, signal: controller.signal }
  window.addEventListener('resize', unlock, options)
  window.addEventListener(
    'wheel',
    (event) => {
      const port = (event.target as Element).closest<HTMLElement>(
        '[data-status="picking"] [data-port]'
      )
      if (!port) {
        if (
          (event.target as Element).closest('[data-outer]') &&
          root.querySelector('[data-status="picking"]')
        )
          seen('outer')
        unlock()
        return
      }
      const across = port.closest('[data-axis="horizontal"]')
      const overflow = across
        ? port.scrollWidth > port.clientWidth
        : port.scrollHeight > port.clientHeight
      seen(overflow ? 'overflow' : 'short')
    },
    { ...options, passive: false }
  )
  const outside = (event: Event) => {
    if (
      !(event.target as Element).closest('[data-surface]') ||
      (event as KeyboardEvent).key === 'Tab'
    )
      unlock()
  }
  window.addEventListener(
    'touchmove',
    (event) => {
      if (!(event.target as Element).closest('[data-status="picking"] [data-port]')) unlock()
    },
    options
  )
  window.addEventListener('pointerdown', outside, options)
  window.addEventListener('keydown', outside, options)
  for (const list of lists) {
    const port = list.querySelector<HTMLElement>('[data-port]')!
    const data = list.dataset
    const mark = (event: Event) => {
      const target = event.target as HTMLElement
      const grip = target.closest('[data-pick-place-handle]')
      const key = (event as KeyboardEvent).key
      const control = target.closest<HTMLElement>('[data-action]')?.dataset.action
      if (key === 'Tab') return
      // A grip can retain focus after an outer scroll has taken the entire list out
      // of view. A key delivered there cannot start another pick or stop that scroll.
      const keyboard = key || (event.type === 'click' && (event as MouseEvent).detail === 0)
      if (outer && grip && keyboard && data.status === 'idle') {
        const bounds = outer.getBoundingClientRect()
        const box = port.getBoundingClientRect()
        if (box.bottom <= bounds.top || box.top >= bounds.bottom) return
      }
      if (
        control === 'outer' ||
        control === 'width' ||
        (control === 'banner' && data.status === 'idle')
      )
        unlock()
      const scrollInput = event.type === 'wheel' || event.type === 'touchmove'
      const operation = (control === 'place' || control === 'cancel') && !scrollInput
      if (
        outer &&
        data.outerLock === undefined &&
        (!scrollInput || data.status === 'picking') &&
        (port.contains(target) || operation)
      ) {
        data.outerLock = String(outer.scrollTop)
        data.lockEvent = [
          event.type,
          target.tagName,
          (event as MouseEvent).clientY,
          port.getBoundingClientRect().top,
          key,
        ].join('/')
      }
      const starts = grip && (event.type === 'click' || key === 'Enter' || key === ' ')
      if (data.status === 'idle' && starts) {
        data.before = data.model
        data.untouched = 'true'
        delete data.restore
        delete data.origin
      } else if (data.status === 'picking') {
        if ((control === 'cancel' && !scrollInput) || (grip && key === 'Escape')) {
          data.restore = data.before
          if (event.type === 'click' || key === 'Escape') seen('cancel')
        }
        if (control === 'external' && event.type === 'click') seen('interruption')
        if (control === 'banner' && event.type === 'click') seen('banner')
        if (event.type === 'click' && target.closest('[data-body]')) seen('body')
        if (
          (scrollInput && port.contains(target)) ||
          (event.type === 'click' && port.contains(target)) ||
          (grip && key && /^(Arrow.+|Home|End|j|k|J|K|Enter| )$/.test(key))
        ) {
          data.untouched = 'false'
        }
      }
      if (control === 'external') {
        delete data.restore
        data.untouched = 'false'
      }
    }
    for (const event of ['keydown', 'click', 'wheel', 'touchmove', 'pointerdown'])
      list.addEventListener(event, mark, options)
    const observe = new MutationObserver(() => {
      if (data.status === 'picking' && data.origin === undefined) data.origin = data.destination
      if (data.status === 'idle') delete data.origin
    })
    observe.observe(list, {
      attributes: true,
      attributeFilter: ['data-status', 'data-destination'],
    })
    controller.signal.addEventListener('abort', () => observe.disconnect())
  }
  root.dataset.ready = String(lists.length)
  let frame = 0
  const inspectFrame = () => {
    const moving = root
      .getAnimations({ subtree: true })
      .some(
        (animation) =>
          animation instanceof CSSTransition &&
          animation.transitionProperty === 'transform' &&
          animation.effect?.getTiming().duration === 160 &&
          animation.playState === 'running' &&
          Number(animation.currentTime) > 0 &&
          Number(animation.currentTime) < 160
      )
    if (moving) seen('animatedFrames')
    const faults = audit(document)
    if (Object.values(faults).some(Boolean)) {
      root.dataset.frameFault = JSON.stringify(faults)
      return
    }
    frame = requestAnimationFrame(inspectFrame)
  }
  frame = requestAnimationFrame(inspectFrame)
  return () => {
    controller.abort()
    cancelAnimationFrame(frame)
  }
}
