'use client'

// Loads the active break's "series" through the break-keyed route (series-to-build-phase2-plan.md
// §7): `source === 'build'` means it was answered from the planned show (MOB AIO), where name,
// total and side price are read-only and only `used_cards` is writable; `source === 'series'`
// is the holder series, which behaves exactly as before (full-replace `series_update`).

import {useCallback, useEffect, useRef, useState} from 'react'
import {getEndpoints, post, postChecked} from '@/app/lib/backend'
import type {SeriesPriceRange, SeriesWithCount, WNBreak} from '@/app/entity/entities'

export const BUILD_NOTE = 'From the planned show (MOB AIO)'

type SeriesFields = Pick<SeriesWithCount, 'name' | 'used_cards' | 'total_cards' | 'default_price'>

export function useBreakSeries(activeBreak?: WNBreak | null) {
    const breakId = activeBreak?.id ?? null
    // Also a dependency, so a series change on the break reloads at once.
    const seriesId = activeBreak?.series_id ?? null
    const [series, setSeries] = useState<SeriesWithCount | null>(null)
    const [writeError, setWriteError] = useState<string | null>(null)
    const breakRef = useRef(breakId)
    breakRef.current = breakId

    const reload = useCallback(async () => {
        if (!breakId) {
            setSeries(null)
            return
        }
        const d = await post(getEndpoints().break_series, {break_id: breakId})
        if (breakRef.current !== breakId) return
        if (d === null || d === undefined) setSeries(null)
        else if (!('error' in d)) setSeries(d as SeriesWithCount)
    }, [breakId])

    // eslint-disable-next-line react-hooks/exhaustive-deps -- seriesId only re-triggers the load
    useEffect(() => { setSeries(null); void reload() }, [reload, seriesId])

    // Full-replace write of the four series fields with `patch` applied. A build goes through the
    // break-keyed route (only used_cards is stored there); a series through series_update as before.
    // Resolves `{error}` on failure so useSettingWrite marks it, with the text kept in `writeError`.
    const updateSeries = useCallback(async (base: SeriesWithCount, patch: Partial<SeriesFields>): Promise<any> => {
        setWriteError(null)
        const next: SeriesFields = {
            name: base.name,
            used_cards: base.used_cards,
            total_cards: base.total_cards,
            default_price: base.default_price,
            ...patch,
        }
        if (base.source === 'build') {
            const r = await postChecked(getEndpoints().break_series_update, {break_id: breakId, ...next})
            if (r.error) {
                setWriteError(r.error)
                return {error: r.error}
            }
            return r.data ?? {success: true}
        }
        return post(getEndpoints().series_update, {id: base.id, ...next})
    }, [breakId])

    return {series, setSeries, reload, updateSeries, writeError, clearWriteError: () => setWriteError(null)}
}

// The active break's price-range rows through the break-keyed route. Rows with `series_id === 0`
// are calculated from the planned show (read-only); rows with a real series_id come from a
// `price_ranges` series attached to the break (which takes precedence).
export function useBreakPriceRanges(activeBreak?: WNBreak | null) {
    const breakId = activeBreak?.id ?? null
    const seriesId = activeBreak?.series_id ?? null
    const [rows, setRows] = useState<SeriesPriceRange[]>([])

    useEffect(() => {
        setRows([])
        if (!breakId) return
        let cancelled = false
        post(getEndpoints().break_price_ranges, {break_id: breakId})
            .then((d: SeriesPriceRange[]) => { if (!cancelled && Array.isArray(d)) setRows(d) })
        return () => { cancelled = true }
    }, [breakId, seriesId])

    return rows
}
