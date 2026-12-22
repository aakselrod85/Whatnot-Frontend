// Art for the Christmas mode. All of it is cut to the scene only (the part above the board): the
// plates are 1080 x 498, exactly one stage px per image px at the canvas width, so OBS never
// rescales them. Rebuilt by the scripts noted in ./README.md when the art is replaced.

const BASE = '/images/rips_scene/christmas'

export const XM_ART = {w: 1080, h: 498} // the scene art's own size; the layer is drawn at box width

export const XM_ASSETS = {
    plateDay: `${BASE}/plate-day.webp`, // foreground + mountain, sky cut out to transparent; no cupboard (XM_CUP)
    plateNight: `${BASE}/plate-night.webp`, // same pixels and matte, night paint
    bgMask: `${BASE}/bg-mask.webp`, // sky + mountain (minus the furniture): where front clouds may show
    mountainMask: `${BASE}/mountain-mask.webp`,
    sceneAlpha: `${BASE}/scene-alpha.png`, // tiny copy of the matte: "is the sun behind the scene?"
    lights: `${BASE}/lights.webp`,
    smoke: `${BASE}/smoke.webp`,
    bannerL: {day: `${BASE}/banner-L-day.webp`, night: `${BASE}/banner-L-night.webp`},
    bannerR: {day: `${BASE}/banner-R-day.webp`, night: `${BASE}/banner-R-night.webp`},
} as const

// The price cupboard, a separate stack drawn over the plate (scripts/rips-tiles/christmas-cupboard):
// a top (crest, garland, first row's pillar capitals), a row of plaques repeated 1-4 times and a base
// (last row's pillar feet, counter, doors). All three are `w` wide with the same left edge. The top's
// last `rowH` px and the base's first `rowH` px are row slots with the plaques cut out, so they lay
// their pillars over the first and last row. At 3 rows, scale 1 and no nudge the stack sits exactly
// where the cupboard was painted: left edge `x`, bottom edge `bottom` (art px).
export const XM_CUP = {
    x: 400, w: 284, bottom: 476,
    topH: 124, rowH: 38, baseH: 166,
    top: {day: `${BASE}/cup-top-day.webp`, night: `${BASE}/cup-top-night.webp`},
    row: {day: `${BASE}/cup-row-day.webp`, night: `${BASE}/cup-row-night.webp`},
    base: {day: `${BASE}/cup-base-day.webp`, night: `${BASE}/cup-base-night.webp`},
    lights: `${BASE}/cup-lights.webp`, // the garland's bulbs, same box as the top
} as const

export type CupRect = {x: number; y: number; w: number; h: number} // art px

/** Where each piece of the cupboard goes, in art px: bottom-centre anchored, so more rows grow it
 *  upward and `scale` keeps its feet on the same spot. */
export function cupLayout(rows: number, scale: number, dx: number, dy: number) {
    const C = XM_CUP
    const cx = C.x + C.w / 2 + dx, by = C.bottom + dy, w = C.w * scale
    const at = (relY: number, h: number): CupRect => ({x: cx - w / 2, y: by + relY * scale, w, h: h * scale})
    const base = at(-C.baseH, C.baseH)
    const slots = Array.from({length: rows}, (_, k) => at(-C.baseH - C.rowH * (rows - 1 - k), C.rowH))
    const top = at(-C.baseH - C.rowH * (rows - 1) - (C.topH - C.rowH), C.topH)
    return {top, slots, base}
}

// Clouds: lifted out of the channel's own cloud paintings (TopCloudLayer1-4.png, MiddleCloud.png),
// levelled and turned white. Sizes are the files' own px.
export const XM_PUFFS = [
    {src: `${BASE}/cloud-1.webp`, w: 320, h: 92},
    {src: `${BASE}/cloud-2.webp`, w: 520, h: 93},
    {src: `${BASE}/cloud-3.webp`, w: 342, h: 121},
    {src: `${BASE}/cloud-4.webp`, w: 345, h: 105},
    {src: `${BASE}/cloud-5.webp`, w: 341, h: 121},
    {src: `${BASE}/cloud-6.webp`, w: 346, h: 106},
    {src: `${BASE}/cloud-7.webp`, w: 344, h: 128},
    {src: `${BASE}/cloud-8.webp`, w: 317, h: 104},
] as const
export const XM_BANK = {src: `${BASE}/cloud-bank.webp`, w: 1600, h: 193} // a long bank, soft underside and ends

// The travelling cloud tiles (scripts/rips-tiles/christmas-clouds/build.cjs): each in a white (day),
// warm (low sun) and night paint. `front` is the low bank that passes in front of the mountain.
export const XM_CLOUDS = {
    arts: ['bank-full', 'bank-brokenA', 'bank-brokenB', 'bank-fewA', 'bank-fewB', 'front'],
    bankW: 1600, bankH: 194, frontW: 1400, frontH: 230,
} as const
export const cloudSrc = (art: string, paint: 'white' | 'warm' | 'night') => `${BASE}/${art}-${paint}.webp`
