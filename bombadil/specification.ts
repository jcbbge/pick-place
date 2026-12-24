import { always, eventually } from '@antithesishq/bombadil'
import { extract } from '@antithesishq/bombadil/browser'
import { audit, type Faults } from './audit.ts'

export * from '@antithesishq/bombadil/browser/defaults/properties'
export { interactions } from './interactions.ts'

const ready = extract(({ document }) => !!document.querySelector('main[data-ready]'))
const faults = extract(({ document }) => {
  const first = document.querySelector('main')?.getAttribute('data-frame-fault')
  return first ? (JSON.parse(first) as Faults) : audit(document)
})
export const mounted = eventually(() => ready.current).within(3, 'seconds')
export const no_row_overlap = always(() => !faults.current.overlap)
export const single_bounded_ghost = always(() => !faults.current.ghost)
export const no_jump_on_pick = always(() => !faults.current.jump)
export const order_and_key_conservation = always(() => !faults.current.order)
export const clean_teardown_on_idle = always(() => !faults.current.teardown)
export const scroll_containment = always(() => !faults.current.scroll)
export const focus_and_aria_consistency = always(() => !faults.current.focus)
