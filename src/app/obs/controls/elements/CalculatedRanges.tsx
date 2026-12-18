'use client'

// Read-only list of price-range rows calculated from the planned show (series_id 0).
import type {SeriesPriceRange} from '@/app/entity/entities'
import {rangeLabel} from '@/app/lib/priceRange'
import {BUILD_NOTE} from './useBreakSeries'

export default function CalculatedRanges({rows}: {rows: SeriesPriceRange[]}) {
    return (
        <div>
            {rows.map((r, i) => (
                <div key={i} className="d-flex gap-2 small">
                    <span>{rangeLabel(r)}</span>
                    <span className="fw-bold">&times; {r.count}</span>
                </div>
            ))}
            <div className="text-secondary small">{BUILD_NOTE}</div>
        </div>
    )
}
