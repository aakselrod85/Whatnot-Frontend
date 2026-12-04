// Window event that keeps two card-grid blocks (and the hits strip) in step: dispatched after every
// successful hit add / remove / un-mark, listened to by BuildCardGrid and BreakHitsPanel. Listeners
// only reload, they never dispatch, so it cannot loop.
export const HITS_CHANGED_EVENT = 'mob:board-hits-changed'

export function notifyHitsChanged() {
    window.dispatchEvent(new CustomEvent(HITS_CHANGED_EVENT))
}
