'use client'

// Settings for the `cards` element. The orientation/show_horizontal_row/show_only_available_teams
// block was ported verbatim from src/app/channel/[id]/widgets/page.tsx (request/response handling,
// endpoints, and the orientation option value/label mapping unchanged). obs-layout-plan.md §2.8
// extends this panel with the rest of channel/[id]/photos/controls/page.tsx — the card-size slider,
// sort mode (same localStorage keys), and the click-to-mark-sold card grid — rather than adding a
// second panel, since "no per-stage panels — operator actions live in element blocks" (§1.9).
//
// Reuses usePhotoBoard (channel/[id]/photos/usePhotoBoard.ts) as-is for the sold+unsold photo list
// and the optimistic markSold write — the old route's own polling of it is untouched elsewhere;
// importing the hook here doesn't change that file. After every mark-sold, `onFireCue` sends a
// `photos-changed` cue through the same state-update path the Actions strip uses, so the board's
// `photo_board` poll (120s in the data spine, useLayoutData.tsx) doesn't leave the OBS board stale
// for up to two minutes (obs-layout-plan.md §2.8). That cue is kept as its own direct `onFireCue`
// call rather than routed through useSettingWrite.ts below: it fires off usePhotoBoard's own
// optimistic markSold, not a `post()` call made at this call site, and it targets the `photos`
// source under its historical `photos-changed` kind rather than the generic `refetch` kind — going
// through the helper here would just be a wrapper with no write to wrap.
//
// The orientation/show_horizontal_row/show_only_available_teams block below (its own `post()`
// call) does go through useSettingWrite.ts, pushing a `cardsBoardSettings` refetch on save.

import {useEffect, useState} from 'react'
import {getEndpoints, post} from '@/app/lib/backend'
import {WNBreak} from '@/app/entity/entities'
import type {DurableCue, Element, TransientCue} from '@/app/obs/layout/schema'
import {
    DEFAULT_MAIN_AREA_HEIGHT_PCT,
    DEFAULT_MAIN_AREA_MAX_CARDS,
} from '@/app/obs/layout/elements/cards/CardsElement'
import type {PatchElement} from './ElementBlock'
import {useSettingWrite} from './useSettingWrite'
import BuildCardGrid from './BuildCardGrid'
import EditCardsInMorLink from './EditCardsInMorLink'

// Value/label mapping is the old widgets page's, verbatim — note the two are crossed over there
// ('list' is labelled "Gallery"), which is preserved deliberately: the stored values drive the
// board's rendering and renaming them here would change what an existing config means.
const ORIENTATIONS: ReadonlyArray<{ value: string; label: string }> = [
    {value: 'list', label: 'Gallery'},
    {value: 'gallery', label: 'Carousel'},
]

