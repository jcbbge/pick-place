// A compositor can still be finishing a wheel gesture when the next click picks a row.
// Track in-progress scrolls once per document so a new pick only stops existing motion.
const tracking = new WeakMap<Document, { users: number; release: () => void }>()
const moving = new WeakMap<EventTarget, number>()

export function trackScrolls() {
  if (typeof document === 'undefined') return
  const doc = document
  let tracker = tracking.get(doc)
  if (!tracker) {
    const record = (event: Event) => {
      const target = event.target
      if (!target) return
      if (event.type === 'scrollend') moving.delete(target)
      else moving.set(target, performance.now())
    }
    doc.addEventListener('scroll', record, { capture: true, passive: true })
    doc.addEventListener('scrollend', record, { capture: true, passive: true })
    tracker = {
      users: 0,
      release() {
        doc.removeEventListener('scroll', record, true)
        doc.removeEventListener('scrollend', record, true)
        tracking.delete(doc)
      },
    }
    tracking.set(doc, tracker)
  }
  const state = tracker
  state.users++
  return () => {
    if (--state.users === 0) state.release()
  }
}

export function settleScroll(el: HTMLElement) {
  const page = el === document.scrollingElement
  const target = page ? window : el
  const previous = moving.get(page ? document : el)
  const { scrollTop: top, scrollLeft: left } = el
  const hold = () => target.scrollTo?.({ top, left, behavior: 'instant' })
  hold()
  if (previous === undefined || performance.now() - previous > 120) return
  let frame = 0
  const inputs = ['wheel', 'pointerdown', 'touchstart', 'keydown', 'resize']
  const release = () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('scroll', correct, true)
    for (const name of inputs) window.removeEventListener(name, release, true)
  }
  const stable = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(release)
    })
  }
  const correct = (event: Event) => {
    if (event.target !== (page ? document : el) || (el.scrollTop === top && el.scrollLeft === left))
      return
    hold()
    stable()
  }
  window.addEventListener('scroll', correct, { capture: true, passive: true })
  for (const name of inputs)
    window.addEventListener(name, release, { capture: true, passive: true })
  stable()
  return release
}
