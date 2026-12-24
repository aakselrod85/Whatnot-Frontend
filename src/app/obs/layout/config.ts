// Validation and derivation helpers for LayoutConfig / OverlayState.
// Backend does not validate JSON shape (obs-layout-plan.md §1.1) — the frontend owns the schema,
// so everything that touches a config/state coming off the network must go through `migrateConfig`
// / `migrateState` and then `validateConfig` / `validateState` before it is trusted.

import type { Box, Cue, DurableCue, Element, ElementKind, LayoutConfig, OverlayState, Phase, PlacementKey, Sides, Stage, TransientCue } from './schema'
import {
    ANIMATION_IDS,
    BOARD_VARIANTS,
    BUILT_IN_STAGES,
    CANVAS,
    DIMMER_COLOR_RE,
    DEFAULT_FRAME_BORDERS,
    DEFAULT_FRAME_WIDTH,
    DEFAULT_STAGES,
    FRAME_STYLES,
    FRAME_VARIANTS,
    IMAGE_FITS,
    MAX_TEXT_LENGTH,
    RESULTS_SORTS,
    RESULTS_STYLES,
    RESULTS_THIN_STYLES,
    TICKER_BANDS,
    TICKER_DIRECTIONS,
    TICKER_FONTS,
    WIDGET_IDS, MIRRORABLE_KINDS} from './schema'
import type { RegistryId } from './registry'
import { REGISTRY, registryIdOf } from './registry'
import type { SceneEventName } from './sceneEvents'
import { isSceneEventName } from './sceneEvents'
import { isBackendFailure } from '@/app/lib/backend'

export function defaultConfig(): LayoutConfig {
    return {
        version: 1,
        canvas: { ...CANVAS },
        stages: DEFAULT_STAGES.map((s) => ({ ...s })),
        elements: {},
        obsBindings: { useTransition: false },
    }
}

export function defaultState(): OverlayState {
    return { phase: 'selling' }
}

