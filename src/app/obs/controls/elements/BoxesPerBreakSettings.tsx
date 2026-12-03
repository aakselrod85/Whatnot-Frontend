'use client'

// Settings for the widget:boxesPerBreak element. Keyed by the active break (series-to-build-phase2-
// plan.md §7): the backend answers from the planned show's pool when the break has one, else from
// the break's series. Save pushes a `boxesPerBreak` spine refetch cue via useSettingWrite.ts so OBS
// sees the new amount immediately rather than waiting for the spine's poll. A show with no pool
// answers an error on save, shown beside the button.

import {useEffect, useState} from 'react'
import {getEndpoints, post, postChecked} from '@/app/lib/backend'
import type {WNBreak} from '@/app/entity/entities'
import type {DurableCue} from '@/app/obs/layout/schema'
import {useSettingWrite} from './useSettingWrite'

export default function BoxesPerBreakSettings({activeBreak, onFireCue}: {
    activeBreak?: WNBreak | null
    onFireCue?: (cue: DurableCue) => void
}) {
    const breakId = activeBreak?.id ?? null
    const seriesId = activeBreak?.series_id ?? null
    const [amount, setAmount] = useState<number | null>(null)
    const [errorText, setErrorText] = useState<string | null>(null)
    const {save: writeSetting, saving, status, reset} = useSettingWrite(onFireCue)

    useEffect(() => {
        setAmount(null)
        if (!breakId) return
        let cancelled = false
        post(getEndpoints().break_boxes_per_break, {break_id: breakId})
            .then((d: { amount: number }) => { if (!cancelled && d && !('error' in d)) setAmount(d.amount) })
        return () => { cancelled = true }
    }, [breakId, seriesId])

    async function save() {
        if (!breakId || amount === null) return
        setErrorText(null)
        await writeSetting('boxesPerBreak', async () => {
            const r = await postChecked(getEndpoints().break_boxes_per_break_update, {break_id: breakId, amount})
            if (r.error) {
                setErrorText(r.error)
                return {error: r.error}
            }
            return r.data ?? {success: true}
        })
    }

    if (!breakId) {
        return <div className="text-secondary small">No active series on the current break.</div>
    }

    return (
        <div className="d-flex align-items-center gap-2 flex-wrap">
            <label className="form-label mb-0 text-nowrap">Amount</label>
            <input
                type="number"
                className="form-control form-control-sm"
                style={{width: '120px'}}
                value={amount ?? ''}
                disabled={amount === null}
                onChange={(e) => { setAmount(parseInt(e.target.value) || 0); setErrorText(null); reset() }}
            />
            <button className="btn btn-sm btn-primary" onClick={save} disabled={amount === null || saving}>
                {saving ? 'Saving…' : 'Save'}
            </button>
            {status === 'ok' && <span className="text-success small">Saved</span>}
            {status === 'error' && <span className="text-danger small">{errorText ?? 'Error'}</span>}
        </div>
    )
}
