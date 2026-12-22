'use client'

// Settings for `ripsScene` (rips-scene-plan.md §6): one paste-JSON field carrying the scene recipe
// exported by /obs/setup/rips_scene — the same copy/paste approach SportStyleBoardSettings.tsx uses
// for `turf`/`patch`. Goes through `onPatchElement` (layout config, which already pushes to OBS), so
// there is no `useSettingWrite` here. Apply only checks "valid JSON object"; the component's
// mergeRecipe() copes with anything odd.
//
// The Theme select on top switches the whole box between the original Olympus scene and the
// Christmas one. It only writes `theme`; the Olympus `recipe` stays stored while Christmas is on
// (and the Christmas options stay stored while Olympus is on), so switching back is lossless.

import type {Element} from '@/app/obs/layout/schema'
import {DEFAULT_RIPS_RECIPE} from '@/app/obs/rips_scene/recipe'
import {
    DEFAULT_CHRISTMAS,
    mergeChristmas,
    readTheme,
    XM_HOLDS,
    XM_WEATHERS,
    type ChristmasRecipe,
} from '@/app/obs/rips_scene/christmas/recipe'
import {CUP_ROWH_MAX, CUP_ROWH_MIN, CUP_ROWS_MAX} from '@/app/obs/rips_scene/christmas/cupboard'
import type {PatchElement} from './ElementBlock'
import {JsonField, isCustomBlob} from './JsonField'

type Props = {
    elementKey: string
    element: Element
    onPatchElement: PatchElement
}

const HOLD_LABEL: Record<(typeof XM_HOLDS)[number], string> = {
    cycle: 'Day and night cycle',
    noon: 'Always midday',
    dusk: 'Always sunset',
    night: 'Always night (fires and lights on)',
}
const WEATHER_LABEL: Record<(typeof XM_WEATHERS)[number], string> = {
    auto: 'Changing (built-in forecast)',
    clear: 'Always clear',
    cloudy: 'Always light cloud',
    snow: 'Always snowing',
}
const TOGGLES: Array<[keyof ChristmasRecipe, string]> = [
    ['snow', 'Snow'],
    ['clouds', 'Clouds'],
    ['aurora', 'Northern lights'],
    ['banners', 'Banner sway'],
    ['sparks', 'Fire sparks'],
    ['smoke', 'Smoke'],
    ['lights', 'Christmas lights'],
]