// What the obs/layout page's 60s reconcile poll (and anything else polling layout_config_get)
// should DO with one response, decided as a pure function so it can be exercised without a
// browser (obs-layout-disappearing-elements-findings.md fix #1). The bug this replaces: every
// FAILURE of the request (a backend 500, a network drop, a non-JSON body — see `isBackendFailure`
// in lib/backend.ts) resolves to the same "no `.config`" shape as a genuine "no row for this
// channel yet" response, and both used to fall back to `defaultConfig()` — wiping a live config
// to zero elements on a mere backend hiccup. The four outcomes:
//   'failed'  — the request itself failed (isBackendFailure). Keep `current` — a failed poll must
//               be a no-op, never a reset.
//   'no-row'  — the request succeeded and genuinely returned `{config: null}`: this channel has
//               no config row yet, which IS real information. `defaultConfig()`.
//   'invalid' — the request succeeded but the payload doesn't pass validateConfig (corrupt row /
//               schema drift). Keep `current` rather than blanking a working layout over a bad
//               write — same reasoning as 'failed'.
//   'ok'      — a genuine, valid config. Use it.
export function reconcileConfigResponse(
    resp: unknown,
    current: LayoutConfig
): { config: LayoutConfig; reason: 'failed' | 'no-row' | 'invalid' | 'ok' } {
    if (isBackendFailure(resp)) {
        return { config: current, reason: 'failed' }
    }
    const rawConfig = (resp as { config?: unknown } | null | undefined)?.config ?? null
    if (rawConfig === null) {
        return { config: defaultConfig(), reason: 'no-row' }
    }
    const result = validateConfig(migrateConfig(rawConfig))
    if (!result.ok) {
        console.error('[obs/layout] invalid config from backend, keeping current config', result.errors)
        return { config: current, reason: 'invalid' }
    }
    return { config: result.config, reason: 'ok' }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isFiniteNumber(v: unknown): v is number {
    return typeof v === 'number' && Number.isFinite(v)
}

// Validated against ONE config's `stages` (there is no global stage list any more) — every caller
// below has that config's stages in scope already, since stages are validated before anything that
// needs to check a phase against them (see `validateConfig`'s ordering).
function isPhase(v: unknown, stages: Stage[]): v is Phase {
    return typeof v === 'string' && stages.some((s) => s.id === v)
}

function isPlacementKey(v: unknown, stages: Stage[]): v is PlacementKey {
    return v === 'all' || isPhase(v, stages)
}

function isBox(v: unknown): v is Box {
    if (!isPlainObject(v)) return false
    return (
        isFiniteNumber(v.x) &&
        isFiniteNumber(v.y) &&
        isFiniteNumber(v.w) &&
        isFiniteNumber(v.h) &&
        v.w > 0 &&
        v.h > 0
    )
}

// `frame.borders` values (obs-layout-plan.md §2.5): four independent px widths, all >= 0 (a side
// may be 0 — "draws nothing" is a valid, common setting, unlike a Box's w/h which must be > 0).
// They are how far the frame's plain black fill reaches in from each screen edge.
function isSides(v: unknown): v is Sides {
    if (!isPlainObject(v)) return false
    return (
        isFiniteNumber(v.top) &&
        v.top >= 0 &&
        isFiniteNumber(v.right) &&
        v.right >= 0 &&
        isFiniteNumber(v.bottom) &&
        v.bottom >= 0 &&
        isFiniteNumber(v.left) &&
        v.left >= 0
    )
}

// ---- migrations -------------------------------------------------------------------------------
// `transition` was removed as a Phase in v2 (obs-layout-plan.md §1.7) — it is now purely a
// controls-side action, never something the layout is told about. The standalone `effect`
// element kind was removed in v3 (§1.9), superseded by scene events + boxless elements — any
// stored `effect` element is simply dropped. The same goes for the `scene` kind, removed
// 2026-10-07 (rips-scene-birds-plan.md §2.1) — its birds live on in `ripsScene`; a text element
// that mirrored a dropped one is dropped with it (see the end of `migrateConfig`). The `frame` element's old `image` field was dropped
// in favour of `borders` (§2.5) — an existing `frame:static` element just keeps its `placements`
// and `z` and starts rendering the generated frame (registry default borders) from then on. All of
// this is pure, tolerant of already-migrated (or malformed) input, and idempotent — safe to call
// unconditionally before validation, every time a config/state is read from the backend or the bus.

export function migrateConfig(raw: unknown): unknown {
    if (!isPlainObject(raw)) return raw

    let out: Record<string, unknown> = raw
    let changed = false

    // `stages` is new — any config stored before it existed gets the three built-ins, so it keeps
    // validating and working exactly as it did (every existing element's placements were already
    // keyed by one of these three).
    if (out.stages === undefined) {
        out = { ...out, stages: BUILT_IN_STAGES.map((s) => ({ ...s })) }
        changed = true
    }

    const elementsRaw = out.elements
    if (!isPlainObject(elementsRaw)) return changed ? out : raw

    const migratedElements: Record<string, unknown> = {}
    for (const [key, elRaw] of Object.entries(elementsRaw)) {
        if (!isPlainObject(elRaw)) {
            migratedElements[key] = elRaw
            continue
        }
        if (elRaw.kind === 'effect' || elRaw.kind === 'scene') {
            changed = true
            continue
        }

        let el: Record<string, unknown> = elRaw
        if (el.kind === 'frame' && 'image' in el) {
            const rest = { ...el }
            delete rest.image
            el = rest
            changed = true
        }

        // The old single `widget:count` id was split into `boxesLeft`/`chasersLeft`
        // (obs-layout-plan.md §2.7) — a stored `count` becomes `chasersLeft` so existing configs
        // keep validating; the operator adds the boxes cell alongside it if they want both (the
        // old page rendered both in one element, which the layout cannot express as one box).
        if (el.kind === 'widget' && el.widget === 'count') {
            el = { ...el, widget: 'chasersLeft' }
            changed = true
        }

        // Scene events can be retired from the vocabulary (`sold` and `pick2` were), and the
        // validator rejects a `reactions` key naming one that no longer exists — which would fail
        // the WHOLE config and drop the operator back to an empty default layout. Strip them.
        const reactionsRaw = el.reactions
        if (isPlainObject(reactionsRaw)) {
            const kept = Object.fromEntries(
                Object.entries(reactionsRaw).filter(([name]) => isSceneEventName(name))
            )
            if (Object.keys(kept).length !== Object.keys(reactionsRaw).length) {
                el = { ...el, reactions: kept }
                changed = true
            }
        }

        const placementsRaw = el.placements
        if (isPlainObject(placementsRaw) && 'transition' in placementsRaw) {
            const rest = { ...placementsRaw }
            delete rest.transition
            migratedElements[key] = { ...el, placements: rest }
            changed = true
        } else {
            migratedElements[key] = el
        }
    }

    // A mirror whose source no longer exists (e.g. a `text` mirror of a dropped `scene`) would fail
    // validateMirror's "not an existing element" check and reset the WHOLE config to the empty
    // default, so drop it too (rips-scene-birds-plan.md §2.1). Deliberately generic, not scene-specific.
    for (const [key, el] of Object.entries(migratedElements)) {
        if (isPlainObject(el) && typeof el.mirrorOf === 'string' && !(el.mirrorOf in migratedElements)) {
            delete migratedElements[key]
            changed = true
        }
    }

    if (!changed) return raw
    return { ...out, elements: migratedElements }
}

export function migrateState(raw: unknown): unknown {
    if (!isPlainObject(raw)) return raw

    let out: Record<string, unknown> = raw
    let changed = false

    if (out.phase === 'transition') {
        out = { ...out, phase: 'selling' }
        changed = true
    }

    // Same reasoning as the `reactions` strip in migrateConfig: a latched event that has since been
    // removed from the vocabulary would fail validateState and reset the live state.
    const activeRaw = out.active
    if (isPlainObject(activeRaw)) {
        const kept = Object.fromEntries(
            Object.entries(activeRaw).filter(([name]) => isSceneEventName(name))
        )
        if (Object.keys(kept).length !== Object.keys(activeRaw).length) {
            out = { ...out, active: kept }
            changed = true
        }
    }

    return changed ? out : raw
}

// Aliased straight from schema.ts rather than re-listed here. These used to be a second,
// hand-maintained copy of the same literals, and the two drifted: `stashOrPassWrapTl` was added to
// the AnimationId union and the registry but not to this array, so adding that element produced
// `invalid animation id "stashOrPassWrapTl"` — the type said yes and the validator said no. The
// union is now derived FROM the array, so a new id can only be added in one place.
const VALID_BOARD_VARIANTS = BOARD_VARIANTS
const VALID_WIDGET_IDS = WIDGET_IDS
const VALID_FRAME_VARIANTS = FRAME_VARIANTS
const VALID_ANIMATION_IDS = ANIMATION_IDS
const VALID_RESULTS_SORTS = RESULTS_SORTS
const VALID_RESULTS_STYLES = RESULTS_STYLES
const VALID_RESULTS_THIN_STYLES = RESULTS_THIN_STYLES
const VALID_FRAME_STYLES = FRAME_STYLES

function validatePlacements(key: string, placementsRaw: unknown, regId: RegistryId, stages: Stage[]): string[] {
    const errors: string[] = []
    if (placementsRaw === undefined) return errors
    if (!isPlainObject(placementsRaw)) {
        return [`element "${key}": placements must be an object`]
    }
    const entry = REGISTRY[regId]
    if (!entry) {
        errors.push(`element "${key}": unknown registry ID "${regId}"`)
        return errors
    }
    // Every registry entry allows every stage (there is no more per-type `allowedPhases` — see
    // registry.ts) — a placement is invalid only if its key isn't 'all' or one of THIS config's
    // stages.
    for (const [phase, box] of Object.entries(placementsRaw)) {
        if (!isPlacementKey(phase, stages)) {
            errors.push(`element "${key}": invalid phase "${phase}" in placements`)
            continue
        }
        if (!isBox(box)) {
            errors.push(`element "${key}": placement for phase "${phase}" is not a valid box`)
        }
    }
    return errors
}

function validateZ(key: string, rawEl: Record<string, unknown>): string[] {
    if (rawEl.z === undefined) return []
    if (!isFiniteNumber(rawEl.z)) {
        return [`element "${key}": z must be a finite number`]
    }
    return []
}

// `reactions` (obs-layout-plan.md §1.9): a per-element opt-out map, keyed by scene event name,
// values must be boolean. Unknown event names are rejected rather than silently ignored.
function validateReactions(key: string, rawEl: Record<string, unknown>): string[] {
    if (rawEl.reactions === undefined) return []
    if (!isPlainObject(rawEl.reactions)) {
        return [`element "${key}": reactions must be an object`]
    }
    const errors: string[] = []
    for (const [name, value] of Object.entries(rawEl.reactions)) {
        if (!isSceneEventName(name)) {
            errors.push(`element "${key}": unknown scene event "${name}" in reactions`)
            continue
        }
        if (typeof value !== 'boolean') {
            errors.push(`element "${key}": reactions["${name}"] must be a boolean`)
        }
    }
    return errors
}

// `frame.frameWidth` validation: a single px thickness for the gradient frame, >= 0 (0 = no frame,
// just the black fill), and not per-stage — unlike `borders` above.
function validateFrameWidth(key: string, raw: unknown): string[] {
    if (raw === undefined) return []
    if (!isFiniteNumber(raw) || raw < 0) {
        return [`element "${key}": frameWidth must be a number >= 0`]
    }
    return []
}

// `frame.borders` validation (obs-layout-plan.md §2.5): keyed by the same `PlacementKey` vocabulary
// as `placements` (a real phase, or `all`), each value a `Sides` of four finite numbers >= 0.
// Mirrors `validatePlacements` in shape but there is no `allowedPhases` gate here — a border isn't
// what puts an element in a stage, `placements` already does that, so any `PlacementKey` is valid.
function validateBorders(key: string, bordersRaw: unknown, stages: Stage[]): string[] {
    const errors: string[] = []
    if (bordersRaw === undefined) return errors
    if (!isPlainObject(bordersRaw)) {
        return [`element "${key}": borders must be an object`]
    }
    for (const [phase, sides] of Object.entries(bordersRaw)) {
        if (!isPlacementKey(phase, stages)) {
            errors.push(`element "${key}": invalid phase "${phase}" in borders`)
            continue
        }
        if (!isSides(sides)) {
            errors.push(`element "${key}": borders["${phase}"] must be {top,right,bottom,left} numbers >= 0`)
        }
    }
    return errors
}

// `resultsThin` field validation (obs-layout-plan.md §2.4): `columns` is a positive integer,
// `sort` is one of the two literals, `style` one of RESULTS_THIN_STYLES — the same checks as
// `results`. The element's former `textSize`/`iconSize` px settings were removed (sizes now
// derive from the box, see ThinResults.tsx) and are deliberately NOT rejected here if a stored
// element still carries them: unknown keys are ignored for every kind (see the note on
// validateCameraShelfFields), so such a config keeps loading unchanged.
function validateResultsThinFields(key: string, rawEl: Record<string, unknown>): string[] {
    const errors: string[] = []
    if (rawEl.columns !== undefined) {
        if (!isFiniteNumber(rawEl.columns) || !Number.isInteger(rawEl.columns) || rawEl.columns < 1) {
            errors.push(`element "${key}": columns must be an integer >= 1`)
        }
    }
    if (rawEl.sort !== undefined) {
        if (typeof rawEl.sort !== 'string' || !(VALID_RESULTS_SORTS as readonly string[]).includes(rawEl.sort)) {
            errors.push(`element "${key}": sort must be one of ${VALID_RESULTS_SORTS.join(', ')}`)
        }
    }
    // `style` (schema.ts `RESULTS_THIN_STYLES`): absent = 'default'; same shape as the `results` check.
    if (
        rawEl.style !== undefined &&
        (typeof rawEl.style !== 'string' || !(VALID_RESULTS_THIN_STYLES as readonly string[]).includes(rawEl.style))
    ) {
        errors.push(`element "${key}": style must be one of ${VALID_RESULTS_THIN_STYLES.join(', ')}`)
    }
    if (rawEl.highlightBigBuyers !== undefined && typeof rawEl.highlightBigBuyers !== 'boolean') {
        errors.push(`element "${key}": highlightBigBuyers must be a boolean`)
    }
    return errors
}

// `text` field validation (obs-layout-plan.md §2.12): `text` is a string capped at
// MAX_TEXT_LENGTH (schema.ts), `fontSize` a finite number > 0 (absolute canvas px — see
// TextElement.tsx for why it is not derived from `box`).
function validateTextFields(key: string, rawEl: Record<string, unknown>): string[] {
    const errors: string[] = []
    if (rawEl.text !== undefined) {
        if (typeof rawEl.text !== 'string') {
            errors.push(`element "${key}": text must be a string`)
        } else if (rawEl.text.length > MAX_TEXT_LENGTH) {
            errors.push(`element "${key}": text must be at most ${MAX_TEXT_LENGTH} characters`)
        }
    }
    if (rawEl.fontSize !== undefined && (!isFiniteNumber(rawEl.fontSize) || rawEl.fontSize <= 0)) {
        errors.push(`element "${key}": fontSize must be a finite number > 0`)
    }
    return errors
}

// `mirrorOf` validation (obs-layout-text-mirror-plan.md M.1). A mirror is a real element that
// borrows another element's properties/size/layer/reactions — these checks exist so
// the panel's cascades (ElementsPanel.tsx: `removeElement`, `setPlacement`'s stage-removal
// cascade, `setPersistent`'s refusal) are never actually exercised by a config that skips them —
// if one of these fires on a config the panel produced, the cascade that should have prevented it
// has a bug (see the plan's note on why the messages name both keys).
function validateMirror(
    key: string,
    rawEl: Record<string, unknown>,
    elementsRaw: Record<string, unknown>,
    stages: Stage[]
): string[] {
    if (rawEl.mirrorOf === undefined) return []
    const mirrorOf = rawEl.mirrorOf
    if (typeof mirrorOf !== 'string') {
        return [`element "${key}": mirrorOf must be a string`]
    }
    // Rule 1a: no self-reference.
    if (mirrorOf === key) {
        return [`element "${key}": mirrorOf cannot reference itself`]
    }
    // Rule 1b: must name an existing element whose kind is mirrorable (MIRRORABLE_KINDS) and the
    // SAME kind/variant as the mirror itself — the mirror's own discriminant is what the registry
    // and the per-kind validation below key off, so it must agree with what it will render as.
    const sourceRaw = elementsRaw[mirrorOf]
    if (!isPlainObject(sourceRaw)) {
        return [`element "${key}": mirrorOf "${mirrorOf}" is not an existing element`]
    }
    if (!(MIRRORABLE_KINDS as readonly string[]).includes(String(sourceRaw.kind))) {
        return [`element "${key}": mirrorOf "${mirrorOf}" is a "${String(sourceRaw.kind)}" element, which cannot be mirrored`]
    }
    for (const field of ['kind', 'variant', 'widget', 'animation'] as const) {
        if (sourceRaw[field] !== rawEl[field]) {
            return [`element "${key}": mirrorOf "${mirrorOf}" is a different element type (${field}: ${JSON.stringify(sourceRaw[field])} vs ${JSON.stringify(rawEl[field])})`]
        }
    }

    const errors: string[] = []

    // Rule 2: one level only — the source cannot itself be a mirror.
    if (sourceRaw.mirrorOf !== undefined) {
        errors.push(
            `element "${key}": mirrors "${mirrorOf}", which is itself a mirror (mirrors can only be one level deep)`
        )
    }

    // Rule 3: neither side may be persistent (`placements.all`) — a persistent mirror or source
    // could put a mirror on a stage its source is not (also) placed on.
    const mirrorPlacements = rawEl.placements
    if (isPlainObject(mirrorPlacements) && mirrorPlacements.all !== undefined) {
        errors.push(`element "${key}": a mirror cannot be persistent (placements.all)`)
    }
    const sourcePlacements = sourceRaw.placements
    if (isPlainObject(sourcePlacements) && sourcePlacements.all !== undefined) {
        errors.push(
            `element "${key}": mirrors "${mirrorOf}", which is persistent (placements.all) — a mirror's source cannot be persistent`
        )
    }

    // Rule 4: every stage the mirror is placed in must be one the source is placed in too — this
    // is what makes the inherited size (`resolveEffective`) always resolvable, no fallback.
    // Placement keys that aren't real stages are reported separately by `validatePlacements`.
    if (isPlainObject(mirrorPlacements) && isPlainObject(sourcePlacements)) {
        for (const phase of Object.keys(mirrorPlacements)) {
            if (phase === 'all' || !isPlacementKey(phase, stages)) continue
            if (!(phase in sourcePlacements)) {
                errors.push(`element "${key}": mirrors "${mirrorOf}", which is not placed in stage "${phase}"`)
            }
        }
    }

    return errors
}

// `priceRanges` field validation: both settings are optional (absent = component default applies,
// registry.ts `makeElement` leaves them unset), and when present must be a finite number > 0 —
// same rule as `text.fontSize` above.
function validatePriceRangesFields(key: string, rawEl: Record<string, unknown>): string[] {
    const errors: string[] = []
    if (rawEl.labelFontSize !== undefined && (!isFiniteNumber(rawEl.labelFontSize) || rawEl.labelFontSize <= 0)) {
        errors.push(`element "${key}": labelFontSize must be a finite number > 0`)
    }
    if (rawEl.badgeFontSize !== undefined && (!isFiniteNumber(rawEl.badgeFontSize) || rawEl.badgeFontSize <= 0)) {
        errors.push(`element "${key}": badgeFontSize must be a finite number > 0`)
    }
    return errors
}

// `imageBox` field validation: `url` is the public image URL returned by
// `/api/layout/image/upload` (a plain string, capped well above any realistic Spaces URL length),
// `name` a display label (obs-image-box-plan.md §6, capped at the same length as the upload
// endpoint's `name` field), `fit` one of IMAGE_FITS (schema.ts).
const MAX_IMAGE_URL_LENGTH = 2048
const MAX_IMAGE_NAME_LENGTH = 200

function validateImageBoxFields(key: string, rawEl: Record<string, unknown>): string[] {
    const errors: string[] = []
    if (rawEl.url !== undefined) {
        if (typeof rawEl.url !== 'string') {
            errors.push(`element "${key}": url must be a string`)
        } else if (rawEl.url.length > MAX_IMAGE_URL_LENGTH) {
            errors.push(`element "${key}": url must be at most ${MAX_IMAGE_URL_LENGTH} characters`)
        }
    }
    if (rawEl.name !== undefined) {
        if (typeof rawEl.name !== 'string') {
            errors.push(`element "${key}": name must be a string`)
        } else if (rawEl.name.length > MAX_IMAGE_NAME_LENGTH) {
            errors.push(`element "${key}": name must be at most ${MAX_IMAGE_NAME_LENGTH} characters`)
        }
    }
    if (rawEl.fit !== undefined && (typeof rawEl.fit !== 'string' || !(IMAGE_FITS as readonly string[]).includes(rawEl.fit))) {
        errors.push(`element "${key}": fit must be one of ${IMAGE_FITS.join(', ')}`)
    }
    if (rawEl.position !== undefined) {
        const pos = rawEl.position
        if (
            !isPlainObject(pos) ||
            !isFiniteNumber(pos.x) ||
            pos.x < 0 ||
            pos.x > 100 ||
            !isFiniteNumber(pos.y) ||
            pos.y < 0 ||
            pos.y > 100
        ) {
            errors.push(`element "${key}": position must be {x, y} with each in [0, 100]`)
        }
    }
    return errors
}

// ---- per-kind validators -----------------------------------------------------------------------
// One function per ElementKind, dispatched from a lookup table (see KIND_VALIDATORS below) rather
// than the `if (kind === 'board') … else if (kind === 'widget') …` chain this replaced. The
// `satisfies Record<ElementKind, KindValidator>` on that table is what makes adding a kind to
// ElementKind (schema.ts) without adding an entry here a COMPILE error — an object type can't be
// exhaustively `switch`ed the way a discriminated union can, so `satisfies` is this shape's
// equivalent of the `const _exhaustive: never` idiom registryIdOf/makeElement (registry.ts) use.

type KindValidatorCtx = {
    key: string
    rawEl: Record<string, unknown>
    elementsRaw: Record<string, unknown> // for cross-element checks (animation `target`)
    stages: Stage[]
}

/** Kind-specific checks only — `z`/`reactions`/`mirrorOf` are shared across every kind and are
 *  validated by the caller (validateConfig) before a KindValidator ever runs. Returns the registry
 *  id the element resolves to, or undefined when its own discriminant (variant/widget/animation) is
 *  invalid — the caller then skips `validatePlacements` and the singleton-group bookkeeping for
 *  this element, exactly as the old chain did by leaving `regId` unset. */
type KindValidator = (ctx: KindValidatorCtx) => { errors: string[]; regId?: RegistryId }

function validateBoardKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const variant = rawEl.variant
    if (typeof variant !== 'string' || !(VALID_BOARD_VARIANTS as readonly string[]).includes(variant)) {
        return { errors: [`element "${key}": invalid board variant ${JSON.stringify(variant)}`] }
    }
    const regId = `board:${variant}` as RegistryId
    // hit-sequence-plan.md §2.1: board:sport_style's ball slot / sold gate. Checked whenever present
    // (the fields ride the shared board shape), only READ by sport_style.
    const errors = validatePlacements(key, rawEl.placements, regId, stages)
    if (rawEl.hole !== undefined) {
        const h = rawEl.hole
        if (!isPlainObject(h) || !Number.isInteger(h.cols) || (h.cols as number) < 1 || !Number.isInteger(h.rows) || (h.rows as number) < 1) {
            errors.push(`element "${key}": hole must be {cols, rows} with integers >= 1`)
        }
    }
    if (rawEl.ballScale !== undefined && (!isFiniteNumber(rawEl.ballScale) || rawEl.ballScale <= 0 || rawEl.ballScale > 2)) {
        errors.push(`element "${key}": ballScale must be a number in (0, 2]`)
    }
    if (rawEl.soldReveal !== undefined && rawEl.soldReveal !== 'immediate' && rawEl.soldReveal !== 'gated') {
        errors.push(`element "${key}": soldReveal must be "immediate" or "gated"`)
    }
    // board:sport_priced's tile shape (read only by that variant). The old `ballCols` key is
    // ignored, like any unknown key.
    if (rawEl.cellAspect !== undefined && (!isFiniteNumber(rawEl.cellAspect) || rawEl.cellAspect < 1 || rawEl.cellAspect > 4)) {
        errors.push(`element "${key}": cellAspect must be a number in [1, 4]`)
    }
    if (rawEl.tierSizing !== undefined && typeof rawEl.tierSizing !== 'boolean') {
        errors.push(`element "${key}": tierSizing must be a boolean`)
    }
    if (rawEl.shine !== undefined && typeof rawEl.shine !== 'boolean') {
        errors.push(`element "${key}": shine must be a boolean`)
    }
    return { errors, regId }
}

function validateWidgetKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const widget = rawEl.widget
    if (typeof widget !== 'string' || !(VALID_WIDGET_IDS as readonly string[]).includes(widget)) {
        return { errors: [`element "${key}": invalid widget id ${JSON.stringify(widget)}`] }
    }
    const regId = `widget:${widget}` as RegistryId
    return { errors: validatePlacements(key, rawEl.placements, regId, stages), regId }
}

function validateResultsKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'results'
    const errors = validatePlacements(key, rawEl.placements, regId, stages)
    if (
        rawEl.columns !== undefined &&
        (!isFiniteNumber(rawEl.columns) || !Number.isInteger(rawEl.columns) || rawEl.columns < 1)
    ) {
        errors.push(`element "${key}": columns must be an integer >= 1`)
    }
    if (
        rawEl.sort !== undefined &&
        (typeof rawEl.sort !== 'string' || !(VALID_RESULTS_SORTS as readonly string[]).includes(rawEl.sort))
    ) {
        errors.push(`element "${key}": sort must be one of ${VALID_RESULTS_SORTS.join(', ')}`)
    }
    if (
        rawEl.style !== undefined &&
        (typeof rawEl.style !== 'string' || !(VALID_RESULTS_STYLES as readonly string[]).includes(rawEl.style))
    ) {
        errors.push(`element "${key}": style must be one of ${VALID_RESULTS_STYLES.join(', ')}`)
    }
    if (rawEl.highlightBigBuyers !== undefined && typeof rawEl.highlightBigBuyers !== 'boolean') {
        errors.push(`element "${key}": highlightBigBuyers must be a boolean`)
    }
    return { errors, regId }
}

// `ripbar`/`reserved` share one branch — a plain, boxed element with no fields of its own beyond
// `placements`. (`cards` used to share this branch too; it now carries its own main-area/threshold
// fields — cards-main-area-plan.md §2 — and gets its own validator below.) A factory keeps the
// remaining sharing without losing the per-kind entry the `satisfies` check needs to see both kinds
// explicitly covered.
function plainKind(regId: RegistryId): KindValidator {
    return ({ key, rawEl, stages }) => ({ errors: validatePlacements(key, rawEl.placements, regId, stages), regId })
}

// `cards` field validation (cards-main-area-plan.md §2): `mainAreaHeightPct` is the top share of
// the box nothing covers, in % of box height — finite number in [1, 100] when present.
// `mainAreaMaxCards` is the on-screen card-count threshold at/under which the board packs into the
// main area instead of the full box — integer >= 0 when present (0 = never). Both optional; unset
// means the component's own DEFAULT_MAIN_AREA_HEIGHT_PCT/DEFAULT_MAIN_AREA_MAX_CARDS
// (CardsElement.tsx) apply, same convention as `validateCameraShelfFields`.
function validateCardsFields(key: string, rawEl: Record<string, unknown>): string[] {
    const errors: string[] = []
    if (
        rawEl.mainAreaHeightPct !== undefined &&
        (!isFiniteNumber(rawEl.mainAreaHeightPct) || rawEl.mainAreaHeightPct < 1 || rawEl.mainAreaHeightPct > 100)
    ) {
        errors.push(`element "${key}": mainAreaHeightPct must be a finite number in [1, 100]`)
    }
    if (
        rawEl.mainAreaMaxCards !== undefined &&
        (!isFiniteNumber(rawEl.mainAreaMaxCards) ||
            !Number.isInteger(rawEl.mainAreaMaxCards) ||
            rawEl.mainAreaMaxCards < 0)
    ) {
        errors.push(`element "${key}": mainAreaMaxCards must be an integer >= 0`)
    }
    // cards-auto-show-pending-plan.md §1: a plain boolean, same convention as every other optional
    // boolean field in this file (e.g. `frame.glare`).
    if (rawEl.autoShowPending !== undefined && typeof rawEl.autoShowPending !== 'boolean') {
        errors.push(`element "${key}": autoShowPending must be a boolean`)
    }
    if (rawEl.showFrames !== undefined && typeof rawEl.showFrames !== 'boolean') {
        errors.push(`element "${key}": showFrames must be a boolean`)
    }
    return errors
}

function validateCardsKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'cards'
    return {
        errors: [...validatePlacements(key, rawEl.placements, regId, stages), ...validateCardsFields(key, rawEl)],
        regId,
    }
}

function validateResultsThinKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'resultsThin'
    return {
        errors: [...validatePlacements(key, rawEl.placements, regId, stages), ...validateResultsThinFields(key, rawEl)],
        regId,
    }
}

function validateFrameKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const errors: string[] = []
    let regId: RegistryId | undefined
    const variant = rawEl.variant
    if (typeof variant !== 'string' || !(VALID_FRAME_VARIANTS as readonly string[]).includes(variant)) {
        errors.push(`element "${key}": invalid frame variant ${JSON.stringify(variant)}`)
    } else {
        regId = `frame:${variant}` as RegistryId
        errors.push(...validatePlacements(key, rawEl.placements, regId, stages))
    }
    errors.push(...validateBorders(key, rawEl.borders, stages))
    errors.push(...validateFrameWidth(key, rawEl.frameWidth))
    // `style` (schema.ts `FRAME_STYLES`): absent = 'default'; same shape as the `results` check.
    if (
        rawEl.style !== undefined &&
        (typeof rawEl.style !== 'string' || !(VALID_FRAME_STYLES as readonly string[]).includes(rawEl.style))
    ) {
        errors.push(`element "${key}": style must be one of ${VALID_FRAME_STYLES.join(', ')}`)
    }
    return { errors, regId }
}

function validateAnimationKind({
    key,
    rawEl,
    elementsRaw,
    stages,
}: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const errors: string[] = []
    let regId: RegistryId | undefined
    const animation = rawEl.animation
    if (typeof animation !== 'string' || !(VALID_ANIMATION_IDS as readonly string[]).includes(animation)) {
        errors.push(`element "${key}": invalid animation id ${JSON.stringify(animation)}`)
    } else {
        regId = `animation:${animation}` as RegistryId
        errors.push(...validatePlacements(key, rawEl.placements, regId, stages))
    }
    // `target`, if set, must name another existing element (obs-layout-plan.md
    // §1.9) — no self-reference, since an element can't glue itself to its own box.
    if (rawEl.target !== undefined) {
        if (typeof rawEl.target !== 'string') {
            errors.push(`element "${key}": target must be a string`)
        } else if (rawEl.target === key) {
            errors.push(`element "${key}": target cannot reference itself`)
        } else if (!(rawEl.target in elementsRaw)) {
            errors.push(`element "${key}": target "${rawEl.target}" is not an existing element`)
        }
    }
    // board-anchors-plan.md §3.4: present means "a non-empty string" only — deliberately NOT
    // checked against the target's registry `anchors` (see schema.ts's comment on this field for
    // why: a board variant swap must not invalidate the whole config).
    if (rawEl.targetAnchor !== undefined && (typeof rawEl.targetAnchor !== 'string' || rawEl.targetAnchor.length === 0)) {
        errors.push(`element "${key}": targetAnchor must be a non-empty string`)
    }
    if (rawEl.pad !== undefined && !isFiniteNumber(rawEl.pad)) {
        errors.push(`element "${key}": pad must be a finite number`)
    }
    if (rawEl.laneFontSize !== undefined && !isFiniteNumber(rawEl.laneFontSize)) {
        errors.push(`element "${key}": laneFontSize must be a finite number`)
    }
    if (rawEl.bandThickness !== undefined && !isFiniteNumber(rawEl.bandThickness)) {
        errors.push(`element "${key}": bandThickness must be a finite number`)
    }
    if (rawEl.speed !== undefined && !isFiniteNumber(rawEl.speed)) {
        errors.push(`element "${key}": speed must be a finite number`)
    }
    if (rawEl.rate !== undefined && (!isFiniteNumber(rawEl.rate) || rawEl.rate <= 0)) {
        errors.push(`element "${key}": rate must be a finite number > 0`)
    }
    if (rawEl.holdMs !== undefined && !isFiniteNumber(rawEl.holdMs)) {
        errors.push(`element "${key}": holdMs must be a finite number`)
    }
    // `animation:stashOrPassSportStyle` only (Revision 2, R1) — see schema.ts's comment on these
    // two fields. Validated for every animation id regardless, same as the other optional fields
    // above: a stray value on the wrong animation id is harmless (the element ignores it) and not
    // worth a kind-specific branch here.
    if (rawEl.cornerWidth !== undefined && (!isFiniteNumber(rawEl.cornerWidth) || rawEl.cornerWidth < 0)) {
        errors.push(`element "${key}": cornerWidth must be a finite number >= 0`)
    }
    if (
        rawEl.cornerRoundness !== undefined &&
        (!isFiniteNumber(rawEl.cornerRoundness) || rawEl.cornerRoundness < 0 || rawEl.cornerRoundness > 1)
    ) {
        errors.push(`element "${key}": cornerRoundness must be a finite number between 0 and 1`)
    }
    if (rawEl.idleThickness !== undefined && (!isFiniteNumber(rawEl.idleThickness) || rawEl.idleThickness < 0)) {
        errors.push(`element "${key}": idleThickness must be a finite number >= 0`)
    }
    return { errors, regId }
}

function validateTextKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'text'
    return {
        errors: [...validatePlacements(key, rawEl.placements, regId, stages), ...validateTextFields(key, rawEl)],
        regId,
    }
}

function validateImageBoxKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'image-box'
    return {
        errors: [...validatePlacements(key, rawEl.placements, regId, stages), ...validateImageBoxFields(key, rawEl)],
        regId,
    }
}

function validatePriceRangesKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'priceRanges'
    return {
        errors: [...validatePlacements(key, rawEl.placements, regId, stages), ...validatePriceRangesFields(key, rawEl)],
        regId,
    }
}

// `priceSign` field validation (obs-price-sign-plan.md §3).
function validatePriceSignFields(key: string, rawEl: Record<string, unknown>): string[] {
    const errors: string[] = []
    if (rawEl.fontScale !== undefined && (!isFiniteNumber(rawEl.fontScale) || rawEl.fontScale <= 0)) {
        errors.push(`element "${key}": fontScale must be a finite number > 0`)
    }
    return errors
}

function validatePriceSignKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'priceSign'
    return {
        errors: [...validatePlacements(key, rawEl.placements, regId, stages), ...validatePriceSignFields(key, rawEl)],
        regId,
    }
}

// `ripsScene` has no field checks (rips-scene-plan.md §5): `recipe` is an opaque blob that
// mergeRecipe() (rips_scene/recipe.ts) repairs at render time, so only placements are validated.
function validateRipsSceneKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'ripsScene'
    return { errors: validatePlacements(key, rawEl.placements, regId, stages), regId }
}

// `ticker.slots[widgetId]` validation (obs-ticker-plan.md §3): `enabled` a boolean, `label` an
// optional string capped at 40 chars (a slot's own override of the default label), `labelColor`/
// `valueColor` optional `#rrggbb` hex colours — the `<input type="color">` in the settings panel
// only ever emits that exact form.
const TICKER_HEX_COLOR_RE = /^#[0-9a-f]{6}$/i
const MAX_TICKER_LABEL_LENGTH = 40

function validateTickerSlot(key: string, widgetId: string, raw: unknown): string[] {
    if (!isPlainObject(raw)) {
        return [`element "${key}": slots["${widgetId}"] must be an object`]
    }
    const errors: string[] = []
    if (typeof raw.enabled !== 'boolean') {
        errors.push(`element "${key}": slots["${widgetId}"].enabled must be a boolean`)
    }
    if (raw.label !== undefined && (typeof raw.label !== 'string' || raw.label.length > MAX_TICKER_LABEL_LENGTH)) {
        errors.push(`element "${key}": slots["${widgetId}"].label must be a string of at most ${MAX_TICKER_LABEL_LENGTH} characters`)
    }
    if (raw.labelColor !== undefined && (typeof raw.labelColor !== 'string' || !TICKER_HEX_COLOR_RE.test(raw.labelColor))) {
        errors.push(`element "${key}": slots["${widgetId}"].labelColor must be a "#rrggbb" hex colour`)
    }
    if (raw.valueColor !== undefined && (typeof raw.valueColor !== 'string' || !TICKER_HEX_COLOR_RE.test(raw.valueColor))) {
        errors.push(`element "${key}": slots["${widgetId}"].valueColor must be a "#rrggbb" hex colour`)
    }
    if (raw.slashColor !== undefined) {
        // Only chasersLeft's value can contain a "/" ("3 / 25%"), so the field means nothing elsewhere.
        if (widgetId !== 'chasersLeft') {
            errors.push(`element "${key}": slots["${widgetId}"].slashColor is only allowed on chasersLeft`)
        } else if (typeof raw.slashColor !== 'string' || !TICKER_HEX_COLOR_RE.test(raw.slashColor)) {
            errors.push(`element "${key}": slots["${widgetId}"].slashColor must be a "#rrggbb" hex colour`)
        }
    }
    if (raw.showPctMin !== undefined) {
        if (widgetId !== 'chasersLeft') {
            errors.push(`element "${key}": slots["${widgetId}"].showPctMin is only allowed on chasersLeft`)
        } else if (!Number.isInteger(raw.showPctMin) || (raw.showPctMin as number) < 0 || (raw.showPctMin as number) > 100) {
            errors.push(`element "${key}": slots["${widgetId}"].showPctMin must be an integer 0..100`)
        }
    }
    return errors
}

// `ticker` field validation (obs-ticker-plan.md §3): `slots` must be a plain object keyed by
// EXACTLY the six `WIDGET_IDS` — a missing key is rejected (an old/hand-edited config never
// half-renders with some widgets silently absent) and an unrecognized key is rejected too, same
// "no stray keys" policy as every other kind's fixed shape. `separator` is capped at
// MAX_TEXT_LENGTH like `text.text`; `fontSize`/`speed`/`direction` each get their own range check.
function validateTickerFields(key: string, rawEl: Record<string, unknown>): string[] {
    const errors: string[] = []

    const slotsRaw = rawEl.slots
    if (!isPlainObject(slotsRaw)) {
        errors.push(`element "${key}": slots must be an object`)
    } else {
        const presentKeys = Object.keys(slotsRaw)
        const missing = VALID_WIDGET_IDS.filter((id) => !(id in slotsRaw))
        const unknown = presentKeys.filter((k) => !(VALID_WIDGET_IDS as readonly string[]).includes(k))
        if (missing.length > 0) {
            errors.push(`element "${key}": slots is missing widget id(s) ${missing.join(', ')}`)
        }
        if (unknown.length > 0) {
            errors.push(`element "${key}": slots has unknown key(s) ${unknown.join(', ')}`)
        }
        for (const id of VALID_WIDGET_IDS) {
            if (id in slotsRaw) {
                errors.push(...validateTickerSlot(key, id, slotsRaw[id]))
            }
        }
    }

    if (rawEl.separator !== undefined && (typeof rawEl.separator !== 'string' || rawEl.separator.length > MAX_TEXT_LENGTH)) {
        errors.push(`element "${key}": separator must be a string of at most ${MAX_TEXT_LENGTH} characters`)
    }
    if (rawEl.fontSize !== undefined && (!isFiniteNumber(rawEl.fontSize) || rawEl.fontSize < 8 || rawEl.fontSize > 300)) {
        errors.push(`element "${key}": fontSize must be a finite number in [8, 300]`)
    }
    if (rawEl.speed !== undefined && (!isFiniteNumber(rawEl.speed) || rawEl.speed < 0 || rawEl.speed > 600)) {
        errors.push(`element "${key}": speed must be a finite number in [0, 600]`)
    }
    if (
        rawEl.direction !== undefined &&
        (typeof rawEl.direction !== 'string' || !(TICKER_DIRECTIONS as readonly string[]).includes(rawEl.direction))
    ) {
        errors.push(`element "${key}": direction must be one of ${TICKER_DIRECTIONS.join(', ')}`)
    }
    if (rawEl.soften !== undefined && (!isFiniteNumber(rawEl.soften) || rawEl.soften < 0 || rawEl.soften > 3)) {
        errors.push(`element "${key}": soften must be a finite number in [0, 3]`)
    }
    if (rawEl.band !== undefined && (typeof rawEl.band !== 'string' || !(TICKER_BANDS as readonly string[]).includes(rawEl.band))) {
        errors.push(`element "${key}": band must be one of ${TICKER_BANDS.join(', ')}`)
    }
    if (rawEl.font !== undefined && (typeof rawEl.font !== 'string' || !(TICKER_FONTS as readonly string[]).includes(rawEl.font))) {
        errors.push(`element "${key}": font must be one of ${TICKER_FONTS.join(', ')}`)
    }

    return errors
}

function validateTickerKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'ticker'
    return {
        errors: [...validatePlacements(key, rawEl.placements, regId, stages), ...validateTickerFields(key, rawEl)],
        regId,
    }
}

// `cameraShelf` field validation (obs-camera-shelf-plan.md §1): `label` reuses `text.text`'s rule
// verbatim (capped at MAX_TEXT_LENGTH), `labelFontSize` reuses `text.fontSize`'s rule (finite
// number > 0), `glare` a plain boolean, `glareOpacity` a finite number in [0, 1], `cameraAspect` a
// finite number > 0. `obsSource`/`obsBackingSource` were removed (obs-visibility-toggle-plan.md
// §11, OBS enable/disable now lives in the `obsToggle` element) — deliberately NOT rejected here if
// still present: an existing stored element may still carry them, and unknown keys are ignored
// (never rejected) for every kind, same as everywhere else in this file (validateConfig assigns
// `rawEl as Element` verbatim; nothing here or in KIND_VALIDATORS enumerates/rejects extra keys).
function validateCameraShelfFields(key: string, rawEl: Record<string, unknown>): string[] {
    const errors: string[] = []
    if (rawEl.label !== undefined) {
        if (typeof rawEl.label !== 'string') {
            errors.push(`element "${key}": label must be a string`)
        } else if (rawEl.label.length > MAX_TEXT_LENGTH) {
            errors.push(`element "${key}": label must be at most ${MAX_TEXT_LENGTH} characters`)
        }
    }
    if (rawEl.labelFontSize !== undefined && (!isFiniteNumber(rawEl.labelFontSize) || rawEl.labelFontSize <= 0)) {
        errors.push(`element "${key}": labelFontSize must be a finite number > 0`)
    }
    if (rawEl.labelOffsetY !== undefined && !isFiniteNumber(rawEl.labelOffsetY)) {
        errors.push(`element "${key}": labelOffsetY must be a finite number`)
    }
    if (rawEl.glare !== undefined && typeof rawEl.glare !== 'boolean') {
        errors.push(`element "${key}": glare must be a boolean`)
    }
    if (
        rawEl.glareOpacity !== undefined &&
        (!isFiniteNumber(rawEl.glareOpacity) || rawEl.glareOpacity < 0 || rawEl.glareOpacity > 1)
    ) {
        errors.push(`element "${key}": glareOpacity must be a finite number in [0, 1]`)
    }
    if (rawEl.cameraAspect !== undefined && (!isFiniteNumber(rawEl.cameraAspect) || rawEl.cameraAspect <= 0)) {
        errors.push(`element "${key}": cameraAspect must be a finite number > 0`)
    }
    if (rawEl.flip !== undefined && typeof rawEl.flip !== 'boolean') {
        errors.push(`element "${key}": flip must be a boolean`)
    }
    if (rawEl.fillBlur !== undefined && (!isFiniteNumber(rawEl.fillBlur) || rawEl.fillBlur < 0 || rawEl.fillBlur > 100)) {
        errors.push(`element "${key}": fillBlur must be a finite number in [0, 100]`)
    }
    if (rawEl.fillColor !== undefined && (typeof rawEl.fillColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(rawEl.fillColor))) {
        errors.push(`element "${key}": fillColor must be a "#rrggbb" string`)
    }
    return errors
}

function validateCameraShelfKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'cameraShelf'
    return {
        errors: [...validatePlacements(key, rawEl.placements, regId, stages), ...validateCameraShelfFields(key, rawEl)],
        regId,
    }
}

// `obsToggle` field validation (obs-visibility-toggle-plan.md §4): `sources`, if present, must be
// an array of strings (each a plain OBS scene item name — no length cap, same rule as the removed
// `cameraShelf.obsSource`/`obsBackingSource` used).
function validateObsToggleFields(key: string, rawEl: Record<string, unknown>): string[] {
    const errors: string[] = []
    if (rawEl.sources !== undefined) {
        if (!Array.isArray(rawEl.sources) || rawEl.sources.some((s) => typeof s !== 'string')) {
            errors.push(`element "${key}": sources must be an array of strings`)
        }
    }
    return errors
}

function validatePoolShowHitsKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'poolShowHits'
    return { errors: validatePlacements(key, rawEl.placements, regId, stages), regId }
}

// `faceCam` fields: types only; numbers finite and >= 0.
function validateFaceCamKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'faceCam'
    const errors = validatePlacements(key, rawEl.placements, regId, stages)
    for (const f of ['source', 'swapWith', 'borderColor', 'bgUrl'] as const) {
        if (rawEl[f] !== undefined && typeof rawEl[f] !== 'string') errors.push(`element "${key}": ${f} must be a string`)
    }
    if (rawEl.startWith !== undefined && rawEl.startWith !== 'camera' && rawEl.startWith !== 'results') {
        errors.push(`element "${key}": startWith must be 'camera' or 'results'`)
    }
    for (const f of ['intervalSec', 'showSec', 'borderWidth', 'radius'] as const) {
        if (rawEl[f] !== undefined && (!isFiniteNumber(rawEl[f]) || (rawEl[f] as number) < 0)) {
            errors.push(`element "${key}": ${f} must be a finite number >= 0`)
        }
    }
    return { errors, regId }
}

function validateObsToggleKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'obsToggle'
    return {
        errors: [...validatePlacements(key, rawEl.placements, regId, stages), ...validateObsToggleFields(key, rawEl)],
        regId,
    }
}

// `hitSequence` field validation (hit-sequence-plan.md §3.2): `target` a string, `queueCap` an
// integer 1..10, and `steps` an array where every step passes a per-kind check. Step ids must be
// non-empty and unique; video variant ids unique within their step.
function validateHitStep(key: string, i: number, raw: unknown, seenIds: Set<string>): string[] {
    const at = `element "${key}": steps[${i}]`
    if (!isPlainObject(raw)) return [`${at} must be an object`]
    const errors: string[] = []
    if (typeof raw.id !== 'string' || raw.id.length === 0) errors.push(`${at}.id must be a non-empty string`)
    else if (seenIds.has(raw.id)) errors.push(`${at}.id "${raw.id}" is duplicated`)
    else seenIds.add(raw.id)
    if (raw.label !== undefined && typeof raw.label !== 'string') errors.push(`${at}.label must be a string`)
    if (raw.startAt !== 'prevEnd' && raw.startAt !== 'prevStart') errors.push(`${at}.startAt must be "prevEnd" or "prevStart"`)
    if (!isFiniteNumber(raw.delayMs) || raw.delayMs < 0) errors.push(`${at}.delayMs must be a finite number >= 0`)
    switch (raw.kind) {
        case 'video': {
            const p = raw.placement
            if (!isPlainObject(p) || (p.mode !== 'screen' && p.mode !== 'pivot')) {
                errors.push(`${at}.placement.mode must be "screen" or "pivot"`)
            } else if (p.mode === 'pivot') {
                if (p.anchor !== 'ball' && p.anchor !== 'cell') errors.push(`${at}.placement.anchor must be "ball" or "cell"`)
                if (p.match !== 'size' && p.match !== 'none') errors.push(`${at}.placement.match must be "size" or "none"`)
                if (!isFiniteNumber(p.sizeFactor) || p.sizeFactor <= 0) errors.push(`${at}.placement.sizeFactor must be a finite number > 0`)
                if (!isFiniteNumber(p.scale) || p.scale <= 0) errors.push(`${at}.placement.scale must be a finite number > 0`)
                const o = p.offset
                if (!isPlainObject(o) || !isFiniteNumber(o.dx) || !isFiniteNumber(o.dy)) errors.push(`${at}.placement.offset must be {dx, dy} finite numbers`)
            }
            if (raw.durationMs !== undefined && (!isFiniteNumber(raw.durationMs) || raw.durationMs < 0)) {
                errors.push(`${at}.durationMs must be a finite number >= 0`)
            }
            if (raw.speed !== undefined && (!isFiniteNumber(raw.speed) || raw.speed < 0.1 || raw.speed > 4)) {
                errors.push(`${at}.speed must be a finite number in [0.1, 4]`)
            }
            if (!Array.isArray(raw.variants) || raw.variants.length === 0) {
                errors.push(`${at}.variants must be a non-empty array`)
            } else {
                const vIds = new Set<string>()
                const pivotMode = isPlainObject(p) && p.mode === 'pivot'
                raw.variants.forEach((v: unknown, j: number) => {
                    const vat = `${at}.variants[${j}]`
                    if (!isPlainObject(v)) {
                        errors.push(`${vat} must be an object`)
                        return
                    }
                    if (typeof v.id !== 'string' || v.id.length === 0) errors.push(`${vat}.id must be a non-empty string`)
                    else if (vIds.has(v.id)) errors.push(`${vat}.id "${v.id}" is duplicated`)
                    else vIds.add(v.id)
                    if (typeof v.src !== 'string') errors.push(`${vat}.src must be a string`)
                    if (v.label !== undefined && typeof v.label !== 'string') errors.push(`${vat}.label must be a string`)
                    if (v.when !== 'always' && v.when !== 'cellLeftOfBall' && v.when !== 'cellRightOfBall') {
                        errors.push(`${vat}.when must be "always", "cellLeftOfBall" or "cellRightOfBall"`)
                    }
                    if (pivotMode) {
                        const pv = v.pivot
                        if (!isPlainObject(pv) || !isFiniteNumber(pv.x) || !isFiniteNumber(pv.y) || !isFiniteNumber(pv.d) || pv.d <= 0) {
                            errors.push(`${vat}.pivot must be {x, y, d} finite numbers with d > 0 in pivot mode`)
                        }
                    }
                })
            }
            break
        }
        case 'obs': {
            if (raw.action !== 'show' && raw.action !== 'hide' && raw.action !== 'play' && raw.action !== 'showPlay') {
                errors.push(`${at}.action must be "show", "hide", "play" or "showPlay"`)
            }
            if (
                !Array.isArray(raw.items) ||
                raw.items.some((it: unknown) => !isPlainObject(it) || typeof it.scene !== 'string' || typeof it.source !== 'string')
            ) {
                errors.push(`${at}.items must be an array of {scene: string, source: string}`)
            }
            if (raw.holdMs !== undefined && (!isFiniteNumber(raw.holdMs) || raw.holdMs < 0)) errors.push(`${at}.holdMs must be a finite number >= 0`)
            if (raw.waitForEnd !== undefined && typeof raw.waitForEnd !== 'boolean') errors.push(`${at}.waitForEnd must be a boolean`)
            break
        }
        case 'reveal':
            break
        case 'ball':
            if (raw.action !== 'hide' && raw.action !== 'show') errors.push(`${at}.action must be "hide" or "show"`)
            break
        case 'wait':
            if (!isFiniteNumber(raw.durationMs) || raw.durationMs < 0) errors.push(`${at}.durationMs must be a finite number >= 0`)
            break
        default:
            errors.push(`${at}.kind must be one of video, obs, reveal, ball, wait`)
    }
    return errors
}

