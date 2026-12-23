'use client'

// Dispatches to the per-kind widget-settings component for a registry entry. These settings are
// not part of LayoutConfig — they save immediately to their own endpoints, same as
// src/app/channel/[id]/widgets/page.tsx did before this builder replaced it.
//
// Table-driven (obs-layout-adding-elements-plan.md §B) rather than a `switch`: the old switch's
// `default: "No settings."` meant a registry id missing a case looked intentional instead of
// forgotten (see the plan's "soft spot" table). `SETTINGS_PANELS satisfies Record<RegistryId, …>`
// makes a missing id a compile error instead — every id must appear, `null` where there is
// deliberately no panel.

import type {WNBreak} from '@/app/entity/entities'
import type {ReactElement} from 'react'
import type {RegistryId} from '@/app/obs/layout/registry'
import type {DurableCue, Element, LayoutConfig, Phase, TransientCue} from '@/app/obs/layout/schema'
import type {PatchElement} from './ElementBlock'
import Pick2Settings from './Pick2Settings'
import StashOrPassSettings from './StashOrPassSettings'
import BoxesPerBreakSettings from './BoxesPerBreakSettings'
import NameSettings from './NameSettings'
import CountSettings from './CountSettings'
import CardsSettings from './CardsSettings'
import CobraBoardSettings from './CobraBoardSettings'
import ClassicBoardSettings from './ClassicBoardSettings'
import RipsFlatBoardSettings from './RipsFlatBoardSettings'
import SportStyleBoardSettings from './SportStyleBoardSettings'
import SportPricedBoardSettings from './SportPricedBoardSettings'
import FrameSettings from './FrameSettings'
import StashOrPassWrapSettings from './StashOrPassWrapSettings'
import ResultsSettings from './ResultsSettings'
import ThinResultsSettings from './ThinResultsSettings'
import TextSettings from './TextSettings'
import ImageBoxSettings from './ImageBoxSettings'
import PriceRangesSettings from './PriceRangesSettings'
import PriceSignSettings from './PriceSignSettings'
import RipsSceneSettings from './RipsSceneSettings'
import TickerSettings from './TickerSettings'
import CameraShelfSettings from './CameraShelfSettings'
import ObsToggleSettings from './ObsToggleSettings'
import FaceCamSettings from './FaceCamSettings'
import PoolShowHitsSettings from './PoolShowHitsSettings'
import HitSequenceSettings from './HitSequenceSettings'
import DimmerSettings from './DimmerSettings'
import TeamBreakdownSettings from './TeamBreakdownSettings'
import type { MyOBSWebsocket } from '@/app/entity/my_obs_websocket'

type Props = {
    registryId: RegistryId
    channelId: number
    seriesId?: number | null
    activeBreak?: WNBreak | null
    onBreakRefresh?: () => unknown
    elementKey: string
    element: Element
    currentPhase: Phase
    config: LayoutConfig
    onPatchElement: PatchElement
    // Lets a settings panel push a cue through the same state-update path the Actions strip uses
    // (obs-layout-plan.md §2.8). Every panel that writes to the backend gets this so it can push
    // an immediate spine refetch as part of saving (see useSettingWrite.ts) rather than leaving
    // OBS to catch up on the spine's own poll.
    onFireCue?: (cue: DurableCue) => void
    onEmitCue?: (cue: TransientCue) => void
    // The live obs-websocket connection (obs-camera-shelf-plan.md §7) — added so a settings panel
    // can talk to OBS directly (today: CameraShelfSettings' OBS-source dropdown), not just push
    // config. A compiler-visible change: every existing panel entry below keeps working unchanged
    // since each one destructures only the props it uses.
    obs: MyOBSWebsocket | null
    isConnected: boolean
}

type SettingsRenderer = (p: Props) => ReactElement

// All three wrap builds share one config shape (target/pad/laneFontSize/speed/holdMs), so they
// share one settings panel — see registry.ts's notes on the parallel builds. A shared constant
// rather than three copies of the same arrow.
const wrapSettings: SettingsRenderer = ({elementKey, element, config, currentPhase, onPatchElement}) => (
    <StashOrPassWrapSettings
        elementKey={elementKey}
        element={element}
        config={config}
        currentPhase={currentPhase}
        onPatchElement={onPatchElement}
    />
)

