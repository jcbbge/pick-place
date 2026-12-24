export type ModelRow = { id: string; group: boolean; parent: string | null }

export type Faults = {
  overlap: string
  ghost: string
  jump: string
  order: string
  teardown: string
  scroll: string
  focus: string
}

const all = (root: ParentNode, query: string) =>
  Array.from(root.querySelectorAll<HTMLElement>(query))
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const sameKeys = (a: string[], b: string[]) => equal([...a].sort(), [...b].sort())
const shift = (row: HTMLElement, across: boolean) => {
  const value = getComputedStyle(row).transform
  if (value === 'none') return 0
  const matrix = new DOMMatrixReadOnly(value)
  return across ? matrix.m41 : matrix.m42
}

function treeError(model: ModelRow[], depth: number) {
  const entries = new Map(model.map((row) => [row.id, row]))
  if (entries.size !== model.length) return 'duplicate model key'
  for (const row of model) {
    let levels = row.group ? 1 : 0
    let parent = row.parent
    const seen = new Set([row.id])
    while (parent !== null) {
      if (seen.has(parent)) return 'cycle at ' + row.id
      const group = entries.get(parent)
      if (!group?.group) return 'unknown parent of ' + row.id
      if (++levels > depth) return 'depth exceeded at ' + row.id
      seen.add(parent)
      parent = group.parent
    }
  }
  return ''
}

