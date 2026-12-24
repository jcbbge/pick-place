export interface Row {
  id: string
  label: string
  /** How many paragraphs the row renders, so row heights vary. */
  lines: number
}

export interface TableItem {
  id: string
  label: string
  details: string[]
}

export function makeRows(prefix: string, count: number): Row[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix.toLowerCase()}-${i + 1}`,
    label: `${prefix} ${i + 1}`,
    lines: 1 + ((i * 7) % 4),
  }))
}

export function makeTableItems(): TableItem[] {
  return [
    { id: 't1', label: 'Alpha', details: ['alpha detail'] },
    { id: 't2', label: 'Beta', details: ['beta detail'] },
    { id: 't3', label: 'Gamma', details: ['gamma detail one', 'gamma detail two'] },
    { id: 't4', label: 'Delta', details: ['delta detail'] },
    { id: 't5', label: 'Epsilon', details: ['epsilon detail'] },
  ]
}
