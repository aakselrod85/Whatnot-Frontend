// The Christmas ("North Pole") mode of the `ripsScene` element. A second, self-contained way to
// draw the same box: when the element's `theme` is 'christmas', RipsSceneElement renders
// ChristmasScene instead of RipsScene. Nothing here is read by the Olympus scene, and the Olympus
// recipe (`recipe`) is left untouched on the element, so switching the theme back restores the old
// view exactly.
//
// These are the manager-facing switches. They travel in the layout config as the element's
// `christmas` blob and are read ONLY through `mergeChristmas` (same rule as mergeRecipe).

import {CUP_ROWH_MAX, CUP_ROWH_MIN, CUP_ROWS_MAX} from './cupboard'

export const RIPS_THEMES = ['olympus', 'christmas'] as const
export type RipsTheme = (typeof RIPS_THEMES)[number]

export function readTheme(raw: unknown): RipsTheme {
    return raw === 'christmas' ? 'christmas' : 'olympus'
}

export const XM_HOLDS = ['cycle', 'noon', 'dusk', 'night'] as const
export type XmHold = (typeof XM_HOLDS)[number]

export const XM_WEATHERS = ['auto', 'clear', 'cloudy', 'snow'] as const
export type XmWeather = (typeof XM_WEATHERS)[number]

export type ChristmasRecipe = {
    // Real minutes one full day-and-night takes. Long days change the picture slowly, which is what
    // a low-bitrate stream wants; 2-5 is only for looking at the whole cycle quickly.
    dayMinutes: number
    // 'cycle' runs the day; the others freeze the sun/moon at that moment (weather still changes).
    hold: XmHold
    // 'auto' follows the built-in forecast (a new one each day); the others pin the cloud cover.
    weather: XmWeather
    // Shifts where in the day the scene is right now, 0..1 of a day.
    dayOffset: number
    // One switch for a nervous encoder: no snow, no sparks, still banners, half-speed clouds.
    calm: boolean
    snow: boolean
    snowMax: number // most flakes on screen at once, 20..170
    clouds: boolean
    cloudSpeed: number // multiplier on every cloud layer's speed, 0 = still
    // Kept for saved layouts only; nothing reads it any more. The art is now bottom-anchored and any
    // spare box height becomes sky, so there is no strip under the art for low cloud to fill.
    mist: boolean
    // Size of the scenery as a share of the box width (0.75..1). Below 1 the art is drawn smaller,
    // centred and sitting on the bottom edge: the space it frees at the top is open sky (where
    // Whatnot's header covers the stream) and the thin side margins are mirrored edge strips, which
    // tall phones crop off anyway. Smaller is also crisper: the source art is 1024 px wide.
    artScale: number
    aurora: boolean
    banners: boolean // cloth sway; off = the banners hang still
    sparks: boolean
    smoke: boolean
    lights: boolean // Christmas lights on the tree, garlands and posts, lit together with the fires
    // The price cupboard (a separate stack over the scenery, see XM_CUP and cupboard.ts): off, or 1-12
    // rows of plaques, each row taller or shorter than painted. It stands where it was painted; more
    // or taller rows grow it upward, and size scales the whole thing with its feet staying put. Nudges
    // are in scenery px (1080 = the scenery's full width).
    cupboard: boolean
    cupRows: number // 1..CUP_ROWS_MAX
    // When the scene is given a price list, the row count is the number of prices (1..CUP_ROWS_MAX)
    // and cupRows is only the fallback for no prices.
    cupAutoRows: boolean
    cupRowH: number // CUP_ROWH_MIN..CUP_ROWH_MAX, share of a row's painted height
    cupScale: number // 0.5..1.5, the whole cupboard
    cupX: number // -400..400, + is right
    cupY: number // -250..100, + is down
    cupFontScale: number // 0.5..2, price text size relative to priceSign's (0.42 of the row height)
}

export const DEFAULT_CHRISTMAS: ChristmasRecipe = {
    dayMinutes: 5, // a whole day/night cycle; clouds cross at their own pace whatever this is
    hold: 'cycle',
    weather: 'auto',
    dayOffset: 0,
    calm: false,
    snow: true,
    snowMax: 110,
    clouds: true,
    cloudSpeed: 0.7,
    mist: true,
    artScale: 0.9,
    aurora: true,
    banners: true,
    sparks: true,
    smoke: true,
    lights: true,
    cupboard: true,
    cupRows: 3,
    cupAutoRows: true,
    cupRowH: 1,
    cupScale: 1,
    cupX: 0,
    cupY: 0,
    cupFontScale: 1,
}

const clampNum = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Never throws: any field of the wrong type keeps its default, numbers are clamped to their range. */
export function mergeChristmas(raw: unknown): ChristmasRecipe {
    const d = DEFAULT_CHRISTMAS
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return d
    const r = raw as Record<string, unknown>
    const num = (k: keyof ChristmasRecipe, lo: number, hi: number) => {
        const v = r[k]
        return typeof v === 'number' && Number.isFinite(v) ? clampNum(v, lo, hi) : (d[k] as number)
    }
    const bool = (k: keyof ChristmasRecipe) => (typeof r[k] === 'boolean' ? (r[k] as boolean) : (d[k] as boolean))
    return {
        dayMinutes: num('dayMinutes', 1, 720),
        hold: (XM_HOLDS as readonly unknown[]).includes(r.hold) ? (r.hold as XmHold) : d.hold,
        weather: (XM_WEATHERS as readonly unknown[]).includes(r.weather) ? (r.weather as XmWeather) : d.weather,
        dayOffset: num('dayOffset', 0, 1),
        calm: bool('calm'),
        snow: bool('snow'),
        snowMax: Math.round(num('snowMax', 20, 170)),
        clouds: bool('clouds'),
        cloudSpeed: num('cloudSpeed', 0, 3),
        mist: bool('mist'),
        artScale: num('artScale', 0.75, 1),
        aurora: bool('aurora'),
        banners: bool('banners'),
        sparks: bool('sparks'),
        smoke: bool('smoke'),
        lights: bool('lights'),
        cupboard: bool('cupboard'),
        cupRows: Math.round(num('cupRows', 1, CUP_ROWS_MAX)),
        cupAutoRows: bool('cupAutoRows'),
        cupRowH: num('cupRowH', CUP_ROWH_MIN, CUP_ROWH_MAX),
        cupScale: num('cupScale', 0.5, 1.5),
        cupX: num('cupX', -400, 400),
        cupY: num('cupY', -250, 100),
        cupFontScale: num('cupFontScale', 0.5, 2),
    }
}
