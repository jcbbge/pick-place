export type SaveMode = 'sync' | 'async' | 'reject'

/**
 * A stand-in for the consumer's persistence. The package never saves; it hands
 * the reordered items to onReorder and this decides what saving looks like.
 */
export function makeOnReorder<T>(
  setItems: (items: T[]) => unknown,
  mode: SaveMode,
  onSave: () => void
) {
  return (op: { items: T[] }): void | Promise<unknown> => {
    if (mode === 'sync') {
      setItems(op.items)
      onSave()
      return
    }
    if (mode === 'async') {
      return new Promise<void>((resolve) => {
        setTimeout(() => {
          setItems(op.items)
          onSave()
          resolve()
        }, 600)
      })
    }
    return new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('Simulated save failure')), 400)
    })
  }
}
