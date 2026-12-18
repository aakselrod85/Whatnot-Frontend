export type MobTraceLevel = 'OK' | 'INFO' | 'WARN' | 'ERR'

let verbose = false

if (typeof window !== 'undefined') {
    window.addEventListener('mob_trace_config', ((e: CustomEvent) => {
        try {
            const d = typeof e.detail === 'string' ? JSON.parse(e.detail) : e.detail
            verbose = !!(d && d.verbose)
        } catch (_) {
            // ignore malformed config
        }
    }) as EventListener)
}

function clock(): string {
    const d = new Date()
    const p = (n: number, w = 2) => String(n).padStart(w, '0')
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`
}

export function mobTrace(stage: string, level: MobTraceLevel, msg: string, data?: unknown, traceId?: string) {
    if (typeof window === 'undefined') return
    if (level === 'WARN' || level === 'ERR' || verbose) {
        const line = '[MOB] ' + clock() + ' FE ' + stage + ' ' + level.padEnd(4) + ' #' + (traceId || '----') + ' ' + msg
        const fn = level === 'ERR' ? console.error : level === 'WARN' ? console.warn : console.log
        if (data !== undefined) fn(line, data)
        else fn(line)
    }
    try {
        let safe: unknown = data
        try {
            JSON.stringify(data)
        } catch (_) {
            safe = '[unserializable data]'
        }
        window.dispatchEvent(new CustomEvent('mob_trace_event', {
            detail: JSON.stringify({ts: Date.now(), stage, level, id: traceId ?? null, msg, data: safe}),
        }))
    } catch (_) {
        // tracing must never break the page
    }
}
