export function restoreFocus(handle: HTMLElement | undefined, container: HTMLElement | null): void {
  if (handle?.isConnected) handle.focus({ preventScroll: true })
  else if (container && container.hasAttribute('tabindex')) container.focus({ preventScroll: true })
}

export function mirrorFocus(handle: HTMLElement | undefined, ghost: HTMLElement): () => void {
  const sync = () => {
    ghost.toggleAttribute(
      'data-pick-place-focus',
      !!handle && handle.ownerDocument.activeElement === handle
    )
  }
  sync()
  handle?.addEventListener('focus', sync)
  handle?.addEventListener('blur', sync)
  return () => {
    handle?.removeEventListener('focus', sync)
    handle?.removeEventListener('blur', sync)
    ghost.removeAttribute('data-pick-place-focus')
  }
}
