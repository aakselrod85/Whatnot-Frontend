'use client'

// Break popup for build cards (series-to-build-plan.md §11): pick the break the listed cards went
// to. The active break is preselected and marked; Enter confirms, Escape cancels. Not the Bootstrap
// JS modal — same shell as LayoutImageGallery (.ctl-gallery-*). A backend error is shown verbatim
// and the popup stays open.

import {useEffect, useRef, useState} from 'react'
import {getEndpoints, post, postChecked} from '@/app/lib/backend'
import {sortBreaksById} from '@/app/common/breaks'
import type {Photo, WNBreak} from '@/app/entity/entities'

export default function BreakPickPopup({streamId, activeBreakId, cards, subject, onPick, onDone, onCancel}: {
    streamId: number
    activeBreakId: number | null
    cards: Photo[]
    /** Side-card use (SideCardTeams): no cards, this line says what is being recorded instead. */
    subject?: string
    /** Side-card use: called with the picked break in place of the board_hit post; returns an error text or null. */
    onPick?: (breakId: number) => Promise<string | null>
    onDone: () => void
    onCancel: () => void
}) {
    const [breaks, setBreaks] = useState<WNBreak[] | null>(null)
    const [selected, setSelected] = useState<number | null>(activeBreakId)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const panelRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        let alive = true
        post(getEndpoints().stream_breaks, {id: streamId}).then((r: WNBreak[]) => {
            if (!alive) return
            if (Array.isArray(r)) {
                setBreaks(sortBreaksById(r.filter((b) => !b.is_deleted)))
            } else {
                setBreaks([])
                setError('Failed to load breaks')
            }
        })
        panelRef.current?.focus()
        return () => { alive = false }
    }, [streamId])

    // breakId: the double click passes the clicked break because setSelected has not landed yet.
    const nothing = !onPick && cards.length === 0

    async function submit(breakId?: number) {
        const target = breakId ?? selected
        if (target === null || submitting || nothing) return
        setSubmitting(true)
        setError(null)
        const err = onPick
            ? await onPick(target)
            : (await postChecked(getEndpoints().board_hit, {break_id: target, item_ids: cards.map((c) => c.id)})).error
        setSubmitting(false)
        if (err) {
            setError(err)
            return
        }
        onDone()
    }

    return (
        <div className="ctl-gallery-backdrop" onClick={onCancel}>
            <div
                ref={panelRef}
                tabIndex={-1}
                className="ctl-gallery-panel"
                role="dialog"
                aria-modal="true"
                aria-label="Choose break"
                style={{outline: 'none'}}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                    if (e.key === 'Escape') { e.preventDefault(); onCancel() }
                    else if (e.key === 'Enter') { e.preventDefault(); submit() }
                }}
            >
                <div className="ctl-gallery-header">
                    <h5 className="mb-0">Which break?</h5>
                    <button type="button" className="ctl-gallery-close" aria-label="Close" onClick={onCancel}>×</button>
                </div>
                <div className="ctl-gallery-body">
                    {subject !== undefined ? <div className="small mb-2">{subject}</div> : <>
                        <div className="small mb-1">Cards that will be taken ({cards.length}):</div>
                        <ul className="small mb-2">
                            {cards.map((c) => <li key={c.id}>{c.name || '—'}{c.team ? ` · ${c.team}` : ''}</li>)}
                        </ul>
                    </>}
                    {breaks === null && <div className="text-secondary">Loading…</div>}
                    {breaks !== null && (
                        <div className="list-group mb-2">
                            {breaks.map((b) => (
                                <button
                                    key={b.id}
                                    type="button"
                                    className={`list-group-item list-group-item-action d-flex align-items-center${selected === b.id ? ' active' : ''}`}
                                    onClick={() => setSelected(b.id)}
                                    onDoubleClick={() => { setSelected(b.id); submit(b.id) }}
                                >
                                    <span>{b.name}</span>
                                    {b.id === activeBreakId && <span className="badge text-bg-info ms-auto">current</span>}
                                </button>
                            ))}
                        </div>
                    )}
                    {error && <div className="text-danger mb-2">{error}</div>}
                    <div className="d-flex gap-2">
                        <button type="button" className="btn btn-primary" disabled={selected === null || submitting || nothing} onClick={() => submit()}>
                            {submitting ? 'Saving…' : 'Confirm'}
                        </button>
                        <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancel</button>
                    </div>
                </div>
            </div>
        </div>
    )
}