function validateHitSequenceFields(key: string, rawEl: Record<string, unknown>): string[] {
    const errors: string[] = []
    if (rawEl.target !== undefined && typeof rawEl.target !== 'string') errors.push(`element "${key}": target must be a string`)
    if (rawEl.queueCap !== undefined && (!Number.isInteger(rawEl.queueCap) || (rawEl.queueCap as number) < 1 || (rawEl.queueCap as number) > 10)) {
        errors.push(`element "${key}": queueCap must be an integer 1..10`)
    }
    if (rawEl.minTier !== undefined && !(['regular', 'mid', 'good', 'best'] as unknown[]).includes(rawEl.minTier)) {
        errors.push(`element "${key}": minTier must be "regular", "mid", "good" or "best"`)
    }
    if (rawEl.steps !== undefined) {
        if (!Array.isArray(rawEl.steps)) {
            errors.push(`element "${key}": steps must be an array`)
        } else {
            const seen = new Set<string>()
            rawEl.steps.forEach((s: unknown, i: number) => errors.push(...validateHitStep(key, i, s, seen)))
        }
    }
    return errors
}

function validateHitSequenceKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'hitSequence'
    return {
        errors: [...validatePlacements(key, rawEl.placements, regId, stages), ...validateHitSequenceFields(key, rawEl)],
        regId,
    }
}

// `dimmer.color` validation (schema.ts's `dimmer` variant): absent, or a `#rrggbb` / `#rrggbbaa`
// hex string (DIMMER_COLOR_RE). Both lengths are accepted because the settings panel always writes
// 8 digits but a hand-edited config may well carry the 6-digit form everyone knows; the element
// treats that as fully opaque (elements/dimmer/dimmerColor.ts). Rejected rather than silently
// defaulted here for the same reason as cameraShelf's `fillColor`: this validator never rewrites
// an element (validateConfig assigns `rawEl as Element` verbatim), so "fall back to the default"
// is the renderer's job, and a value that fails this check is reported like every other bad field.
function validateDimmerFields(key: string, rawEl: Record<string, unknown>): string[] {
    const errors: string[] = []
    if (rawEl.color !== undefined && (typeof rawEl.color !== 'string' || !DIMMER_COLOR_RE.test(rawEl.color))) {
        errors.push(`element "${key}": color must be a "#rrggbb" or "#rrggbbaa" hex string`)
    }
    return errors
}

function validateDimmerKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'dimmer'
    return {
        errors: [...validatePlacements(key, rawEl.placements, regId, stages), ...validateDimmerFields(key, rawEl)],
        regId,
    }
}

// `teamBreakdown` (schema.ts): `columns` an integer >= 1, `toppsDynasty` a boolean; both optional.
function validateTeamBreakdownKind({ key, rawEl, stages }: KindValidatorCtx): { errors: string[]; regId?: RegistryId } {
    const regId: RegistryId = 'teamBreakdown'
    const errors = validatePlacements(key, rawEl.placements, regId, stages)
    if (rawEl.columns !== undefined && (!isFiniteNumber(rawEl.columns) || !Number.isInteger(rawEl.columns) || rawEl.columns < 1)) {
        errors.push(`element "${key}": columns must be an integer >= 1`)
    }
    if (rawEl.toppsDynasty !== undefined && typeof rawEl.toppsDynasty !== 'boolean') {
        errors.push(`element "${key}": toppsDynasty must be a boolean`)
    }
    return { errors, regId }
}

// The enforcement this whole section exists for: a kind added to ElementKind (schema.ts) with no
// entry below fails `tsc` right here — see the section's header comment.
const KIND_VALIDATORS = {
    board: validateBoardKind,
    widget: validateWidgetKind,
    results: validateResultsKind,
    resultsThin: validateResultsThinKind,
    cards: validateCardsKind,
    ripbar: plainKind('ripbar'),
    reserved: plainKind('reserved'),
    frame: validateFrameKind,
    animation: validateAnimationKind,
    text: validateTextKind,
    imageBox: validateImageBoxKind,
    priceRanges: validatePriceRangesKind,
    priceSign: validatePriceSignKind,
    ripsScene: validateRipsSceneKind,
    ticker: validateTickerKind,
    cameraShelf: validateCameraShelfKind,
    obsToggle: validateObsToggleKind,
    faceCam: validateFaceCamKind,
    poolShowHits: validatePoolShowHitsKind,
    hitSequence: validateHitSequenceKind,
    dimmer: validateDimmerKind,
    teamBreakdown: validateTeamBreakdownKind,
} satisfies Record<ElementKind, KindValidator>

// `config.stages`: non-empty, every entry `{id: non-empty string, label: non-empty string}`,
// unique ids, 'all' reserved (it's the persistent-placement key, not a real stage), and every
// built-in id (BUILT_IN_STAGES) present — order among them is free, since reordering built-ins is
// allowed, only deleting them is refused. Validated BEFORE placements (`validateConfig` calls this
// first) since `validatePlacements`/`validateBorders` check every placement key against the result.
//
// Interpretation: the spec's "each entry {id: string, label: string} with a non-empty id" states
// the id requirement explicitly; a stage with an empty label would be unselectable/unreadable in
// every stage picker, so this also requires a non-empty label. The Stages tab UI never lets an
// operator submit one anyway (the Add button is disabled on an empty label draft).
function validateStages(rawStages: unknown): { errors: string[]; stages: Stage[] } {
    const errors: string[] = []
    const stages: Stage[] = []

    if (!Array.isArray(rawStages) || rawStages.length === 0) {
        errors.push('config.stages must be a non-empty array')
        return { errors, stages: DEFAULT_STAGES.map((s) => ({ ...s })) }
    }

    const seenIds = new Set<string>()
    rawStages.forEach((raw, i) => {
        if (
            !isPlainObject(raw) ||
            typeof raw.id !== 'string' ||
            raw.id.length === 0 ||
            typeof raw.label !== 'string' ||
            raw.label.length === 0
        ) {
            errors.push(`config.stages[${i}] must be {id: non-empty string, label: non-empty string}`)
            return
        }
        if (raw.id === 'all') {
            errors.push(`config.stages[${i}]: id "all" is reserved (it is the persistent-placement key)`)
            return
        }
        if (seenIds.has(raw.id)) {
            errors.push(`config.stages[${i}]: duplicate stage id "${raw.id}"`)
            return
        }
        seenIds.add(raw.id)
        stages.push({ id: raw.id, label: raw.label })
    })

    for (const builtIn of BUILT_IN_STAGES) {
        if (!seenIds.has(builtIn.id)) {
            errors.push(`config.stages is missing built-in stage "${builtIn.id}"`)
        }
    }

    return { errors, stages }
}

export function validateConfig(
    input: unknown
): { ok: true; config: LayoutConfig } | { ok: false; errors: string[] } {
    const errors: string[] = []

    if (!isPlainObject(input)) {
        return { ok: false, errors: ['config must be an object'] }
    }

    if (input.version !== 1) {
        errors.push(`config.version must be 1, got ${JSON.stringify(input.version)}`)
    }

    const canvas = input.canvas
    if (!isPlainObject(canvas) || canvas.w !== 1080 || canvas.h !== 1920) {
        errors.push('config.canvas must be {w:1080,h:1920}')
    }

    // Validated before elements/placements — every placement/border key below is checked against
    // `stages`.
    const stagesResult = validateStages(input.stages)
    errors.push(...stagesResult.errors)
    const stages = stagesResult.stages

    const elements: Record<string, Element> = {}
    const elementsRaw = input.elements
    if (!isPlainObject(elementsRaw)) {
        errors.push('config.elements must be an object')
    } else {
        const singletonGroups = new Map<string, string[]>()

        for (const [key, rawEl] of Object.entries(elementsRaw)) {
            if (!isPlainObject(rawEl)) {
                errors.push(`element "${key}": must be an object`)
                continue
            }

            const elErrors: string[] = [
                ...validateZ(key, rawEl),
                ...validateReactions(key, rawEl),
                // Any kind may carry `mirrorOf`; the allowlist check inside decides whether it may.
                ...validateMirror(key, rawEl, elementsRaw, stages),
            ]
            let regId: RegistryId | undefined

            // Dispatch on `kind` through KIND_VALIDATORS (defined above, near validateStages)
            // rather than an if/else chain — see that table's header comment for why.
            const kind = rawEl.kind
            const validator = (KIND_VALIDATORS as Record<string, KindValidator | undefined>)[String(kind)]
            if (!validator) {
                elErrors.push(`element "${key}": unknown kind ${JSON.stringify(kind)}`)
            } else {
                const kindResult = validator({ key, rawEl, elementsRaw, stages })
                elErrors.push(...kindResult.errors)
                regId = kindResult.regId
            }

            if (elErrors.length > 0) {
                errors.push(...elErrors)
                continue
            }

            // rawEl has passed shape validation for its kind — safe to treat as Element.
            elements[key] = rawEl as Element

            if (regId) {
                const group = REGISTRY[regId].singletonGroup
                if (REGISTRY[regId].singleton) {
                    const existing = singletonGroups.get(group) ?? []
                    existing.push(key)
                    singletonGroups.set(group, existing)
                }
            }
        }

        singletonGroups.forEach((keys, group) => {
            if (keys.length > 1) {
                errors.push(`singleton violation for "${group}": multiple elements (${keys.join(', ')})`)
            }
        })
    }

    const obsBindings = input.obsBindings
    let validatedBindings: LayoutConfig['obsBindings'] = {}
    if (obsBindings !== undefined) {
        if (!isPlainObject(obsBindings)) {
            errors.push('config.obsBindings must be an object')
        } else {
            if (obsBindings.transitionSource !== undefined && typeof obsBindings.transitionSource !== 'string') {
                errors.push('config.obsBindings.transitionSource must be a string')
            }
            if (obsBindings.cameraItem !== undefined && typeof obsBindings.cameraItem !== 'string') {
                errors.push('config.obsBindings.cameraItem must be a string')
            }
            if (obsBindings.useTransition !== undefined && typeof obsBindings.useTransition !== 'boolean') {
                errors.push('config.obsBindings.useTransition must be a boolean')
            }
            if (obsBindings.layoutObsUrl !== undefined && typeof obsBindings.layoutObsUrl !== 'string') {
                errors.push('config.obsBindings.layoutObsUrl must be a string')
            }
            if (errors.length === 0) {
                validatedBindings = {
                    transitionSource: obsBindings.transitionSource as string | undefined,
                    cameraItem: obsBindings.cameraItem as string | undefined,
                    useTransition: obsBindings.useTransition as boolean | undefined,
                    layoutObsUrl: obsBindings.layoutObsUrl as string | undefined,
                }
            }
        }
    }

    if (errors.length > 0) {
        return { ok: false, errors }
    }

    return {
        ok: true,
        config: {
            version: 1,
            canvas: { w: 1080, h: 1920 },
            stages,
            elements,
            obsBindings: validatedBindings,
        },
    }
}

