// Pure maths of the Christmas scene: the forecast, the sky colours and the light state for a
// moment of the day. No DOM, no clocks — ChristmasScene.tsx feeds it a time and paints the result,
// so everything here is the same on every machine for the same time.
//
// Time `T` is in DAYS since the Unix epoch divided by the day length (so the integer part is a day
// number and the fraction `d` is the time of day: 0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset).

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
export const smooth = (a: number, b: number, v: number) => {
    const k = clamp((v - a) / (b - a))
    return k * k * (3 - 2 * k)
}

export function rng(seed: number): () => number {
    let s = seed >>> 0
    return () => {
        s |= 0
        s = (s + 0x6d2b79f5) | 0
        let t = Math.imul(s ^ (s >>> 15), 1 | s)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

// ---- forecast: every day has a CHARACTER (clear, fair, cloudy, overcast or snowy) and six cloud-cover
// keys that wander gently around it, so there are sunny days and grey days rather than every day
// holding the whole range. The last key of a day eases into the next day's first through the night.
// Seeded by the day number alone, so a reloaded browser source lands in the same weather.
// Days are short on stream (minutes) and a cloud takes minutes to cross, so weather that changed
// several times a day could not be shown by clouds moving in and out; a day's weather can.
type DayData = {keys: number[]; wind: number}
const DAY_KINDS: Array<{p: number; base: number; spread: number}> = [
    {p: 0.3, base: 0.08, spread: 0.12}, // clear: a few small clouds, northern lights at night
    {p: 0.24, base: 0.3, spread: 0.16}, // fair: broken cloud drifting through, sun in and out
    {p: 0.2, base: 0.5, spread: 0.16}, // cloudy: more cloud than sky, flurries now and then
    {p: 0.13, base: 0.72, spread: 0.12}, // overcast: grey and low, light snow
    {p: 0.13, base: 0.9, spread: 0.08}, // snowy: full cover, snowing
]
const dayCache = new Map<number, DayData>()
function dayData(n: number): DayData {
    const hit = dayCache.get(n)
    if (hit) return hit
    const r = rng(n * 7919 + 20261224)
    let x = r(), kind = DAY_KINDS[0]
    for (const k of DAY_KINDS) { kind = k; if ((x -= k.p) < 0) break }
    const keys = Array.from({length: 6}, () => clamp(kind.base + (r() * 2 - 1) * kind.spread, 0.02, 0.98))
    const d = {keys, wind: 0.85 + r() * 0.5}
    if (dayCache.size > 16) dayCache.clear() // a stream crosses a handful of days at most; never grows
    dayCache.set(n, d)
    return d
}
export const windAt = (T: number) => dayData(Math.floor(T)).wind

export function coverAt(T: number): number {
    const n = Math.floor(T)
    const f = (T - n) * 6
    const i = Math.min(5, Math.floor(f))
    const k = f - i
    const a = dayData(n).keys[i]
    const b = i < 5 ? dayData(n).keys[i + 1] : dayData(n + 1).keys[0]
    return lerp(a, b, (1 - Math.cos(Math.PI * k)) / 2)
}

/** Strength of the northern lights: a bump around the clearest night spell of each nearby day. */
export function auroraAt(T: number): number {
    let v = 0
    for (const n of [Math.floor(T) - 1, Math.floor(T), Math.floor(T) + 1]) {
        const k = dayData(n).keys
        const cand = [[0, k[0]], [1, k[1]], [5, k[5]]].sort((p, q) => p[1] - q[1])[0]
        v = Math.max(v, Math.exp(-(((T - n - cand[0] / 6) / 0.06) ** 2)) * (1 - cand[1]))
    }
    return v
}

export const snowOf = (cover: number) => smooth(0.26, 0.58, cover)

// ---- sky colour keys: [time of day, top, middle, horizon]
type RGB = [number, number, number]
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const SKY: Array<[number, RGB, RGB, RGB]> = (
    [
        [0.0, '#030716', '#081a3c', '#10305e'], [0.2, '#070c26', '#141f50', '#2c3470'],
        [0.25, '#25315f', '#8a6a94', '#ffc9a0'], [0.31, '#2f6fc4', '#7fb3e8', '#ffe2c2'],
        [0.4, '#2a77d0', '#62a8e8', '#b5dcf7'], [0.5, '#3f8fdf', '#84bff0', '#cfe8fa'],
        [0.63, '#3482d8', '#78b6ec', '#c6e2f8'], [0.71, '#3a5fae', '#8f8fc0', '#ffd08a'],
        [0.76, '#2a2f6e', '#a85a7a', '#f08a55'], [0.81, '#11183f', '#3c3274', '#8a4a70'],
        [0.87, '#060b22', '#101c48', '#1c3266'], [1.0, '#030716', '#081a3c', '#10305e'],
    ] as Array<[number, string, string, string]>
).map((k) => [k[0], hex(k[1]), hex(k[2]), hex(k[3])])
const GREY_DAY: RGB[] = [hex('#8894aa'), hex('#aab5c7'), hex('#cfd7e2')]
const GREY_NIGHT: RGB[] = [hex('#0b1124'), hex('#161f38'), hex('#27324e')]
const mix3 = (a: RGB, b: RGB, k: number): RGB => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
export const css = (c: RGB) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`

function skyAt(d: number, cover: number, n: number): RGB[] {
    let i = 0
    while (i < SKY.length - 2 && d >= SKY[i + 1][0]) i++
    const a = SKY[i]
    const b = SKY[i + 1]
    const k = clamp((d - a[0]) / (b[0] - a[0]))
    const g = Math.pow(cover, 1.4) * 0.92
    return ([1, 2, 3] as const).map((j) => mix3(mix3(a[j], b[j], k), mix3(GREY_DAY[j - 1], GREY_NIGHT[j - 1], n), g))
}

// ---- sun and moon. Positions are in "u": hundredths of the scene's width, measured from the
// art's top-left corner (the art is 100 u wide and 46.1 u tall).
export type Body = {x: number; y: number}
export type Bodies = {d: number; ps: number; pm: number; sun: Body; moon: Body}
export function bodies(T: number): Bodies {
    const d = T - Math.floor(T)
    const ps = (d - 0.25) / 0.5
    const pm = ((d - 0.75 + 1) % 1) / 0.5
    const arc = (p: number): Body => ({x: 6 + 88 * p, y: 24 - 22.6 * Math.sin(Math.PI * clamp(p, -0.1, 1.1))})
    return {d, ps, pm, sun: arc(ps), moon: arc(pm)}
}

/** What stands in front of the sun and moon, each 0..1: `sc`/`mc` cloud, `ss`/`ms` the scene art. */
export type Occlusion = {sc: number; ss: number; mc: number; ms: number}

export type LightState = ReturnType<typeof stateAt>

/** Everything the painter needs for one moment. `cover` is the cloud cover in force (forecast or
 *  pinned), `aurora` the forecast's northern-lights strength, `O` the smoothed occlusion. */
export function stateAt(B: Bodies, cover: number, aurora: number, O: Occlusion) {
    const {d, ps, pm, sun, moon} = B
    const alt = Math.sin(2 * Math.PI * (d - 0.25))
    const n = smooth(0.2, -0.24, alt)
    const dayness = 1 - n
    const low = Math.exp(-(((alt - 0.1) / 0.24) ** 2)) // 1 around sunrise and sunset
    const sunUp = smooth(-0.08, 0, ps) * smooth(1.08, 1, ps)
    const moonUp = smooth(-0.08, 0, pm) * smooth(1.08, 1, pm)
    const sunH = smooth(0, 0.2, Math.sin(Math.PI * clamp(ps)))
    const moonH = smooth(0, 0.2, Math.sin(Math.PI * clamp(pm)))
    // How much each body lights the scene. Both fall to zero at the horizon, so nothing jumps when
    // the sun hands over to the moon.
    const ws = dayness * sunUp * sunH
    const wm = n * moonUp * moonH
    const openS = (1 - O.sc) * (1 - O.ss)
    const openM = (1 - O.mc) * (1 - O.ms)
    const sunOpen = ws * openS
    const moonOpen = wm * openM
    const sunRules = ws * (1 - O.ss)
    const cloudy = clamp(lerp(cover, 0.3 * cover + 0.8 * O.sc, sunRules))
    const clear = 1 - cloudy
    const day = ws >= wm
    const light = day ? sun : moon
    const fire = d < 0.266 || d > 0.734
    const sunC = low > 0.4 ? '255,190,120' : '255,244,214'
    const hz = smooth(0.5, 0.02, alt)
    const sc = mix3(mix3([255, 246, 214], [255, 190, 100], smooth(0, 0.6, hz)), [255, 122, 66], smooth(0.6, 1, hz))
    const scs = `${sc[0] | 0} ${sc[1] | 0} ${sc[2] | 0}`
    const oc = day ? O.sc : O.mc
    const behind = day ? O.ss : O.ms
    return {
        d, n, low, cover, cloudy,
        sky: skyAt(d, cloudy, n),
        stars: n * (1 - 0.4 * cover),
        aurora: n * Math.pow(1 - cover, 1.5) * (0.3 + 0.7 * aurora),
        fire,
        wisp: smooth(0.2685, 0.271, d) * (1 - smooth(0.283, 0.3, d)) * 0.85,
        campSmoke: smooth(0.269, 0.275, d) * (1 - smooth(0.722, 0.732, d)) * (0.88 + 0.12 * (1 - smooth(0.28, 0.33, d))),
        sun, moon, light,
        sunVis: sunUp,
        moonVis: moonUp * smooth(0.25, 0.7, n + 0.2),
        open: sunUp * openS,
        sunCol: scs,
        sunScale: 1 + 0.35 * hz,
        rays: sunUp * openS * (1 - 0.4 * hz),
        glowCol: day ? scs : '170 200 255',
        cglow: (day ? ws : wm * 0.26) * (1 - 0.75 * behind) * (0.14 + 1.0 * oc * (1 - oc) + 0.13 * oc),
        mLit: day ? css(mix3([255, 255, 255], [255, 178, 150], low * 0.9)) : '#ffffff',
        mFar: day ? css(mix3([150, 166, 205], [120, 118, 170], low)) : '#7c8cc0',
        mlight: day ? sunOpen * (0.55 + 0.35 * low) : moonOpen * 0.14,
        haze: 0.18 + 0.24 * cloudy + 0.12 * low,
        sunLight: sunOpen * 0.95,
        shade: ws * (0.18 + 0.42 * openS) + n * 0.15,
        moonLight: moonOpen * 0.34,
        warm: low * 0.6 * (0.4 + 0.6 * clear),
        warmCol: d < 0.5 ? '#ff8f9c' : '#ff9a3c',
        grey: cloudy * 0.85 * (1 - n * 0.6),
        bloom: day ? sunOpen * (0.42 + 0.3 * low) : moonOpen * 0.06,
        bloomBg: day
            ? `radial-gradient(circle,rgba(${sunC},.95) 0,rgba(${sunC},.38) 28%,rgba(${sunC},0) 62%)`
            : 'radial-gradient(circle,rgba(150,185,255,.7) 0,rgba(150,185,255,.25) 30%,rgba(150,185,255,0) 62%)',
        glint: day ? sunOpen * (0.3 + 0.5 * low) : moonOpen * 0.2,
        glintBg: day
            ? `radial-gradient(ellipse,rgba(${sunC},.95) 0,rgba(${sunC},0) 70%)`
            : 'radial-gradient(ellipse,rgba(200,220,255,.9) 0,rgba(200,220,255,0) 70%)',
        glow: clamp(0.12 + 0.88 * n + cloudy * 0.3),
    }
}