export default function CardsSettings({channelId, activeBreak, elementKey, element, onPatchElement, onFireCue, onEmitCue}: {
    channelId: number
    activeBreak?: WNBreak | null
    elementKey: string
    element: Element
    onPatchElement: PatchElement
    onFireCue?: (cue: DurableCue) => void
    onEmitCue?: (cue: TransientCue) => void
}) {
    // Narrowed into a local rather than an early return, same convention as
    // CameraShelfSettings.tsx/TextSettings.tsx — this panel is only ever mounted for a `cards`
    // element anyway.
    const cards = element.kind === 'cards' ? element : null
    const mainAreaMaxCards = cards?.mainAreaMaxCards ?? DEFAULT_MAIN_AREA_MAX_CARDS

    function commitMainAreaHeightPct(raw: string) {
        if (raw === '') {
            onPatchElement(elementKey, {mainAreaHeightPct: undefined})
            return
        }
        const parsed = parseInt(raw, 10)
        if (!Number.isFinite(parsed)) return
        onPatchElement(elementKey, {mainAreaHeightPct: Math.min(100, Math.max(1, parsed))})
    }

    function commitMainAreaMaxCards(raw: string) {
        if (raw === '') {
            onPatchElement(elementKey, {mainAreaMaxCards: undefined})
            return
        }
        const parsed = parseInt(raw, 10)
        if (!Number.isFinite(parsed)) return
        onPatchElement(elementKey, {mainAreaMaxCards: Math.max(0, parsed)})
    }

    const [orientation, setOrientation] = useState<string | null>(null)
    const [showHorizontalRow, setShowHorizontalRow] = useState(false)
    const [showOnlyAvailableTeams, setShowOnlyAvailableTeams] = useState(false)
    const {save: writeSetting, saving, status} = useSettingWrite(onFireCue)

    useEffect(() => {
        post(getEndpoints().widget_cards_board_get, {channel_id: channelId})
            .then((d: { orientation: string, show_horizontal_row: boolean, show_only_available_teams: boolean }) => {
                setOrientation(d?.orientation ?? 'list')
                setShowHorizontalRow(d?.show_horizontal_row ?? false)
                setShowOnlyAvailableTeams(d?.show_only_available_teams ?? false)
            })
    }, [channelId])

    /**
     * Saves on every change rather than behind a Save button. The endpoint replaces all three
     * fields at once, so the changed one is passed in explicitly: React state updates are async,
     * and reading it back off state here would post the value from before the click.
     */
    async function save(next: {
        orientation?: string
        showHorizontalRow?: boolean
        showOnlyAvailableTeams?: boolean
    }) {
        // `??` (not `||`) so an unchanged `false` checkbox is preserved rather than falling back.
        const nextOrientation = next.orientation ?? orientation
        if (nextOrientation === null) return
        await writeSetting('cardsBoardSettings', () => post(getEndpoints().widget_cards_board_update, {
            channel_id: channelId,
            orientation: nextOrientation,
            show_horizontal_row: next.showHorizontalRow ?? showHorizontalRow,
            show_only_available_teams: next.showOnlyAvailableTeams ?? showOnlyAvailableTeams,
        }))
    }

    const [unsoldCount, setUnsoldCount] = useState(0)


    const horizontalId = `ctl-showHorizontalRowCheck-${elementKey}`
    const onlyAvailableId = `ctl-showOnlyAvailableTeamsCheck-${elementKey}`
    const showFramesId = `ctl-showFramesCheck-${elementKey}`
    const autoShowPendingId = `ctl-autoShowPendingCheck-${elementKey}`
    const mainAreaPctId = `ctl-mainAreaHeightPct-${elementKey}`
    const mainAreaMaxId = `ctl-mainAreaMaxCards-${elementKey}`

    return (
        <div>
            <div className="d-flex align-items-center gap-2">
                <label className="form-label mb-0 text-nowrap">Orientation</label>
                <div className="btn-group btn-group-sm" role="group" aria-label="Orientation">
                    {ORIENTATIONS.map((option) => {
                        const active = (orientation ?? 'list') === option.value
                        return (
                            <button
                                key={option.value}
                                type="button"
                                className={`btn ${active ? 'btn-primary' : 'btn-outline-secondary'}`}
                                aria-pressed={active}
                                disabled={orientation === null}
                                onClick={() => { setOrientation(option.value); save({orientation: option.value}) }}
                            >
                                {option.label}
                            </button>
                        )
                    })}
                </div>
                {saving && <span className="text-secondary small">Saving…</span>}
                {status === 'ok' && <span className="text-success small">Saved</span>}
                {status === 'error' && <span className="text-danger small">Error</span>}
            </div>
            <div className="form-check mt-2">
                <input
                    type="checkbox"
                    className="form-check-input"
                    id={horizontalId}
                    checked={showHorizontalRow}
                    disabled={orientation === null}
                    onChange={(e) => { setShowHorizontalRow(e.target.checked); save({showHorizontalRow: e.target.checked}) }}
                />
                <label className="form-check-label" htmlFor={horizontalId}>Show horizontal row</label>
            </div>
            <div className="form-check">
                <input
                    type="checkbox"
                    className="form-check-input"
                    id={onlyAvailableId}
                    checked={showOnlyAvailableTeams}
                    disabled={orientation === null}
                    onChange={(e) => { setShowOnlyAvailableTeams(e.target.checked); save({showOnlyAvailableTeams: e.target.checked}) }}
                />
                <label className="form-check-label" htmlFor={onlyAvailableId}>Show only available teams</label>
            </div>
            {/* cards-auto-show-pending-plan.md §1: an element-config field (onPatchElement), not a
                cardsBoardSettings write like the two checkboxes above — pending detection only
                runs when "Show only available teams" is also on (usePendingSoldCards' `enabled`,
                CardsElement.tsx), hence the muted note while that's off. */}
            <div className="form-check">
                <input
                    type="checkbox"
                    className="form-check-input"
                    id={autoShowPendingId}
                    checked={cards?.autoShowPending ?? false}
                    onChange={(e) => onPatchElement(elementKey, {autoShowPending: e.target.checked})}
                />
                <label className="form-check-label" htmlFor={autoShowPendingId}>Automatically show pending card</label>
                {!showOnlyAvailableTeams && (
                    <span className="text-secondary small ms-2">(needs Show only available teams)</span>
                )}
            </div>

            <div className="form-check">
                <input
                    type="checkbox"
                    className="form-check-input"
                    id={showFramesId}
                    checked={cards?.showFrames ?? true}
                    onChange={(e) => onPatchElement(elementKey, {showFrames: e.target.checked})}
                />
                <label className="form-check-label" htmlFor={showFramesId}>Show frames</label>
            </div>

            {/* Main area / card-count threshold (cards-main-area-plan.md §1): lets the board pack
                into the top share of the box that nothing covers, while a crowded board still uses
                the full box as today. `?dev=1` on the layout page shows the exact boundary/decision;
                the hint below is only an estimate off this panel's own unsold count. */}
            <div className="d-flex align-items-center gap-3 mt-2 flex-wrap">
                <div className="d-flex align-items-center gap-1">
                    <label className="form-label mb-0 small text-nowrap" htmlFor={mainAreaPctId}>Main area height %</label>
                    <input
                        type="number"
                        id={mainAreaPctId}
                        className="form-control form-control-sm"
                        style={{width: '70px'}}
                        min={1}
                        max={100}
                        step={1}
                        // Unset shows empty with the default as placeholder (same as CameraShelfSettings'
                        // cameraAspect) — echoing the default back would make the field un-clearable.
                        value={cards?.mainAreaHeightPct ?? ''}
                        placeholder={String(DEFAULT_MAIN_AREA_HEIGHT_PCT)}
                        onChange={(e) => commitMainAreaHeightPct(e.target.value)}
                    />
                </div>
                <div className="d-flex align-items-center gap-1">
                    <label className="form-label mb-0 small text-nowrap" htmlFor={mainAreaMaxId}>Use up to</label>
                    <input
                        type="number"
                        id={mainAreaMaxId}
                        className="form-control form-control-sm"
                        style={{width: '70px'}}
                        min={0}
                        step={1}
                        value={cards?.mainAreaMaxCards ?? ''}
                        placeholder={String(DEFAULT_MAIN_AREA_MAX_CARDS)}
                        onChange={(e) => commitMainAreaMaxCards(e.target.value)}
                    />
                    <span className="text-nowrap small">cards (0 = off)</span>
                </div>
                <span className="text-secondary small">
                    Unsold now: {unsoldCount}{showOnlyAvailableTeams ? ' (approx.)' : ''} →{' '}
                    {mainAreaMaxCards > 0 && unsoldCount <= mainAreaMaxCards ? 'main area' : 'full box'}
                </span>
            </div>

            <hr/>

            {activeBreak && <div className="mb-2"><EditCardsInMorLink breakId={activeBreak.id}/></div>}
            <BuildCardGrid
                channelId={channelId}
                activeBreak={activeBreak}
                elementKey={elementKey}
                onFireCue={onFireCue}
                onEmitCue={onEmitCue}
                showHitsPanel
                onUnsoldCount={setUnsoldCount}
            />
        </div>
    )
}