// Turns a stored preset (LayoutPreset.config, schema.ts — typed `unknown` on the wire) into the
// LayoutConfig to push, or a list of reasons it can't be. Two rules, both deliberate:
//   (a) FAILS rather than half-applies — a preset saved under an older schema that no longer
//       validates must be reported to the operator, never silently loaded as a partial/broken
//       layout (obs-layout-presets-plan.md P.2).
//   (b) The LIVE config's `obsBindings` win over whatever the preset stored. `obsBindings` names
//       physical OBS scene items (the transition source, the camera item) — not part of "the
//       layout" the way stages/elements are — and a preset from weeks ago silently repointing them
//       out from under the operator is exactly the surprise this guards against.
export type PresetOverrides = Record<string, { visible?: boolean }>

/**
 * What a preset actually stores. A preset is "the layout as it looked", and two of the three things
 * the operator sets per element live in different objects:
 *   - "Persistent" is `placements.all` — part of `elements`, so the config alone already carries it.
 *   - "Visible" is `state.overrides[key].visible` — OverlayState, which a config does not include.
 * Storing the bare config therefore lost every hidden element on load: they came back visible.
 *
 * `version` distinguishes this envelope from the bare `LayoutConfig` presets saved before it. Both
 * are read (see `readPresetBlob`); everything written from now on is an envelope.
 */
export type PresetPayload = {
    version: 2
    config: LayoutConfig
    overrides: PresetOverrides
}

/** The blob to store for a preset: the config plus the visibility half of the live state. */
export function makePresetPayload(config: LayoutConfig, state: OverlayState): PresetPayload {
    const overrides: PresetOverrides = {}
    for (const [key, override] of Object.entries(state.overrides ?? {})) {
        // Only `visible` is kept, and only when it is actually set. `overrides` accumulates keys
        // for elements that have since been deleted, and an entry of `{}` means nothing — copying
        // either into a preset would just be noise that outlives the layout it came from.
        if (typeof override?.visible === 'boolean' && config.elements[key]) {
            overrides[key] = { visible: override.visible }
        }
    }
    return { version: 2, config, overrides }
}

/**
 * Accepts either shape a preset may have been stored in: the v2 envelope, or a bare `LayoutConfig`
 * from before overrides were carried. Detection is on `version`/`config` rather than on the absence
 * of `elements`, so a malformed blob falls through to config validation and is reported there
 * instead of being silently read as "legacy, no overrides".
 */
function readPresetBlob(stored: unknown): { rawConfig: unknown; overrides: PresetOverrides } {
    if (isPlainObject(stored) && stored.version === 2 && 'config' in stored) {
        const raw = stored.overrides
        const overrides: PresetOverrides = {}
        if (isPlainObject(raw)) {
            for (const [key, override] of Object.entries(raw)) {
                // Stored blobs are untrusted: anything that is not a boolean `visible` is dropped
                // rather than passed on to validateState, which would reject the whole load.
                if (isPlainObject(override) && typeof override.visible === 'boolean') {
                    overrides[key] = { visible: override.visible }
                }
            }
        }
        return { rawConfig: stored.config, overrides }
    }
    return { rawConfig: stored, overrides: {} }
}

/** Element count and stage count for a preset row, without running a full validation. */
export function summarizePreset(stored: unknown): { elements: number; stages: number } | null {
    const { rawConfig } = readPresetBlob(stored)
    if (!isPlainObject(rawConfig)) return null
    const { elements, stages } = rawConfig
    if (!isPlainObject(elements) || !Array.isArray(stages)) return null
    return { elements: Object.keys(elements).length, stages: stages.length }
}

export function applyPreset(
    stored: unknown,
    live: LayoutConfig
): { ok: true; config: LayoutConfig; overrides: PresetOverrides } | { ok: false; errors: string[] } {
    const { rawConfig, overrides } = readPresetBlob(stored)
    const validated = validateConfig(migrateConfig(rawConfig))
    if (!validated.ok) return validated
    return { ok: true, config: { ...validated.config, obsBindings: live.obsBindings }, overrides }
}

export function validateState(
    input: unknown
): { ok: true; state: OverlayState } | { ok: false; errors: string[] } {
    const errors: string[] = []

    if (!isPlainObject(input)) {
        return { ok: false, errors: ['state must be an object'] }
    }

    // `state` carries no config, so there is no `stages` list to check `phase` against here — a
    // phase that names a stage which does not (or no longer) exists in the config it is paired
    // with is a cross-object concern, not something one object's own shape validation can catch.
    // Callers that load both together (useControls.loadAll, the obs/layout page's reconcile) check
    // `phase` against `config.stages` themselves and fall back to the config's first stage if it
    // doesn't match. Here we validate only that it is a non-empty string.
    if (typeof input.phase !== 'string' || input.phase.length === 0) {
        errors.push(`state.phase must be a non-empty string, got ${JSON.stringify(input.phase)}`)
    }

    if (input.phaseData !== undefined && !isPlainObject(input.phaseData)) {
        errors.push('state.phaseData must be an object')
    }

    if (input.overrides !== undefined) {
        if (!isPlainObject(input.overrides)) {
            errors.push('state.overrides must be an object')
        } else {
            for (const [key, override] of Object.entries(input.overrides)) {
                if (!isPlainObject(override)) {
                    errors.push(`state.overrides["${key}"] must be an object`)
                    continue
                }
                if (override.visible !== undefined && typeof override.visible !== 'boolean') {
                    errors.push(`state.overrides["${key}"].visible must be a boolean`)
                }
            }
        }
    }

    if (input.active !== undefined) {
        if (!isPlainObject(input.active)) {
            errors.push('state.active must be an object')
        } else {
            for (const [name, on] of Object.entries(input.active)) {
                if (!isSceneEventName(name)) {
                    errors.push(`state.active has unknown scene event "${name}"`)
                    continue
                }
                if (typeof on !== 'boolean') {
                    errors.push(`state.active["${name}"] must be a boolean`)
                }
            }
        }
    }

    if (errors.length > 0) {
        return { ok: false, errors }
    }

    return {
        ok: true,
        state: {
            phase: input.phase as Phase,
            phaseData: input.phaseData as Record<string, unknown> | undefined,
            overrides: input.overrides as OverlayState['overrides'],
            active: input.active as OverlayState['active'],
        },
    }
}

/** Is a latched scene event (see OverlayState.active) currently on? */
export function isEventActive(state: OverlayState, name: SceneEventName): boolean {
    return state.active?.[name] === true
}

export function isVisible(state: OverlayState, key: string): boolean {
    return state.overrides?.[key]?.visible !== false
}

/**
 * Visibility as it should be RENDERED: a mirror follows its source (obs-layout-text-mirror-plan.md
 * "Decisions"), so its own `overrides[key]` — which nothing writes any more, but a preset or an
 * older state row may still carry — is ignored in favour of the source's. Everything else is
 * plain `isVisible`. Same shape as `resolveEffective`: the one place that knows a mirror inherits.
 */
export function isEffectivelyVisible(config: LayoutConfig, state: OverlayState, key: string): boolean {
    const element = config.elements[key]
    const sourceKey = element?.mirrorOf ?? key
    return isVisible(state, sourceKey)
}

export type DeckButton = { id: string; label: string; sceneEvent: SceneEventName }

// Stream Deck buttons offered on the current stage: every element that resolves a box on
// `state.phase` and is effectively visible contributes its registry `deckButtons`. Sorted by
// label then id so key order is stable.
export function deckButtonsFor(config: LayoutConfig, state: OverlayState): DeckButton[] {
    const out: DeckButton[] = []
    for (const [key, element] of Object.entries(config.elements)) {
        if (!resolveBox(element, state.phase) || !isEffectivelyVisible(config, state, key)) continue
        const offered = REGISTRY[registryIdOf(element)]?.deckButtons?.(element, config) ?? []
        for (const b of offered) out.push({ id: `${key}:${b.name}`, label: b.label, sceneEvent: b.sceneEvent })
    }
    return out.sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id))
}

// Resolution rule for persistent elements (obs-layout-plan.md §1.7): a phase-specific placement
// always wins; otherwise fall back to the `all` placement. Every element kind carries its own
// `placements` (the old anchor-resolving `effect` kind was removed in §1.9 — see boxless
// elements + `useResolvedBox` in resolvedBoxes.tsx for its replacement).
export function resolveBox(element: Element, phase: Phase): Box | undefined {
    return element.placements[phase] ?? element.placements.all
}

// Same resolution rule as `resolveBox`, for the `frame` element's per-stage border widths
// (obs-layout-plan.md §2.5): a phase-specific entry wins, otherwise fall back to `all`, otherwise
// fall back to `DEFAULT_FRAME_BORDERS` (a freshly-added or malformed frame still renders sane
// widths rather than nothing). Non-frame elements have no borders to resolve, so they get the
// default too rather than the caller needing to guard the kind first.
export function resolveBorders(element: Element, phase: Phase): Sides {
    if (element.kind !== 'frame') return DEFAULT_FRAME_BORDERS
    return element.borders?.[phase] ?? element.borders?.all ?? DEFAULT_FRAME_BORDERS
}

