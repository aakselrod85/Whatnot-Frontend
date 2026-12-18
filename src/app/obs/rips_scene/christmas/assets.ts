// Art for the Christmas mode. All of it is cut to the scene only (the part above the board): the
// plates are 1080 x 498, exactly one stage px per image px at the canvas width, so OBS never
// rescales them. Rebuilt by the scripts noted in ./README.md when the art is replaced.

const BASE = '/images/rips_scene/christmas'

export const XM_ART = {w: 1080, h: 498} // the scene art's own size; the layer is drawn at box width

export const XM_ASSETS = {
    plateDay: `${BASE}/plate-day.webp`, // foreground + mountain, sky cut out to transparent
    plateNight: `${BASE}/plate-night.webp`, // same pixels and matte, night paint
    bgMask: `${BASE}/bg-mask.webp`, // sky + mountain, minus the cabinet: where front clouds may show
    mountainMask: `${BASE}/mountain-mask.webp`,
    cabinetMask: `${BASE}/cabinet-mask.webp`, // drawn again above the snow so flakes fall behind it
    sceneAlpha: `${BASE}/scene-alpha.png`, // tiny copy of the matte: "is the sun behind the scene?"
    lights: `${BASE}/lights.webp`,
    smoke: `${BASE}/smoke.webp`,
    bannerL: {day: `${BASE}/banner-L-day.webp`, night: `${BASE}/banner-L-night.webp`},
    bannerR: {day: `${BASE}/banner-R-day.webp`, night: `${BASE}/banner-R-night.webp`},
} as const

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