export default function RipsSceneSettings({elementKey, element, onPatchElement}: Props) {
    if (element.kind !== 'ripsScene') return null

    const theme = readTheme(element.theme)
    const xm = mergeChristmas(element.christmas)
    const setXm = (patch: Partial<ChristmasRecipe>) => onPatchElement(elementKey, {christmas: {...xm, ...patch}})
    const id = (name: string) => `rps-${name}-${elementKey}`

    return (
        <div>
            <div className="d-flex align-items-center gap-2 mb-2">
                <label className="small mb-0" htmlFor={id('theme')}>Theme</label>
                <select
                    id={id('theme')}
                    className="form-select form-select-sm w-auto"
                    value={theme}
                    onChange={(e) => onPatchElement(elementKey, {theme: e.target.value === 'christmas' ? 'christmas' : undefined})}
                >
                    <option value="olympus">Olympus (original)</option>
                    <option value="christmas">Christmas — North Pole</option>
                </select>
            </div>

            {theme === 'christmas' ? (
                <div>
                    <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                        <label className="small mb-0" htmlFor={id('hold')}>Time</label>
                        <select id={id('hold')} className="form-select form-select-sm w-auto" value={xm.hold} onChange={(e) => setXm({hold: e.target.value as ChristmasRecipe['hold']})}>
                            {XM_HOLDS.map((v) => <option key={v} value={v}>{HOLD_LABEL[v]}</option>)}
                        </select>
                        <label className="small mb-0" htmlFor={id('day')}>One day lasts (min)</label>
                        <input
                            id={id('day')}
                            type="number"
                            className="form-control form-control-sm"
                            style={{width: 80}}
                            min={1}
                            max={720}
                            value={xm.dayMinutes}
                            disabled={xm.hold !== 'cycle'}
                            onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= 1) setXm({dayMinutes: v}) }}
                        />
                    </div>
                    <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                        <label className="small mb-0" htmlFor={id('weather')}>Weather</label>
                        <select id={id('weather')} className="form-select form-select-sm w-auto" value={xm.weather} onChange={(e) => setXm({weather: e.target.value as ChristmasRecipe['weather']})}>
                            {XM_WEATHERS.map((v) => <option key={v} value={v}>{WEATHER_LABEL[v]}</option>)}
                        </select>
                    </div>
                    <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                        <label className="small mb-0" htmlFor={id('scale')}>Scenery size</label>
                        <input id={id('scale')} type="range" className="form-range" style={{width: 160}} min={0.75} max={1} step={0.01} value={xm.artScale}
                            onChange={(e) => setXm({artScale: Number(e.target.value)})}/>
                        <span className="small">{Math.round(xm.artScale * 100)}% — smaller leaves more sky on top (under Whatnot&apos;s header)</span>
                    </div>
                    <div className="border rounded p-2 mb-2">
                        <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                            <div className="form-check mb-0">
                                <input id={id('cup')} type="checkbox" className="form-check-input" checked={xm.cupboard} onChange={(e) => setXm({cupboard: e.target.checked})}/>
                                <label className="form-check-label small" htmlFor={id('cup')}>Price cupboard</label>
                            </div>
                            <label className="small mb-0 ms-2" htmlFor={id('cuprows')}>Rows</label>
                            <select id={id('cuprows')} className="form-select form-select-sm w-auto" value={xm.cupRows} disabled={!xm.cupboard}
                                onChange={(e) => setXm({cupRows: Number(e.target.value)})}>
                                {Array.from({length: CUP_ROWS_MAX}, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                            </select>
                            <div className="form-check mb-0 ms-2">
                                <input id={id('cupauto')} type="checkbox" className="form-check-input" checked={xm.cupAutoRows} disabled={!xm.cupboard} onChange={(e) => setXm({cupAutoRows: e.target.checked})}/>
                                <label className="form-check-label small" htmlFor={id('cupauto')}>Rows follow price ranges</label>
                            </div>
                            <button type="button" className="btn btn-sm btn-outline-secondary ms-auto" disabled={!xm.cupboard}
                                onClick={() => setXm({cupRowH: DEFAULT_CHRISTMAS.cupRowH, cupScale: DEFAULT_CHRISTMAS.cupScale, cupX: DEFAULT_CHRISTMAS.cupX, cupY: DEFAULT_CHRISTMAS.cupY, cupFontScale: DEFAULT_CHRISTMAS.cupFontScale})}>
                                Back to its spot
                            </button>
                        </div>
                        {([
                            ['cupRowH', 'Row height', CUP_ROWH_MIN, CUP_ROWH_MAX, 0.01, (v: number) => `${Math.round(v * 100)}%`],
                            ['cupFontScale', 'Text size', 0.5, 2, 0.01, (v: number) => `${Math.round(v * 100)}%`],
                            ['cupScale', 'Size', 0.5, 1.5, 0.01, (v: number) => `${Math.round(v * 100)}%`],
                            ['cupX', 'Left / right', -400, 400, 1, (v: number) => `${v > 0 ? '+' : ''}${Math.round(v)} px`],
                            ['cupY', 'Up / down', -250, 100, 1, (v: number) => `${v > 0 ? '+' : ''}${Math.round(v)} px`],
                        ] as const).map(([key, label, min, max, step, fmt]) => (
                            <div key={key} className="d-flex align-items-center gap-2">
                                <label className="small mb-0" style={{width: 80}} htmlFor={id(key)}>{label}</label>
                                <input id={id(key)} type="range" className="form-range" style={{width: 180}} min={min} max={max} step={step}
                                    value={xm[key]} disabled={!xm.cupboard} onChange={(e) => setXm({[key]: Number(e.target.value)})}/>
                                <span className="small" style={{width: 60}}>{fmt(xm[key])}</span>
                            </div>
                        ))}
                        <div className="small text-muted">
                            Stands where it was painted. More or taller rows grow it upward (only the plaques&apos; plain
                            middle stretches); size scales the whole cupboard and keeps its feet in place. Px are scenery px
                            (1080 = full scenery width). The scene draws the series&apos; price ranges on the plaques; with
                            &quot;Rows follow price ranges&quot; on, the row count is the number of ranges (1-12), and Rows is used
                            only when there are none. Text size is relative to the Price sign&apos;s lettering.
                        </div>
                    </div>
                    <div className="form-check mb-1">
                        <input id={id('calm')} type="checkbox" className="form-check-input" checked={xm.calm} onChange={(e) => setXm({calm: e.target.checked})}/>
                        <label className="form-check-label small" htmlFor={id('calm')}>
                            Calm mode — least motion (no snow or sparks, still banners, slow clouds). Use if the stream looks blocky.
                        </label>
                    </div>
                    <div className="d-flex flex-wrap gap-3 mb-2">
                        {TOGGLES.map(([key, label]) => (
                            <div className="form-check" key={key}>
                                <input id={id(key)} type="checkbox" className="form-check-input" checked={xm[key] as boolean} onChange={(e) => setXm({[key]: e.target.checked})}/>
                                <label className="form-check-label small" htmlFor={id(key)}>{label}</label>
                            </div>
                        ))}
                    </div>
                    <div className="d-flex align-items-center gap-3">
                        <a className="small" href="/obs/setup/rips_christmas" target="_blank" rel="noreferrer">
                            Open preview page
                        </a>
                        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => onPatchElement(elementKey, {christmas: undefined})}>
                            Reset Christmas options
                        </button>
                    </div>
                    <details className="mt-2">
                        <summary className="small">Christmas options ({isCustomBlob(element.christmas, DEFAULT_CHRISTMAS) ? 'custom' : 'default'})</summary>
                        <JsonField
                            label="Christmas options (JSON)"
                            value={element.christmas}
                            defaultValue={DEFAULT_CHRISTMAS}
                            onApply={(parsed) => onPatchElement(elementKey, {christmas: parsed})}
                        />
                    </details>
                </div>
            ) : (
                <>
                    <details className="mb-2">
                        <summary className="small">
                            Scene recipe ({isCustomBlob(element.recipe, DEFAULT_RIPS_RECIPE) ? 'custom' : 'default'})
                        </summary>
                        <JsonField
                            label="Scene recipe (JSON)"
                            value={element.recipe}
                            defaultValue={DEFAULT_RIPS_RECIPE}
                            onApply={(parsed) => onPatchElement(elementKey, {recipe: parsed})}
                        />
                    </details>
                    <div className="d-flex align-items-center gap-3">
                        <a className="small" href="/obs/setup/rips_scene" target="_blank" rel="noreferrer">
                            Open setup page
                        </a>
                        <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => onPatchElement(elementKey, {recipe: undefined})}
                        >
                            Reset to default
                        </button>
                    </div>
                </>
            )}
        </div>
    )
}
