import { isThenable } from './flatTrack.js';
export function settlePlacement(hooks) {
    if (isThenable(hooks.result)) {
        hooks.restoreFocus();
        const finish = () => {
            if (!hooks.isActive())
                return false;
            hooks.finishPreview();
            hooks.setStatus('idle');
            return true;
        };
        void Promise.resolve(hooks.result).then(finish, (cause) => {
            if (finish())
                hooks.onReject(cause);
        });
        return;
    }
    hooks.setStatus('idle');
    hooks.restoreFocus();
    hooks.scheduleClear(() => {
        if (hooks.isActive())
            hooks.finishPreview();
    });
}
