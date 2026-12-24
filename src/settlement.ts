import { isThenable } from './flatTrack.js'

interface Settlement {
  result: unknown
  isActive: () => boolean
  setStatus: (status: 'idle') => void
  restoreFocus: () => void
  finishPreview: () => void
  scheduleClear: (finish: () => void) => void
  onReject: (cause: unknown) => void
}

export function settlePlacement(hooks: Settlement) {
  if (isThenable(hooks.result)) {
    hooks.restoreFocus()
    const finish = () => {
      if (!hooks.isActive()) return false
      hooks.finishPreview()
      hooks.setStatus('idle')
      return true
    }
    void Promise.resolve(hooks.result).then(finish, (cause: unknown) => {
      if (finish()) hooks.onReject(cause)
    })
    return
  }
  hooks.setStatus('idle')
  hooks.restoreFocus()
  hooks.scheduleClear(() => {
    if (hooks.isActive()) hooks.finishPreview()
  })
}
