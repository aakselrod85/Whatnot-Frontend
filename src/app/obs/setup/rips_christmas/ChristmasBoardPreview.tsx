'use client'

// The real board:rips_flat under the Christmas scene, with local sale fixtures (nothing reaches the
// backend). Shows the 'christmas_auto' tiers and, as cells sell, the Christmas fresco behind them.
import {useMemo, useState} from 'react'
import {Teams} from '@/app/common/teams'
import type {Event, WNStream} from '@/app/entity/entities'
import type {Element, LayoutConfig} from '@/app/obs/layout/schema'
import {StaticLayoutDataProvider, type LayoutData} from '@/app/obs/layout/useLayoutData'
import {RipsFlatBoard} from '@/app/obs/layout/elements/board-rips-flat/RipsFlatBoard'
import {RIPS_TILE_SETS, type RipsBackStyle, type RipsTileSet} from '@/app/obs/layout/elements/board-rips-flat/RipsFlatCell'

const TEAMS = [...Teams, 'Miscellaneous']
export const BOARD_H = 260

// Stable pseudo-random order for "sell some", so a reload sells the same cells.
const SHUFFLED = [...TEAMS].map((t, i) => ({t, k: (i * 7919) % 101})).sort((a, b) => a.k - b.k).map((v) => v.t)

// A hook, not a component: the page places the board under the scene and its controls elsewhere.
export function useChristmasBoardPreview(initialSold = 0) {
    const [sold, setSold] = useState<string[]>(() => SHUFFLED.slice(0, initialSold))
    const [tileSet, setTileSet] = useState<RipsTileSet>('christmas_auto')
    const [backStyle, setBackStyle] = useState<RipsBackStyle>('flip_art')
    const [mount, setMount] = useState(0)
    const box = {x: 0, y: 0, w: 1080, h: BOARD_H}
    const element: Element = {kind: 'board', variant: 'rips_flat', tileSet, backStyle, cellOrder: 'tier', soldPlacement: 'sides', placements: {all: box}}
    const events: Event[] = useMemo(() => TEAMS.map((team, i) => ({
        id: i + 1, index: i, break_id: 1, team, price: 0, is_giveaway: false, note: '', quantity: 1, giveaway_type: 0,
        customer: sold.includes(team) ? 'Preview buyer' : '',
    })), [sold])
    const data: LayoutData = {
        config: {} as LayoutConfig, channel: null,
        stream: {id: 1, active_break_id: 1} as WNStream, breakObject: null, events, series: null,
        priceRanges: [], teamPrices: [], seriesCount: null, pick2: null, stashorpass: null,
        boxesPerBreak: null, countSettings: null, photos: [], cardsBoardSettings: null,
        seriesPriceRanges: [], lastFetched: {events: 1}, refetch: () => {},
    }
    const unsold = SHUFFLED.filter((t) => !sold.includes(t))
    return {
        board: (
            <div style={{position: 'relative', width: 1080, height: BOARD_H}}>
                <StaticLayoutDataProvider value={data}>
                    <RipsFlatBoard key={mount} elementKey="xmas-preview" element={element} box={box} phase="all" />
                </StaticLayoutDataProvider>
            </div>
        ),
        controls: (
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', fontSize: 13}}>
                <strong>Board</strong>
                <label>Tiles <select value={tileSet} onChange={(e) => setTileSet(e.target.value as RipsTileSet)}>{RIPS_TILE_SETS.map((v) => <option key={v}>{v}</option>)}</select></label>
                <label>Back <select value={backStyle} onChange={(e) => setBackStyle(e.target.value as RipsBackStyle)}><option value="flip_art">Flip art (fresco)</option><option value="tiles">Grey tiles</option></select></label>
                <button type="button" className="btn btn-sm btn-outline-light" disabled={!unsold.length} onClick={() => setSold((s) => [...s, unsold[0]])}>Sell one</button>
                <button type="button" className="btn btn-sm btn-outline-light" onClick={() => setSold(SHUFFLED.slice(0, 12))}>12 sold</button>
                <button type="button" className="btn btn-sm btn-outline-light" onClick={() => setSold(TEAMS)}>Sell all</button>
                <button type="button" className="btn btn-sm btn-outline-light" onClick={() => setSold([])}>Refund all</button>
                <button type="button" className="btn btn-sm btn-outline-light" onClick={() => setMount((v) => v + 1)} title="A page reload picks a new fresco">Remount</button>
                <span style={{opacity: 0.7}}>{sold.length}/{TEAMS.length} sold · reload the page for another fresco</span>
            </div>
        ),
    }
}
