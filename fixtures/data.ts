import type { GroupedEntry } from '../src/index.js'
import type { ModelRow } from '../bombadil/audit.js'

export type Row = GroupedEntry<string> & { name: string; size: number }
const titles = [
  'First light',
  'North bridge',
  'Long shadows',
  'The quay',
  'Island ferry',
  'Greenhouse',
  'Field notes',
  'Dusk',
]
export const item = (i: number, groupId: string | null = null): Row => ({
  kind: 'item',
  id: 'r' + i,
  groupId,
  name: titles[i % titles.length] + (i < titles.length ? '' : ' ' + (i + 1)),
  size: [40, 56, 75, 120][i % 4]!,
})
const group = (id: string, name: string, parentGroupId: string | null = null): Row => ({
  kind: 'group',
  id,
  name,
  parentGroupId,
  size: 48,
})
export function initial(depth: number, count: number): Row[] {
  if (!depth) return Array.from({ length: count }, (_, i) => item(i))
  return [
    item(0),
    group('g', 'Morning'),
    item(1, 'g'),
    item(2, 'g'),
    ...(depth === 2
      ? [group('s', 'Interlude', 'g'), item(3, 's'), group('t', 'Empty chapter', 'g')]
      : []),
    item(4),
    group('h', 'Afternoon'),
    item(5, 'h'),
    group('z', 'Empty chapter'),
    item(6),
  ]
}
export const parent = (row: Row) => (row.kind === 'group' ? row.parentGroupId : row.groupId)
export const describe = (rows: readonly Row[]) =>
  JSON.stringify(
    rows.map((row): ModelRow => ({ id: row.id, group: row.kind === 'group', parent: parent(row) }))
  )