// Every registry id must appear — `null` is an explicit "no settings" decision, not a fall-through
// (obs-layout-adding-elements-plan.md §B). The `satisfies Record<RegistryId, …>` below is what
// fails to compile when a new registry id is added without deciding this either way.
const SETTINGS_PANELS = {
    'board:flat': null,
    'board:classic': ({elementKey, element, onPatchElement}) => <ClassicBoardSettings elementKey={elementKey} element={element} onPatchElement={onPatchElement}/>,
    // Shares one settings panel with `board:cobra_flat` (cobra-flat-board-plan.md §6): the tier
    // thresholds are channel-wide, and are the only setting either board reads. The "Side Cards
    // Price" card the panel also carries is irrelevant to cobra_flat but harmless.
    'board:cobra': ({channelId, activeBreak, onFireCue}) => <CobraBoardSettings channelId={channelId} activeBreak={activeBreak} onFireCue={onFireCue}/>,
    'board:cobra_flat': ({channelId, activeBreak, onFireCue}) => <CobraBoardSettings channelId={channelId} activeBreak={activeBreak} onFireCue={onFireCue}/>,
    // Tile art only: the prices controls were removed on request (2026-10-07). The board still
    // orders by tier, reading the channel-wide thresholds set from a cobra/cobra_flat block (or the
    // pricing.ts defaults when none were ever set).
    'board:rips_flat': ({elementKey, element, onPatchElement}) => <RipsFlatBoardSettings elementKey={elementKey} element={element} onPatchElement={onPatchElement}/>,
    'board:sport_style': ({elementKey, element, currentPhase, channelId, activeBreak, onPatchElement, onEmitCue, onFireCue}) => (
        <SportStyleBoardSettings elementKey={elementKey} element={element} currentPhase={currentPhase} channelId={channelId} activeBreak={activeBreak} onPatchElement={onPatchElement} onEmitCue={onEmitCue} onFireCue={onFireCue}/>
    ),
    'board:sport_priced': ({elementKey, element, currentPhase, channelId, activeBreak, onPatchElement, onEmitCue, onFireCue}) => (
        <SportPricedBoardSettings elementKey={elementKey} element={element} currentPhase={currentPhase} channelId={channelId} activeBreak={activeBreak} onPatchElement={onPatchElement} onEmitCue={onEmitCue} onFireCue={onFireCue}/>
    ),
    'widget:pick2': ({channelId, onFireCue}) => <Pick2Settings channelId={channelId} onFireCue={onFireCue}/>,
    'widget:stashorpass': ({channelId, onFireCue}) => <StashOrPassSettings channelId={channelId} onFireCue={onFireCue}/>,
    'widget:name': ({activeBreak, onFireCue}) => <NameSettings activeBreak={activeBreak} onFireCue={onFireCue}/>,
    'widget:boxesPerBreak': ({activeBreak, onFireCue}) => <BoxesPerBreakSettings activeBreak={activeBreak} onFireCue={onFireCue}/>,
    // boxesLeft has no settings of its own — falls to "No settings.".
    'widget:boxesLeft': null,
    // The "show percentage" setting is channel-wide and only affects the chasersLeft display
    // (obs-layout-plan.md §2.7).
    'widget:chasersLeft': ({channelId, elementKey, activeBreak, onFireCue}) => (
        <CountSettings channelId={channelId} elementKey={elementKey} activeBreak={activeBreak} onFireCue={onFireCue}/>
    ),
    results: ({elementKey, element, onPatchElement}) => <ResultsSettings elementKey={elementKey} element={element} onPatchElement={onPatchElement}/>,
    resultsThin: ({elementKey, element, onPatchElement}) => <ThinResultsSettings elementKey={elementKey} element={element} onPatchElement={onPatchElement}/>,
    cards: ({channelId, activeBreak, elementKey, element, onPatchElement, onFireCue, onEmitCue}) => (
        <CardsSettings
            channelId={channelId}
            activeBreak={activeBreak}
            elementKey={elementKey}
            element={element}
            onPatchElement={onPatchElement}
            onFireCue={onFireCue}
            onEmitCue={onEmitCue}
        />
    ),
    ripbar: null,
    reserved: null,
    'frame:static': ({elementKey, element, currentPhase, onPatchElement}) => (
        <FrameSettings elementKey={elementKey} element={element} currentPhase={currentPhase} onPatchElement={onPatchElement}/>
    ),
    'animation:stashOrPassWrap': wrapSettings,
    'animation:stashOrPassWrapTl': wrapSettings,
    'animation:stashOrPassWrapRing': wrapSettings,
    'animation:stashOrPassSportStyle': wrapSettings,
    text: ({elementKey, element, onPatchElement}) => <TextSettings elementKey={elementKey} element={element} onPatchElement={onPatchElement}/>,
    'image-box': ({elementKey, element, channelId, currentPhase, onPatchElement}) => (
        <ImageBoxSettings
            elementKey={elementKey}
            element={element}
            channelId={channelId}
            currentPhase={currentPhase}
            onPatchElement={onPatchElement}
        />
    ),
    priceRanges: ({elementKey, element, onPatchElement, activeBreak, onFireCue}) => (
        <PriceRangesSettings
            elementKey={elementKey}
            element={element}
            onPatchElement={onPatchElement}
            activeBreak={activeBreak}
            onFireCue={onFireCue}
        />
    ),
    priceSign: ({elementKey, element, onPatchElement, activeBreak, onBreakRefresh, onFireCue}) => (
        <PriceSignSettings
            elementKey={elementKey}
            element={element}
            onPatchElement={onPatchElement}
            activeBreak={activeBreak}
            onBreakRefresh={onBreakRefresh}
            onFireCue={onFireCue}
        />
    ),
    ripsScene: ({elementKey, element, onPatchElement}) => (
        <RipsSceneSettings elementKey={elementKey} element={element} onPatchElement={onPatchElement}/>
    ),
    // Full props set (obs-ticker-plan.md §6): it needs both the layout-config path
    // (`onPatchElement`, for its own line/slot fields) and the backend path (`channelId`/
    // `seriesId`/`onFireCue`, forwarded into the six mounted widget settings panels).
    ticker: ({channelId, activeBreak, elementKey, element, onPatchElement, onFireCue}) => (
        <TickerSettings
            channelId={channelId}
            activeBreak={activeBreak}
            elementKey={elementKey}
            element={element}
            onPatchElement={onPatchElement}
            onFireCue={onFireCue}
        />
    ),
    cameraShelf: ({elementKey, element, currentPhase, onPatchElement, obs, isConnected}) => (
        <CameraShelfSettings
            elementKey={elementKey}
            element={element}
            currentPhase={currentPhase}
            onPatchElement={onPatchElement}
            obs={obs}
            isConnected={isConnected}
        />
    ),
    poolShowHits: ({channelId, activeBreak, elementKey, onFireCue, onEmitCue}) => (
        <PoolShowHitsSettings channelId={channelId} activeBreak={activeBreak} elementKey={elementKey} onFireCue={onFireCue} onEmitCue={onEmitCue}/>
    ),
    obsToggle: ({elementKey, element, onPatchElement, obs, isConnected}) => (
        <ObsToggleSettings elementKey={elementKey} element={element} onPatchElement={onPatchElement} obs={obs} isConnected={isConnected}/>
    ),
    faceCam: ({channelId, elementKey, element, config, onPatchElement, onFireCue, obs, isConnected}) => (
        <FaceCamSettings channelId={channelId} elementKey={elementKey} element={element} config={config} onPatchElement={onPatchElement} onFireCue={onFireCue} obs={obs} isConnected={isConnected}/>
    ),
    hitSequence: ({channelId, elementKey, element, config, onPatchElement, onEmitCue, obs, isConnected}) => (
        <HitSequenceSettings channelId={channelId} elementKey={elementKey} element={element} config={config} onPatchElement={onPatchElement} onEmitCue={onEmitCue} obs={obs} isConnected={isConnected}/>
    ),
    dimmer: ({elementKey, element, onPatchElement}) => <DimmerSettings elementKey={elementKey} element={element} onPatchElement={onPatchElement}/>,
    teamBreakdown: ({elementKey, element, onPatchElement}) => <TeamBreakdownSettings elementKey={elementKey} element={element} onPatchElement={onPatchElement}/>,
} satisfies Record<RegistryId, SettingsRenderer | null>

export default function ElementSettings(props: Props) {
    const render = SETTINGS_PANELS[props.registryId]
    return render ? render(props) : <div className="text-secondary small">No settings.</div>
}