export function audit(doc: Document): Faults {
  const faults: Faults = {
    overlap: '',
    ghost: '',
    jump: '',
    order: '',
    teardown: '',
    scroll: '',
    focus: '',
  }
  const root = doc.querySelector<HTMLElement>('main[data-ready]')
  if (!root) return faults
  const lists = all(root, '[data-surface]')
  if (!lists.length || lists.length !== Number(root.dataset.ready))
    faults.order = 'missing fixture list'
  const ghosts = all(doc, '[data-pick-place="ghost"]')
  const owners = lists.filter((list) => list.dataset.status === 'picking')
  if (owners.length > 1 || ghosts.length !== owners.length) {
    faults.ghost = owners.length + ' picks, ' + ghosts.length + ' ghosts'
  }
  for (const list of lists) {
    const port = list.querySelector<HTMLElement>('[data-port]')!
    const across = list.dataset.axis === 'horizontal'
    const horizontalPin = Number(list.dataset.pin ?? 0)
    const rect = port.getBoundingClientRect()
    const start = across ? 'left' : 'top'
    const end = across ? 'right' : 'bottom'
    const outer = list.closest<HTMLElement>('[data-outer]')
    const clipped = outer?.getBoundingClientRect()
    const min = Math.max(
      0,
      clipped?.[start] ?? 0,
      rect[start] + (across ? port.clientLeft + horizontalPin : port.clientTop)
    )
    const max = Math.min(
      clipped?.[end] ?? Infinity,
      across ? innerWidth : innerHeight,
      rect[start] +
        (across ? port.clientLeft + port.clientWidth : port.clientTop + port.clientHeight)
    )
    const rows = all(port, '[data-row]')
    const grips = all(port, '[data-pick-place-handle]')
    const logical = rows.filter((row) => !row.hasAttribute('data-detail'))
    const model: ModelRow[] = JSON.parse(list.dataset.model!)
    const ids = model.map((row) => row.id)
    const selected: string[] = JSON.parse(list.dataset.selected!)
    const picking = list.dataset.status === 'picking'
    const held = rows.filter((row) => row.dataset.pickPlace === 'source')
    const preview: ModelRow[] = JSON.parse(list.dataset.preview!)
    const depth = Number(list.dataset.depth)
    const focus = grips.filter((grip) => grip.getAttribute('tabindex') === '0')
    const pressed = grips.filter((grip) => grip.getAttribute('aria-pressed') === 'true')
    if (
      grips.length !== ids.length ||
      focus.length !== 1 ||
      !sameKeys(
        pressed.map((grip) => grip.closest<HTMLElement>('[data-row]')!.dataset.row!),
        selected
      ) ||
      selected.some((id) => !ids.includes(id)) ||
      picking !== selected.length > 0
    ) {
      faults.focus ||= JSON.stringify({
        stops: focus.length,
        pressed: pressed.length,
        selected,
        grips: grips.length,
      })
    }
    if (
      !equal(
        logical.map((row) => row.dataset.row),
        ids
      ) ||
      !equal(
        logical.map((row) => row.dataset.parent || null),
        model.map((row) => row.parent)
      ) ||
      !sameKeys(
        preview.map((row) => row.id),
        ids
      ) ||
      (port.querySelector('table') &&
        !equal(
          rows.map((row) => row.dataset.row),
          ids.flatMap((id) => [id, id])
        ))
    ) {
      faults.order ||= 'DOM, canonical or preview keys/membership disagree ' + JSON.stringify(ids)
    }
    faults.order ||= list.dataset.orderFault || treeError(model, depth) || treeError(preview, depth)
    const visible = rows
      .filter((row) => row.dataset.pickPlace !== 'source')
      .map((row) => ({ id: row.dataset.row, box: row.getBoundingClientRect() }))
      .filter(({ box }) => box.width && box.height)
      .sort((a, b) => a.box[start] - b.box[start])
    for (let index = 1; index < visible.length; ++index) {
      const a = visible[index - 1]!
      const b = visible[index]!
      const pixels = a.box[end] - b.box[start]
      if (pixels > 1) faults.overlap ||= a.id + ' intersects ' + b.id + ' by ' + pixels
    }
    if (picking) {
      const ghost = ghosts[0]
      const sources = new Set(selected)
      for (const { id, parent } of model)
        if (parent !== null && sources.has(parent)) sources.add(id)
      if (
        !held.length ||
        !equal(
          held.map((row) => row.dataset.row),
          rows.filter((row) => sources.has(row.dataset.row!)).map((row) => row.dataset.row)
        )
      ) {
        faults.ghost ||= 'source rows differ from selected rows and their descendants'
      }
      if (ghost && held.length) {
        const bounds = ghost.getBoundingClientRect()
        const sourceBoxes = held.map((row) => row.getBoundingClientRect())
        const width = across
          ? sourceBoxes.reduce((total, box) => total + box.width, 0)
          : Math.max(...sourceBoxes.map((box) => box.width))
        const expectedWidth = across ? Math.min(width, max - min) : width
        if (
          Math.abs(bounds.width - expectedWidth) > 1 ||
          bounds[start] < min - 1 ||
          bounds[end] > max + 1 ||
          !bounds.width ||
          !bounds.height ||
          !ghost.hasAttribute('inert') ||
          ghost.getAttribute('aria-hidden') !== 'true' ||
          !ghost.hasAttribute('data-pick-place-active') ||
          ghost.querySelector('[id],[aria-pressed="true"],[tabindex="0"]')
        ) {
          faults.ghost ||= JSON.stringify({
            min,
            max,
            start: bounds[start],
            end: bounds[end],
            width: bounds.width,
            expectedWidth,
            active: ghost.hasAttribute('data-pick-place-active'),
          })
        }
        if (list.dataset.untouched === 'true') {
          const expected = Math.min(
            Math.max(sourceBoxes[0]![start], min),
            Math.max(min, max - (bounds[end] - bounds[start]))
          )
          if (
            !equal(model, preview) ||
            list.dataset.origin !== list.dataset.destination ||
            Math.abs(bounds[start] - expected) > 1 ||
            rows.some(
              (row) => row.dataset.pickPlace !== 'source' && Math.abs(shift(row, across)) > 0.5
            )
          )
            faults.jump ||= JSON.stringify({
              origin: list.dataset.origin,
              dest: list.dataset.destination,
              expected,
              actual: bounds[start],
              selected,
              sizes: held.map((row) => [
                row.dataset.row,
                row.getBoundingClientRect()[start],
                row.getBoundingClientRect()[end],
              ]),
              portOffset: port.scrollTop,
              model,
            })
        }
      }
    }
    if (list.dataset.status === 'idle' && !list.hasAttribute('data-settling')) {
      const residue = rows.find(
        (row) =>
          row.style.opacity === '0' ||
          row.style.transform ||
          row.style.transition ||
          row.dataset.pickPlace ||
          row.hasAttribute('data-pick-place-drop-group') ||
          row.hasAttribute('data-pick-place-active')
      )
      if (residue) faults.teardown ||= 'leftover preview on ' + residue.dataset.row
      if (list.dataset.restore && list.dataset.restore !== list.dataset.model)
        faults.teardown ||= 'cancel or rejection changed order or parents'
    }
    if (outer && list.dataset.outerLock && Number(list.dataset.outerLock) !== outer.scrollTop) {
      faults.scroll ||= 'outer scroll changed ' + list.dataset.outerLock + ' -> ' + outer.scrollTop
    }
  }
  return faults
}
