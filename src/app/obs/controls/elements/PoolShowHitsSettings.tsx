'use client'

// Settings block of the `poolShowHits` element (pool-show-hits-plan.md): a Chaser card / Side card
// switch (remembered in localStorage, not in the layout config), the hits strip of the active break
// in both modes, then the card grid or the side-card team buttons. The strip and the grid stay in
// step through the window event in hitsEvent.ts.

import {useState} from 'react'
import type {WNBreak} from '@/app/entity/entities'
import type {DurableCue, TransientCue} from '@/app/obs/layout/schema'
import BreakHitsPanel from './BreakHitsPanel'
import BuildCardGrid from './BuildCardGrid'
import SideCardTeams from './SideCardTeams'

const MODE_KEY = 'pool-show-hits-mode'

type Mode = 'chaser' | 'side'

export default function PoolShowHitsSettings({channelId, activeBreak, elementKey, onFireCue, onEmitCue}: {
    channelId: number
    activeBreak?: WNBreak | null
    elementKey: string
    onFireCue?: (cue: DurableCue) => void
    onEmitCue?: (cue: TransientCue) => void
}) {
    const [mode, setMode] = useState<Mode>(() => {
        try {
            return localStorage.getItem(MODE_KEY) === 'side' ? 'side' : 'chaser'
        } catch {
            return 'chaser'
        }
    })

    function updateMode(next: Mode) {
        setMode(next)
        try { localStorage.setItem(MODE_KEY, next) } catch { /* private window */ }
    }

    if (!activeBreak) return <div className="text-secondary">No active break</div>

    return (
        <div>
            <div className="btn-group btn-group-sm mb-2" role="group" aria-label="Pool show hits mode">
                <button type="button" className={`btn ${mode === 'chaser' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => updateMode('chaser')}>Chaser card</button>
                <button type="button" className={`btn ${mode === 'side' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => updateMode('side')}>Side card</button>
            </div>
            {/* A card hit removed from the strip puts its card back on the board: tell OBS at once. */}
            <BreakHitsPanel breakId={activeBreak.id} onRemoved={() => onFireCue?.({kind: 'photos-changed'})}/>
            {mode === 'chaser'
                ? <BuildCardGrid channelId={channelId} activeBreak={activeBreak} elementKey={elementKey} onFireCue={onFireCue} onEmitCue={onEmitCue} showHitsPanel={false}/>
                : <SideCardTeams breakId={activeBreak.id} streamId={activeBreak.day_id}/>}
        </div>
    )
}