// The gradient frame's thickness. Not per-stage (see the `frame` block in schema.ts), so there is
// no phase to resolve against — just the element's own value or the default.
export function resolveFrameWidth(element: Element): number {
    if (element.kind !== 'frame') return DEFAULT_FRAME_WIDTH
    return element.frameWidth ?? DEFAULT_FRAME_WIDTH
}

// The element as it should be rendered/edited (obs-layout-text-mirror-plan.md M.2): for a plain
// element, its own values untouched. For a mirror (any element with `mirrorOf`), the SOURCE's
// properties/z/reactions with the MIRROR's own placements — so `element.z` is the inherited
// layer and every kind-specific field is the source's — and a box built from the mirror's {x, y}
// and the source's {w, h} in `phase`. Both are guaranteed present together by validateConfig's
// mirror rule 4 (every phase the mirror is placed in, the source is placed in too), so there is no
// "source has no box in this phase" fallback to design for.
//
// This is the ONLY place that merges a mirror with its source. Every consumer that goes through
// it — `elementsForPhase` below (so the layout page, `resolvedBoxes`, wrap-animation targeting),
// the box editor's `others`/snap targets, ElementBlock's box section — gets the merge for free and
// never itself reads `mirrorOf` to compute anything. Controls code may still read `mirrorOf`
// directly, but only for POLICY (is this element a mirror / who mirrors it), never to merge.
export function resolveEffective(
    config: LayoutConfig,
    key: string,
    phase: Phase
): { element: Element; box: Box | undefined } {
    const element = config.elements[key]
    if (!element.mirrorOf) {
        return { element, box: resolveBox(element, phase) }
    }

    const mirrorBox = resolveBox(element, phase)
    const source = config.elements[element.mirrorOf]
    if (!source || !mirrorBox) {
        // Should not happen against a validated config (rule 1 guarantees the source exists and
        // is the same mirrorable kind; rule 4 guarantees a box here implies one on the source
        // too) — fall back to the mirror's own raw element/box rather than throwing.
        return { element, box: mirrorBox }
    }

    const sourceBox = resolveBox(source, phase)
    const effectiveElement: Element = { ...source, placements: element.placements }
    const box: Box | undefined = sourceBox
        ? { x: mirrorBox.x, y: mirrorBox.y, w: sourceBox.w, h: sourceBox.h }
        : undefined
    return { element: effectiveElement, box }
}

export function elementsForPhase(
    config: LayoutConfig,
    phase: Phase
): Array<{ key: string; element: Element; box: Box }> {
    const result: Array<{ key: string; element: Element; box: Box }> = []

    for (const key of Object.keys(config.elements)) {
        const { element, box } = resolveEffective(config, key, phase)
        if (!box) continue
        result.push({ key, element, box })
    }

    // Array.prototype.sort is a stable sort (guaranteed since ES2019), so elements that share a
    // `z` keep their insertion order — matches obs-layout-plan.md §1.7's "sorted by z ascending,
    // stable". `a.element.z`/`b.element.z` is the EFFECTIVE z (resolveEffective inherits it for a
    // mirror), so a mirror sorts alongside its source's layer, not its own (unset) one.
    result.sort((a, b) => (a.element.z ?? 0) - (b.element.z ?? 0))

    return result
}

// Effective reactions for one element instance (obs-layout-plan.md §1.9): the registry's
// `reactsTo` for its type, minus any the element's own `reactions` map explicitly turns off.
// Config can never turn ON a reaction the type doesn't implement.
export function effectiveReactions(element: Element): SceneEventName[] {
    const entry = REGISTRY[registryIdOf(element)]
    const overrides = element.reactions
    return entry.reactsTo.filter((name) => overrides?.[name] !== false)
}

// Validates one `Cue` (schema.ts) — used by bus.ts's `parseBusPayload` for every cue riding a
// BusPayload, whether it came from the real OBS event bus or the ?dev=1 BroadcastChannel shim.
export function validateCue(input: unknown): { ok: true; cue: Cue } | { ok: false; errors: string[] } {
    if (!isPlainObject(input)) {
        return { ok: false, errors: ['cue must be an object'] }
    }

    const kind = input.kind
    if (kind === 'event') {
        if (!isSceneEventName(input.name)) {
            return { ok: false, errors: [`cue.name must be a known scene event, got ${JSON.stringify(input.name)}`] }
        }
        if (input.params !== undefined && !isPlainObject(input.params)) {
            return { ok: false, errors: ['cue.params must be an object'] }
        }
        return {
            ok: true,
            cue: { kind: 'event', name: input.name, params: input.params as Record<string, unknown> | undefined },
        }
    }
    if (kind === 'photos-changed') {
        return { ok: true, cue: { kind: 'photos-changed' } }
    }
    if (kind === 'refetch') {
        if (typeof input.key !== 'string' || input.key.length === 0) {
            return { ok: false, errors: ['cue.key must be a non-empty string'] }
        }
        return { ok: true, cue: { kind: 'refetch', key: input.key } }
    }
    if (kind === 'highlight-photo') {
        // `null` is the "nothing highlighted" value, so it is accepted as-is — but `undefined`
        // (the key simply missing) is not: that is a malformed cue, not a clear.
        if (input.photoId !== null && typeof input.photoId !== 'number') {
            return { ok: false, errors: ['cue.photoId must be a number or null'] }
        }
        return { ok: true, cue: { kind: 'highlight-photo', photoId: input.photoId as number | null } }
    }
    if (kind === 'sport-style-regenerate') {
        if (input.target !== 'turf' && input.target !== 'wear') {
            return { ok: false, errors: ['cue.target must be "turf" or "wear"'] }
        }
        return { ok: true, cue: { kind: 'sport-style-regenerate', target: input.target } }
    }
    // hitSequence cues (hit-sequence-plan.md §3.1).
    if (kind === 'reveal-sold') {
        if (!Number.isInteger(input.eventId)) return { ok: false, errors: ['cue.eventId must be an integer'] }
        if (input.boardKey !== undefined && typeof input.boardKey !== 'string') {
            return { ok: false, errors: ['cue.boardKey must be a string'] }
        }
        return { ok: true, cue: { kind: 'reveal-sold', eventId: input.eventId as number, boardKey: input.boardKey as string | undefined } }
    }
    if (kind === 'ball-visible') {
        if (typeof input.visible !== 'boolean') return { ok: false, errors: ['cue.visible must be a boolean'] }
        if (input.boardKey !== undefined && typeof input.boardKey !== 'string') {
            return { ok: false, errors: ['cue.boardKey must be a string'] }
        }
        return { ok: true, cue: { kind: 'ball-visible', visible: input.visible, boardKey: input.boardKey as string | undefined } }
    }
    if (kind === 'hit-sequence-test') {
        if (typeof input.elementKey !== 'string' || input.elementKey.length === 0) {
            return { ok: false, errors: ['cue.elementKey must be a non-empty string'] }
        }
        if (!Number.isInteger(input.eventId)) return { ok: false, errors: ['cue.eventId must be an integer'] }
        return { ok: true, cue: { kind: 'hit-sequence-test', elementKey: input.elementKey, eventId: input.eventId as number } }
    }
    if (kind === 'hit-sequence-abort') {
        if (input.elementKey !== undefined && typeof input.elementKey !== 'string') {
            return { ok: false, errors: ['cue.elementKey must be a string'] }
        }
        return { ok: true, cue: { kind: 'hit-sequence-abort', elementKey: input.elementKey as string | undefined } }
    }
    return {
        ok: false,
        errors: [
            'cue.kind must be one of event, photos-changed, refetch, highlight-photo, ' +
                'sport-style-regenerate, reveal-sold, ball-visible, hit-sequence-test, hit-sequence-abort ' +
                `— got ${JSON.stringify(kind)}`,
        ],
    }
}

// Channel-narrowing validators on top of `validateCue`: they enforce which of the two buses
// (schema.ts's DurableCue/TransientCue split) a given cue is actually allowed to ride, so
// `parseBusPayload`/`parseCuePayload` (bus.ts) reject a cue built for the other channel instead of
// letting it through as a plain `Cue`.
//
// Both narrowing functions are written as an EXHAUSTIVE `switch` over `cue.kind` with a `default`
// that assigns to `const _exhaustive: never = cue` (same idiom as registryIdOf/makeElement in
// registry.ts) rather than a string array of "durable kinds"/"transient kinds": an array is data,
// not a type, so it can silently drift from the union as cue kinds are added — exactly the bug
// class (naming/comments as the only enforcement) this whole split exists to close. The `switch`
// instead fails to COMPILE the moment a new cue kind isn't classified into one of the two.

function isDurableCue(cue: Cue): cue is DurableCue {
    switch (cue.kind) {
        case 'event':
        case 'photos-changed':
        case 'refetch':
            return true
        case 'highlight-photo':
        case 'sport-style-regenerate':
        case 'reveal-sold':
        case 'ball-visible':
        case 'hit-sequence-test':
        case 'hit-sequence-abort':
            return false
        default: {
            const _exhaustive: never = cue
            throw new Error(`isDurableCue: unhandled cue ${JSON.stringify(_exhaustive)}`)
        }
    }
}

/** Narrows `validateCue`'s result to the DURABLE channel (BusPayload) — used by bus.ts's
 *  `parseBusPayload`. Rejects a well-formed cue that belongs to the TRANSIENT channel instead of
 *  silently letting it ride a BusPayload, which would write a backend state row (and bump `seq`)
 *  for something meant to be fire-and-forget. */
export function validateDurableCue(input: unknown): { ok: true; cue: DurableCue } | { ok: false; errors: string[] } {
    const result = validateCue(input)
    if (!result.ok) return result
    if (!isDurableCue(result.cue)) {
        return {
            ok: false,
            errors: [`cue.kind "${result.cue.kind}" rides the TRANSIENT channel (CuePayload), not the durable BusPayload`],
        }
    }
    return { ok: true, cue: result.cue }
}

/** Narrows `validateCue`'s result to the TRANSIENT channel (CuePayload) — used by bus.ts's
 *  `parseCuePayload`. Rejects a well-formed cue that belongs to the DURABLE channel instead of
 *  silently letting it ride the transient bus, which would skip the backend state write that
 *  makes it survive a browser-source refresh. */
export function validateTransientCue(input: unknown): { ok: true; cue: TransientCue } | { ok: false; errors: string[] } {
    const result = validateCue(input)
    if (!result.ok) return result
    if (isDurableCue(result.cue)) {
        return {
            ok: false,
            errors: [`cue.kind "${result.cue.kind}" rides the DURABLE channel (BusPayload), not the transient CuePayload`],
        }
    }
    return { ok: true, cue: result.cue }
}
