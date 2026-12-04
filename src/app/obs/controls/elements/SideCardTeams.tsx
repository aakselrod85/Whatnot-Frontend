'use client'

// "Side card" mode of the poolShowHits block (pool-show-hits-plan.md §2): one button per spot of the
// active break; a click opens the break popup (current break preselected, double click confirms)
// and records a side-card hit for that team's spot in the picked break. A spot that
// already has a side-card hit moves to the end, dimmed, and a click on it removes that hit. Spots
// fill in during a break, so the list reloads every 30s. A backend error is shown verbatim.

import {useCallback, useEffect, useState} from 'react'
import {getEndpoints, post, postChecked} from '@/app/lib/backend'
import {TeamIconSrc} from '@/app/common/teams'
import {NoCustomer} from '@/app/entity/entities'
import type {BreakHitsResponse, Event} from '@/app/entity/entities'
import {HITS_CHANGED_EVENT, notifyHitsChanged} from './hitsEvent'
import BreakPickPopup from './BreakPickPopup'

const RELOAD_MS = 30000
const TILE_PX = 104
const ICON_PX = 64

export default function SideCardTeams({breakId, streamId}: {breakId: number, streamId: number}) {
    const [spots, setSpots] = useState<Event[] | null>(null)
    const [loadError, setLoadError] = useState<string | null>(null)
    // spot id -> id of its side-card hit (manual + spot_id, see BoardHitRow). Newest wins if doubled.
    const [hitBySpot, setHitBySpot] = useState<Map<number, number>>(new Map())
    // The spot whose break popup is open; null = closed.
    const [popupSpot, setPopupSpot] = useState<Event | null>(null)
    const [busyId, setBusyId] = useState<number | null>(null)
    const [message, setMessage] = useState<{text: string, ok: boolean} | null>(null)

    const load = useCallback(async () => {
        const r: {events?: Event[]} | null = await post(getEndpoints().break_events, {break_id: breakId})
        if (!r || !Array.isArray(r.events)) {
            setLoadError('Failed to load teams')
            return
        }
        setLoadError(null)
        setSpots([...r.events].sort((a, b) => a.index - b.index))
    }, [breakId])

    const loadHits = useCallback(async () => {
        const r = await postChecked<BreakHitsResponse>(getEndpoints().break_hits, {break_id: breakId})
        if (r.error || !r.data) return
        const next = new Map<number, number>()
        for (const h of r.data.hits) {
            if (h.source === 'manual' && h.spot_id != null) next.set(h.spot_id, h.id)
        }
        setHitBySpot(next)
    }, [breakId])

    useEffect(() => {
        setSpots(null)
        setHitBySpot(new Map())
        setMessage(null)
    }, [breakId])

    useEffect(() => {
        load()
        loadHits()
        const id = setInterval(() => { load(); loadHits() }, RELOAD_MS)
        return () => clearInterval(id)
    }, [load, loadHits])

    // A hit added here or removed in the strip: reload only, never dispatch from the listener.
    useEffect(() => {
        window.addEventListener(HITS_CHANGED_EVENT, loadHits)
        return () => window.removeEventListener(HITS_CHANGED_EVENT, loadHits)
    }, [loadHits])

    // Popup confirm. The grid's spots are the active break's; for another break the hit goes to the
    // same team's spot there (same giveaway flag first, then a regular spot, then any).
    async function hitInBreak(spot: Event, targetBreakId: number): Promise<string | null> {
        let spotId = spot.id
        if (targetBreakId !== breakId) {
            const r: {events?: Event[]} | null = await post(getEndpoints().break_events, {break_id: targetBreakId})
            if (!r || !Array.isArray(r.events)) return 'Failed to load the teams of that break'
            const same = r.events.filter((e) => e.team === spot.team)
            const match = same.find((e) => e.is_giveaway === spot.is_giveaway) ?? same.find((e) => !e.is_giveaway) ?? same[0]
            if (!match) return `That break has no spot for ${spot.team}.`
            spotId = match.id
        }
        const r = await postChecked(getEndpoints().break_spot_hit, {break_id: targetBreakId, spot_id: spotId})
        return r.error ?? null
    }

    function onHitDone() {
        const team = popupSpot?.team ?? ''
        setPopupSpot(null)
        // The new hit shows in the "Hits of this break" strip right away.
        notifyHitsChanged()
        setMessage({text: `Side card hit: ${team}`, ok: true})
    }

    async function unhit(spot: Event, hitId: number) {
        setBusyId(spot.id)
        setMessage(null)
        const r = await postChecked(getEndpoints().break_hit_remove, {hit_id: hitId})
        setBusyId(null)
        // Reload either way: on an error the hit may already be gone.
        notifyHitsChanged()
        setMessage(r.error ? {text: r.error, ok: false} : {text: `Side card hit removed: ${spot.team}`, ok: true})
    }

    // Hit spots go to the end, each group in spot order (the sort above is stable).
    const ordered = spots === null ? null : [
        ...spots.filter((s) => !hitBySpot.has(s.id)),
        ...spots.filter((s) => hitBySpot.has(s.id)),
    ]

    return (
        <div>
            {message && <div className={`small mb-2 ${message.ok ? 'text-success' : 'text-danger'}`}>{message.text}</div>}
            {loadError && <div className="text-danger small mb-2">{loadError}</div>}
            {spots === null && !loadError && <div className="text-secondary small">Loading…</div>}
            {spots !== null && spots.length === 0 && <div className="text-secondary small">No teams in this break.</div>}
            {/* Fixed px tile and icon sizes on purpose: browser zoom (Ctrl +/-) scales px, so the
                operator sizes the grid with the page zoom, and auto-fill reflows the columns. */}
            <div style={{display: 'grid', gridTemplateColumns: `repeat(auto-fill, ${TILE_PX}px)`, gap: '6px'}}>
                {ordered?.map((s) => {
                    const hasBuyer = s.customer !== '' && s.customer !== NoCustomer
                    const hitId = hitBySpot.get(s.id)
                    const isHit = hitId !== undefined
                    return (
                        <button
                            key={s.id}
                            type="button"
                            className={`btn ${isHit ? 'btn-secondary' : 'btn-outline-secondary'} d-flex flex-column align-items-center p-1 position-relative`}
                            style={{width: `${TILE_PX}px`, minWidth: 0, opacity: isHit ? 0.5 : 1}}
                            title={isHit ? `${s.team}: hit. Click to remove the hit` : s.team}
                            aria-label={isHit ? `Remove side card hit for ${s.team}` : `Side card hit for ${s.team}`}
                            aria-pressed={isHit}
                            disabled={busyId === s.id}
                            onClick={() => { if (isHit) unhit(s, hitId); else { setMessage(null); setPopupSpot(s) } }}
                        >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={TeamIconSrc(s.team)} alt={s.team} style={{height: `${ICON_PX}px`, width: `${ICON_PX}px`, objectFit: 'contain'}}/>
                            <span className={`small text-truncate w-100 text-center${hasBuyer ? '' : ' text-secondary'}`}>
                                {hasBuyer ? s.customer : 'no buyer yet'}
                            </span>
                            {s.is_giveaway && (
                                <span className="badge text-bg-info position-absolute top-0 end-0" style={{fontSize: '9px'}} title="Giveaway spot">GA</span>
                            )}
                        </button>
                    )
                })}
            </div>
            {popupSpot && (
                <BreakPickPopup
                    streamId={streamId}
                    activeBreakId={breakId}
                    cards={[]}
                    subject={`Side card hit for ${popupSpot.team}`}
                    onPick={(id) => hitInBreak(popupSpot, id)}
                    onDone={onHitDone}
                    onCancel={() => setPopupSpot(null)}
                />
            )}
        </div>
    )
}
