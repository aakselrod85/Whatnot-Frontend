'use client'

// "Hits of this break" strip (series-to-build-plan.md §11): the board hits of one break, their
// pending count and a "Confirm hits" button. Shared by the cards settings panel and the break
// page's switch-failed message. Refetches on mount, when `refreshKey` changes and on a modest
// interval; the `error` text of every call is shown verbatim.

import {useCallback, useEffect, useState} from 'react'
import {getEndpoints, postChecked} from '@/app/lib/backend'
import {HITS_CHANGED_EVENT, notifyHitsChanged} from './hitsEvent'
import type {BreakHitsResponse, ConfirmHitsResponse, UnresolvedHit} from '@/app/entity/entities'

// Hits are almost never changed from MOB AIO during a show, so a slow background poll is enough;
// marking cards and confirming refresh the list right away.
const POLL_MS = 60000

export default function BreakHitsPanel({breakId, title = 'Hits of this break', refreshKey = 0, onConfirmed, onRemoved}: {
    breakId: number
    title?: string
    /** Bump to refetch right away (e.g. after hits were added). */
    refreshKey?: number
    onConfirmed?: () => void
    /** Called after a hit was removed (its card is back on the board). */
    onRemoved?: () => void
}) {
    const [hits, setHits] = useState<BreakHitsResponse | null>(null)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [confirming, setConfirming] = useState(false)
    const [confirmError, setConfirmError] = useState<string | null>(null)
    const [unresolved, setUnresolved] = useState<UnresolvedHit[]>([])
    // Two-step remove: the first press on a hit's cross arms it, the second removes the hit.
    const [removeArmed, setRemoveArmed] = useState<number | null>(null)
    const [removing, setRemoving] = useState(false)
    const [removeError, setRemoveError] = useState<string | null>(null)

    const load = useCallback(async () => {
        const r = await postChecked<BreakHitsResponse>(getEndpoints().break_hits, {break_id: breakId})
        if (r.error || !r.data) {
            setLoadError(r.error ?? 'Failed to load hits')
            return
        }
        setLoadError(null)
        setHits(r.data)
    }, [breakId])

    useEffect(() => {
        setHits(null)
        setUnresolved([])
        setConfirmError(null)
        setRemoveArmed(null)
        setRemoveError(null)
    }, [breakId])

    useEffect(() => {
        load()
        const id = setInterval(load, POLL_MS)
        return () => clearInterval(id)
    }, [load, refreshKey])

    // Another block (BuildCardGrid) added/removed a hit: reload only, never dispatch from here.
    useEffect(() => {
        window.addEventListener(HITS_CHANGED_EVENT, load)
        return () => window.removeEventListener(HITS_CHANGED_EVENT, load)
    }, [load])

    async function confirm() {
        setConfirming(true)
        setConfirmError(null)
        const r = await postChecked<ConfirmHitsResponse>(getEndpoints().break_confirm_hits, {break_id: breakId})
        setConfirming(false)
        if (r.error) {
            setConfirmError(r.error)
        } else {
            setUnresolved(r.data?.unresolved ?? [])
            onConfirmed?.()
        }
        load()
    }

    async function remove(hitId: number) {
        setRemoving(true)
        setRemoveError(null)
        const r = await postChecked(getEndpoints().break_hit_remove, {hit_id: hitId})
        setRemoving(false)
        setRemoveArmed(null)
        if (r.error) {
            setRemoveError(r.error)
        } else {
            onRemoved?.()
            // Other blocks (the side-card grid, a second card grid) follow; our own listener reloads too.
            notifyHitsChanged()
        }
        load()
    }

    const pending = hits?.pending ?? 0

    return (
        <div className="border rounded p-2 mb-2">
            <div className="d-flex align-items-center gap-2 flex-wrap">
                <strong className="small">{title}</strong>
                <span className={`badge ${pending > 0 ? 'text-bg-warning' : 'text-bg-secondary'}`}>{pending} pending</span>
                <button
                    type="button"
                    className="btn btn-sm btn-primary ms-auto"
                    disabled={confirming || pending === 0}
                    onClick={confirm}
                >
                    {confirming ? 'Confirming…' : 'Confirm hits'}
                </button>
            </div>
            {loadError && <div className="text-danger small mt-1">{loadError}</div>}
            {confirmError && <div className="text-danger small mt-1">{confirmError}</div>}
            {removeError && <div className="text-danger small mt-1">{removeError}</div>}
            {unresolved.length > 0 && (
                <div className="small mt-1">
                    <div className="text-warning">Confirmed, but the buyer is not filled for:</div>
                    <ul className="mb-0">
                        {unresolved.map((u) => <li key={u.hit_id}>{u.description}: {u.reason}</li>)}
                    </ul>
                </div>
            )}
            {hits && hits.hits.length > 0 && (
                <div className="d-flex flex-column gap-1 mt-2" style={{maxHeight: '160px', overflowY: 'auto'}}>
                    {hits.hits.map((h) => (
                        <div key={h.id} className="d-flex align-items-center gap-2 small">
                            {h.url && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={h.url} alt="" style={{height: '32px', width: 'auto', borderRadius: '2px'}}/>
                            )}
                            <span className="flex-grow-1 text-truncate">{h.description}</span>
                            {/* A side-card hit (manual, made for a spot on this page) gets its cross to the
                                left of the team; it removes at once, no arming. */}
                            {h.source === 'manual' && h.spot_id != null && (
                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-danger py-0"
                                    title="Remove this side-card hit"
                                    aria-label={`Remove hit ${h.description}`}
                                    disabled={removing}
                                    onClick={() => { setRemoveError(null); remove(h.id) }}
                                >✕</button>
                            )}
                            <span className="text-secondary">{h.team || h.username}</span>
                            <span className={`badge ${h.status === 'confirmed' ? 'text-bg-success' : 'text-bg-warning'}`}>{h.status}</span>
                            {h.source === 'manual' ? (
                                h.spot_id != null ? null :
                                <span className="text-secondary" title="A side-card hit or one typed in MOB AIO: remove it on the show's page there">MOB AIO</span>
                            ) : h.locked ? (
                                <span className="text-secondary" title="The buyer is filled, so this hit can no longer be removed">locked</span>
                            ) : removeArmed === h.id ? (
                                <>
                                    <button type="button" className="btn btn-sm btn-danger py-0" disabled={removing} onClick={() => remove(h.id)}>
                                        {removing ? 'Removing…' : 'Remove hit'}
                                    </button>
                                    <button type="button" className="btn btn-sm btn-outline-secondary py-0" disabled={removing} onClick={() => setRemoveArmed(null)}>Cancel</button>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-danger py-0"
                                    title="Remove this hit: the card goes back on the board"
                                    aria-label={`Remove hit ${h.description}`}
                                    onClick={() => { setRemoveError(null); setRemoveArmed(h.id) }}
                                >✕</button>
                            )}
                        </div>
                    ))}
                </div>
            )}
            {hits && hits.hits.length === 0 && !loadError && <div className="text-secondary small mt-1">No hits yet.</div>}
        </div>
    )
}
