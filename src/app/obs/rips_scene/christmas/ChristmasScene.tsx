'use client'

// Christmas ("North Pole") mode of the `ripsScene` element. Drawn INSTEAD of RipsScene when the
// element's theme is 'christmas' (RipsSceneElement.tsx); the Olympus scene's code path is not
// touched by anything in this folder.
//
// Geometry: the scenery ("art") is drawn at `recipe.artScale` of the box width, centred and sitting
// on the box's bottom edge. Everything above it is sky — the sky layers fill the whole box, so a
// smaller art scale or a taller box simply shows more sky at the top (where Whatnot's own header
// covers the stream). The side margins left by a scale below 1 are mirrored copies of the plate's
// edges (`.xm-edge`); tall phones crop those columns off.
//
// How it is built, back to front:
//   whole box: sky gradient, stars; at art coordinates: northern lights, sun, moon, and the
//   clouds cut from the channel's own cloud paintings, drifting across the whole width
//   the mirrored edge strips, then the scene art: one day plate with the night plate cross-faded over it (`--n`)
//   banners (canvas cloth sway), candle and campfire flames (one video drawn to three canvases)
//   low cloud across the mountain, smoke, sparks; snow over the whole box
//   light: sun / moon pools, shade, warm and grey washes, Christmas lights, fire glows
//
// What moves every frame is compositor-only (`transform` / `opacity` keyframes) plus three small
// canvases. Everything about the LIGHT is set from one function of the clock a few times a second
// (engine.ts), from the wall clock — a reloaded browser source lands on the same moment.

import {useEffect, useMemo, useRef, useState} from 'react'
import type {CSSProperties} from 'react'
import {RIPS_VIDEOS} from '../assets'
import {XM_ART, XM_ASSETS, XM_CLOUDS, XM_CUP, cloudSrc} from './assets'
import {composeCupboard, CUP_PLAQUE, CUP_ROWS_MAX, type CupImages, type CupPicture} from './cupboard'
import {auroraAt, bodies, clamp, coverAt, css, rng, smooth, snowOf, stateAt, windAt, type Occlusion} from './engine'
import type {ChristmasRecipe} from './recipe'
import './ChristmasScene.css'

const STAGE_W = 1080

export type ChristmasDebug = {
    /** Replaces the wall clock: returns the time in DAYS (integer part = day number). */
    clock?: () => number
    /** How many real seconds one day of `clock` takes (the preview plays a day in minutes). Clouds use
     *  it to drift at their real pace whatever the day length. */
    daySeconds?: () => number
    /** Called a few times a second with what the scene is showing (for the test page's readout). */
    onState?: (s: {d: number; cover: number; n: number; fire: boolean; flakes: number}) => void
}

export type CupPrice = {id: string | number; label: string; count: number}
type Props = {w: number; h: number; recipe: ChristmasRecipe; prices?: CupPrice[]; debug?: ChristmasDebug}

// ---- Clouds: the prototype's travelling banks. Each ring is a row of tiles on a huge circle; one tile
// per slot, each slot one linear rotation from off the box's right edge to off its left edge, looping.
// A tile gets its picture (or none) for its next pass while it is off-screen, from the forecast for
// the moment it will be mid-screen, so weather arrives and leaves as clouds MOVING in and out, never
// fading. Units are art units (1 = 1% of the art's width); `y` is measured from the art's top.
//   w tile width, R circle radius, arch: centre below (clouds ride over the top) else above (a bowl),
//   y top (arch) or bottom (bowl) at mid-screen, v speed (units/s at cloudSpeed 0.7), jit vertical
//   scatter, op opacity, front: in front of the mountain (behind the furniture), pick: cover -> tile
type CloudKind = 'full' | 'broken' | 'few' | 'front' | null
type Ring = {w: number; R: number; arch: boolean; y: number; v: number; jit: number; op: number; front: boolean; pick: (c: number, h: number) => CloudKind}
const RINGS: Ring[] = [
    {w: 64, R: 260, arch: true, y: 1, v: 0.8, jit: 3.5, op: 0.95, front: false, pick: (c, h) => (c < 0.18 ? (h < 0.5 ? null : 'few') : c < 0.45 ? 'few' : c < 0.82 ? 'broken' : 'full')},
    {w: 140, R: 380, arch: true, y: -3.5, v: 1.05, jit: 2, op: 1, front: false, pick: (c) => (c < 0.62 ? null : c < 0.76 ? 'broken' : 'full')},
    {w: 110, R: 300, arch: false, y: 21.5, v: 1.35, jit: -5, op: 1, front: false, pick: (c, h) => (c < 0.14 ? (h < 0.4 ? null : 'few') : c < 0.32 ? 'few' : c < 0.58 ? 'broken' : 'full')},
    {w: 130, R: 420, arch: true, y: 8.5, v: 1.7, jit: 1, op: 1, front: false, pick: (c) => (c < 0.5 ? null : c < 0.66 ? 'broken' : 'full')},
    {w: 78, R: 520, arch: true, y: 8.8, v: 2.0, jit: 1.2, op: 1, front: true, pick: (c, h) => (c < 0.2 ? (h < 0.6 ? null : 'front') : 'front')},
    {w: 120, R: 280, arch: false, y: 17, v: 2.4, jit: -3, op: 1, front: true, pick: (c) => (c < 0.6 ? null : c < 0.8 ? 'few' : 'broken')},
]
const CLOUD_ASPECT = {bank: XM_CLOUDS.bankH / XM_CLOUDS.bankW, front: XM_CLOUDS.frontH / XM_CLOUDS.frontW}
const CLOUD_PAINTS = ['night', 'white', 'warm'] as const // img order in a tile: night sizes it, the others overlay
type RingGeo = Ring & {K: number; A: number; D: number; py: number}
/** Slots per ring, sweep and pass time for a box `halfW` art units either side of the art's centre. */
function ringGeometry(halfW: number): RingGeo[] {
    return RINGS.map((r) => {
        const step = (r.w * 0.94) / r.R, need = (halfW + r.w / 2 + 8) / r.R
        const K = Math.ceil((2 * need) / step), A = (K * step) / 2
        return {...r, K, A, D: (2 * A * r.R) / r.v, py: r.arch ? r.y + r.R : r.y - r.R}
    })
}

// Sparks: [x0, x1, y1 (hundredths of the width), seconds, delay]
const SPARKS: Array<[number, number, number, number, number]> = [
    [-0.84, -2.73, -7.18, 1.72, -0.19], [-0.31, 1.02, -9.4, 2.57, -0.64], [0.12, -1.93, -5.95, 1.65, -0.62],
    [1.37, 0.61, -9.44, 2.62, -0.56], [-0.61, -0.32, -9.03, 2.7, -2.55], [-1.32, -0.41, -8.69, 2.21, -0.52],
    [-0.08, -2.79, -10.14, 2.71, -1.59], [-0.64, 0.98, -8.15, 2.74, -2.46], [0.03, -1.3, -8.29, 2.1, -0.47],
    [-0.62, 0.54, -5.24, 1.56, -1.82],
]

const HOLD_D = {noon: 0.5, dusk: 0.762, night: 0.0} as const
const PINNED_COVER = {clear: 0.08, cloudy: 0.3, snow: 0.8} as const

type Vars = CSSProperties & Record<`--${string}`, string | number>

// ---- drawn once per page: the star fields and four snowflake patterns
let starCache: [string, string] | null = null
function starFields(): [string, string] {
    if (starCache) return starCache
    const g0 = rng(20261224)
    const mk = () => {
        const c = document.createElement('canvas')
        c.width = 1080
        c.height = 316
        const g = c.getContext('2d')!
        g.scale(1080 / 1024, 1080 / 1024)
        return [c, g] as const
    }
    const [a, ga] = mk()
    const [b, gb] = mk()
    for (let i = 0; i < 150; i++) {
        const x = g0() * 1024, y = g0() * g0() * 290, r = 0.35 + g0() * 0.55
        ga.globalAlpha = 0.18 + g0() * 0.4
        ga.fillStyle = g0() < 0.25 ? '#ffe9c4' : '#dbe8ff'
        ga.beginPath(); ga.arc(x, y, r, 0, 6.3); ga.fill()
    }
    for (let i = 0; i < 10; i++) {
        const x = 30 + g0() * 964, y = 8 + g0() * 150, r = 1 + g0() * 0.8, L = 5 + g0() * 6
        const hal = gb.createRadialGradient(x, y, 0, x, y, r * 5)
        hal.addColorStop(0, 'rgba(210,228,255,.55)'); hal.addColorStop(1, 'rgba(210,228,255,0)')
        gb.fillStyle = hal; gb.beginPath(); gb.arc(x, y, r * 5, 0, 6.3); gb.fill()
        gb.strokeStyle = 'rgba(255,255,255,.75)'; gb.lineWidth = 0.7
        gb.beginPath(); gb.moveTo(x - L, y); gb.lineTo(x + L, y); gb.moveTo(x, y - L); gb.lineTo(x, y + L); gb.stroke()
        gb.fillStyle = '#fff'; gb.beginPath(); gb.arc(x, y, r, 0, 6.3); gb.fill()
    }
    starCache = [a.toDataURL(), b.toDataURL()]
    return starCache
}

let flakeCache: HTMLCanvasElement[] | null = null
function flakeArt(): HTMLCanvasElement[] {
    if (flakeCache) return flakeCache
    flakeCache = [0, 1, 2, 3].map((kind) => {
        const c = document.createElement('canvas')
        c.width = c.height = 72
        const g = c.getContext('2d')!
        g.translate(36, 36); g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = 3.4
        g.shadowColor = 'rgba(150,200,255,.95)'; g.shadowBlur = 4
        const twigs = [[[12, 8], [21, 7]], [[10, 6], [17, 9], [25, 5]], [[19, 10]], [[9, 5], [15, 7], [22, 9]]][kind]
        for (let i = 0; i < 6; i++) {
            g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, kind === 2 ? -8 : 0); g.lineTo(0, -31)
            for (const [d, l] of twigs) {
                g.moveTo(0, -d); g.lineTo(l * 0.62, -d - l * 0.78); g.moveTo(0, -d); g.lineTo(-l * 0.62, -d - l * 0.78)
            }
            if (kind === 2 || kind === 3) { g.moveTo(0, -9); g.lineTo(9 * 0.866, -4.5) }
            g.stroke()
        }
        return c
    })
    return flakeCache
}

type Flake = {x: number; y: number; cls: number; size: number; art: number; ph: number; spin: number}

function loadImage(src: string): HTMLImageElement {
    const im = new Image()
    im.src = src
    return im
}

export function ChristmasScene({w, h, recipe, prices, debug}: Props) {
    const rootRef = useRef<HTMLDivElement>(null)
    const debugRef = useRef(debug)
    debugRef.current = debug

    // `aw` x `artH` is the scenery's box, at (ax, ay) inside the w x h box. `s` and `u` are ART units:
    // every position in this file is in them, so the art keeps its own coordinates at any scale.
    const aw = w * recipe.artScale
    const s = aw / STAGE_W
    const u = aw / 100
    const artH = (aw * XM_ART.h) / XM_ART.w
    const ax = (w - aw) / 2
    // Bottom-anchored: a box shorter than the art gives a negative `ay`, so the sky is what gets cut
    // off at the top and the ground always shows.
    const ay = h - artH
    const skyH = ay + artH * 0.583 // the sky gradient's height: down to the art's horizon
    const calm = recipe.calm
    // cloud speed: 0.7 is the prototype's pace; calm mode halves it
    const cloudK = (recipe.cloudSpeed / 0.7) * (calm ? 0.5 : 1)
    const rings = useMemo(() => ringGeometry(50 / recipe.artScale), [recipe.artScale])
    const showSnow = recipe.snow && !calm

    // the cupboard picture: the ready-made file at the painted row height; otherwise the pieces, loaded
    // once, put together again when rows or row height change
    // rows: one per price when the recipe follows the price list, else the recipe's own count
    const cupRows = recipe.cupAutoRows && prices?.length ? clamp(prices.length, 1, CUP_ROWS_MAX) : recipe.cupRows
    const [cupPic, setCupPic] = useState<CupPicture | null>(null)
    const cupImgs = useRef<Promise<CupImages> | null>(null)
    useEffect(() => {
        if (!recipe.cupboard) return
        // the painted row height: the ready-made files, nothing to build
        if (Math.round(XM_CUP.rowH * recipe.cupRowH) === XM_CUP.rowH && cupRows <= XM_CUP.baked.length) { setCupPic(XM_CUP.baked[cupRows - 1]); return }
        let live = true
        const ld = (src: string) => new Promise<HTMLImageElement>((ok, fail) => {
            const im = new Image()
            im.onload = () => ok(im)
            im.onerror = fail
            im.src = src
        })
        const pair = (p: {day: string; night: string}) => Promise.all([ld(p.day), ld(p.night)]).then(([day, night]) => ({day, night}))
        cupImgs.current ??= Promise.all([pair(XM_CUP.top), pair(XM_CUP.row), pair(XM_CUP.base), ld(XM_CUP.lights)])
            .then(([top, row, base, lights]) => ({top, row, base, lights}))
        cupImgs.current
            .then((im) => { if (live) setCupPic(composeCupboard(im, cupRows, recipe.cupRowH)) })
            .catch(() => { cupImgs.current = null }) // try again on the next change
        return () => { live = false }
    }, [recipe.cupboard, cupRows, recipe.cupRowH])
    const showSparks = recipe.sparks && !calm
    const swayBanners = recipe.banners && !calm

    useEffect(() => {
        const root = rootRef.current
        if (!root) return
        const q = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T
        const all = <T extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll(sel)) as T[]
        const art = q<HTMLDivElement>('.xm-art')
        const [starsA, starsB] = starFields()
        q('.xm-stars').style.backgroundImage = `url(${starsA})`
        q('.xm-stars2 i').style.backgroundImage = `url(${starsB})`

        const el = {
            sky: q('.xm-sky'), stars: q('.xm-stars'), stars2: q('.xm-stars2'), xstar: q('.xm-xstar'), aurora: q('.xm-aurora'),
            sun: q('.xm-sunw'), moon: q('.xm-moonw'), cglow: q('.xm-cglow'), mlight: q('.xm-mlight'), haze: q('.xm-haze'),
            bloom: q('.xm-bloom'), glint: q('.xm-glint'), camp: q('.xm-smoke.xm-camp'),
            clouds: all('.xm-clouds'),
        }
        const lit = {
            sunl: all('.xm-sunl'), sunlI: all('.xm-sunl>i'), shade: all('.xm-shade'), shadeI: all('.xm-shade>i'),
            moonl: all('.xm-moonl'), moonlI: all('.xm-moonl>i'), warm: all('.xm-tint.xm-warm'), grey: all('.xm-tint.xm-grey'),
        }
        const glows = all('.xm-glow')
        const wisps = all('.xm-smoke.xm-wisp')
        const fws = all('.xm-fw')
        const flameCv = all<HTMLCanvasElement>('.xm-flame canvas').map((c) => ({c, g: c.getContext('2d')}))
        const video = q<HTMLVideoElement>('.xm-firevid')
        const snowCv = q<HTMLCanvasElement>('canvas.xm-snowc')
        const snowCtx = snowCv.getContext('2d')
        const banners = all<HTMLCanvasElement>('canvas.xm-banner').map((c, i) => ({
            c, g: c.getContext('2d'),
            day: loadImage(i ? XM_ASSETS.bannerR.day : XM_ASSETS.bannerL.day),
            night: loadImage(i ? XM_ASSETS.bannerR.night : XM_ASSETS.bannerL.night),
            ph: i * 2.1,
        }))
        const FL = flakeArt()

        // The scene's matte, small: is the sun or moon behind the mountain / the furniture?
        let matte: {data: Uint8ClampedArray; w: number; h: number} | null = null
        const matteImg = loadImage(XM_ASSETS.sceneAlpha)
        matteImg.onload = () => {
            const c = document.createElement('canvas')
            c.width = matteImg.naturalWidth; c.height = matteImg.naturalHeight
            const g = c.getContext('2d', {willReadFrequently: true})
            if (!g) return
            g.drawImage(matteImg, 0, 0)
            try { matte = {data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height} } catch { matte = null }
        }
        const artHu = (XM_ART.h / XM_ART.w) * 100
        const behindScene = (x: number, y: number): number => {
            if (!matte) return y > 21 ? 1 : 0
            let t = 0
            for (const [ox, oy] of [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) {
                const px = clamp(Math.round(((x + ox) / 100) * matte.w), 0, matte.w - 1)
                const py = clamp(Math.round(((y + oy) / artHu) * matte.h), 0, matte.h - 1)
                t += matte.data[(py * matte.w + px) * 4] / 255 / 5
            }
            return t
        }

        video.muted = true
        const play = () => { const p = video.play(); if (p) p.catch(() => {}) }
        play()

        const wallClock = () => Date.now() / 1000 / (recipe.dayMinutes * 60) + recipe.dayOffset
        const lightEvery = clamp((recipe.dayMinutes * 60 * 1000) / 4000, 33, 250)
        const O: Occlusion = {sc: 0, ss: 0, mc: 0, ms: 0}
        let snap = true
        let flakes: Flake[] = []
        let fxLit: boolean | null = null
        let fxD = -1
        let fireDrawUntil = 0
        let last = performance.now(), lastLight = -1e9, lastSnow = 0, lastBanner = 0, lastFire = 0
        let cover = 0, night = 0
        // Set by the light tick, read every frame: the sun's size and whether the sun or the moon is the light.
        let sunScale = 1, lightIsSun = true
        let raf = 0
        const px = (v: number) => `${(v * u).toFixed(2)}px`

        const drawBanner = (b: (typeof banners)[number], n: number, now: number) => {
            const g = b.g
            if (!g || !b.day.complete || !b.day.naturalWidth) return false
            const dpr = Math.min(2, window.devicePixelRatio || 1)
            const cw = Math.round(b.c.clientWidth * dpr), ch = Math.round(b.c.clientHeight * dpr)
            if (!cw || !ch) return false
            if (b.c.width !== cw || b.c.height !== ch) { b.c.width = cw; b.c.height = ch }
            const sw = b.day.naturalWidth, sh = b.day.naturalHeight, N = 62
            const th = swayBanners ? (now / 1000) * ((2 * Math.PI) / 6) + b.ph : b.ph, amp = swayBanners ? cw * 0.03 : 0
            const shift = (y: number) => amp * Math.pow(y, 1.35) * (0.55 * Math.sin(th + 0.4) + 0.32 * Math.sin(2 * th - y * 7.5) + 0.13 * Math.sin(3 * th - y * 13 + 1.7))
            g.globalCompositeOperation = 'source-over'
            g.clearRect(0, 0, cw, ch)
            for (let i = 0; i < N; i++) {
                const y0 = Math.round((i / N) * ch), y1 = Math.round(((i + 1) / N) * ch), dx = shift((i + 0.5) / N), sy = (i / N) * sh, shh = sh / N
                g.globalAlpha = 1
                g.drawImage(b.day, 0, sy, sw, shh, dx, y0, cw, y1 - y0)
                if (n > 0.01 && b.night.complete && b.night.naturalWidth) { g.globalAlpha = n; g.drawImage(b.night, 0, sy, sw, shh, dx, y0, cw, y1 - y0) }
            }
            g.globalAlpha = 1
            if (!amp) return true
            g.globalCompositeOperation = 'source-atop'
            for (let i = 4; i < N; i += 2) {
                const sl = ((shift((i + 2) / N) - shift(i / N)) / amp) * 2.2, a = Math.max(-0.13, Math.min(0.13, sl))
                g.fillStyle = a > 0 ? `rgba(255,236,200,${a.toFixed(3)})` : `rgba(20,4,10,${(-a).toFixed(3)})`
                const y0 = Math.round((i / N) * ch), y1 = Math.round(((i + 2) / N) * ch)
                g.fillRect(0, y0, cw, y1 - y0)
            }
            return true
        }
        let stillBannerN = -1

        const stepSnow = (dt: number, T: number) => {
            const sn = showSnow ? snowOf(cover) : 0, wind = windAt(T), cap = recipe.snowMax
            let births = sn * 30 * dt * (cap / 170)
            while (births > 0 && flakes.length < cap) {
                if (Math.random() < births) {
                    const k = Math.random(), cls = k < 0.4 ? 0 : k < 0.82 ? 1 : 2
                    flakes.push({x: Math.random() * 1.3, y: -0.04, cls, size: [2 + Math.random(), 7 + Math.random() * 4, 13 + Math.random() * 7][cls], art: Math.floor(Math.random() * 4), ph: Math.random() * 6.28, spin: (Math.random() - 0.5) * 1.6})
                }
                births--
            }
            for (const f of flakes) { const v = [0.075, 0.11, 0.16][f.cls]; f.y += v * dt; f.x -= v * 0.42 * wind * dt; f.ph += dt * 1.5 }
            flakes = flakes.filter((f) => f.y < 1.05 && f.x > -0.06)
        }
        let snowDirty = false
        const drawSnow = () => {
            const g = snowCtx
            if (!g) return
            const dpr = Math.min(2, window.devicePixelRatio || 1)
            const cw = Math.round(snowCv.clientWidth * dpr), ch = Math.round(snowCv.clientHeight * dpr)
            if (snowCv.width !== cw || snowCv.height !== ch) { snowCv.width = cw; snowCv.height = ch }
            if (!flakes.length && !snowDirty) return
            g.setTransform(1, 0, 0, 1, 0, 0)
            g.clearRect(0, 0, cw, ch)
            snowDirty = flakes.length > 0
            const k = cw / 1024
            g.fillStyle = '#fff'
            for (const f of flakes) {
                const fx = (f.x + Math.sin(f.ph) * 0.007) * cw, fy = f.y * ch, sz = f.size * k
                g.globalAlpha = f.cls === 2 ? 0.82 : 0.92
                if (f.cls === 0 || sz < 4.5) { g.beginPath(); g.arc(fx, fy, Math.max(0.7, f.cls ? sz * 0.3 : sz * 0.5), 0, 6.283); g.fill() }
                else { g.setTransform(1, 0, 0, 1, fx, fy); g.rotate(f.ph * f.spin); g.drawImage(FL[f.art], -sz / 2, -sz / 2, sz, sz); g.setTransform(1, 0, 0, 1, 0, 0) }
            }
        }

        const drawFire = () => {
            if (video.readyState < 2) return
            const dpr = Math.min(2, window.devicePixelRatio || 1)
            for (const f of flameCv) {
                if (!f.g) continue
                const cw = Math.max(1, Math.round(f.c.clientWidth * dpr)), ch = Math.max(1, Math.round(f.c.clientHeight * dpr))
                if (f.c.width !== cw || f.c.height !== ch) { f.c.width = cw; f.c.height = ch }
                f.g.clearRect(0, 0, cw, ch)
                f.g.drawImage(video, 0, 0, cw, ch)
            }
        }

        // ---- travelling clouds (see RINGS). Cloud time `tc` is clock seconds times the cloud speed, so the
        // clouds follow the clock (a scrubbed or paused preview clock moves or stops them too).
        // seconds per day of the clock driving the scene: the wall clock's day, or the preview's
        const daySec = () => debugRef.current?.daySeconds?.() ?? recipe.dayMinutes * 60
        const tcOf = (T: number) => T * daySec() * cloudK
        const coverFor = (T: number) => (recipe.weather === 'auto' ? coverAt(T) : PINNED_COVER[recipe.weather])
        const seed = Math.floor(recipe.dayOffset * 1000) + 7
        type Tile = {kind: CloudKind; art: string; flip: boolean; hgt: number; top: number}
        const tileCache = new Map<string, Tile>()
        const tileInfo = (ri: number, lap: number, j: number): Tile => {
            const key = `${ri}:${lap}:${j}`
            const hit = tileCache.get(key)
            if (hit) return hit
            const r = rings[ri]
            const c = cloudK > 0 ? coverFor(((lap + 0.5 - j / r.K) * r.D) / cloudK / daySec()) : coverFor(0)
            const g = rng(seed * 7 + ri * 1013 + lap * 131 + j * 17 + 5), h1 = g(), h2 = g(), h3 = g()
            const kind = r.pick(c, h1)
            const art = kind === 'full' ? 'bank-full' : kind === 'front' ? 'front' : kind ? `bank-${kind}${h2 < 0.5 ? 'A' : 'B'}` : ''
            const hgt = r.w * (kind === 'front' ? CLOUD_ASPECT.front : CLOUD_ASPECT.bank), jit = kind === 'full' ? 0 : r.jit * h2
            const t: Tile = {kind, art, flip: h3 < 0.5, hgt, top: r.arch ? -r.R + jit : r.R - hgt + jit}
            if (tileCache.size > 4000) tileCache.clear()
            tileCache.set(key, t)
            return t
        }
        const slotAt = (ri: number, j: number, tc: number) => {
            const r = rings[ri], g = tc / r.D + j / r.K, lap = Math.floor(g), f = g - lap
            return {lap, f, a: r.arch ? r.A - 2 * r.A * f : -r.A + 2 * r.A * f}
        }
        // every picture loaded once up front, so a swap never shows an empty tile
        const cloudImgs = new Map<string, HTMLImageElement>()
        for (const art of XM_CLOUDS.arts) for (const p of CLOUD_PAINTS) cloudImgs.set(`${art}-${p}`, loadImage(cloudSrc(art, p)))
        // coarse alpha maps of the tiles: is a cloud in front of the sun or moon?
        const AW = 96, AH = 12
        const amap = new Map<string, Float32Array>()
        for (const art of XM_CLOUDS.arts) {
            const im = cloudImgs.get(`${art}-white`)!
            const read = () => {
                try {
                    const c = document.createElement('canvas'); c.width = AW; c.height = AH
                    const g = c.getContext('2d', {willReadFrequently: true}); if (!g) return
                    g.drawImage(im, 0, 0, AW, AH)
                    const d = g.getImageData(0, 0, AW, AH).data, a = new Float32Array(AW * AH)
                    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255
                    amap.set(art, a)
                } catch { /* tainted canvas: fall back to a guess */ }
            }
            if (im.complete && im.naturalWidth) read(); else im.onload = read
        }
        const cloudOcclusion = (x: number, y: number, tc: number) => {
            let open = 1
            rings.forEach((r, ri) => {
                for (let j = 0; j < r.K; j++) {
                    const sl = slotAt(ri, j, tc), t = tileInfo(ri, sl.lap, j)
                    if (!t.kind) continue
                    const vx = x - 50, vy = y - r.py, ca = Math.cos(sl.a), sa = Math.sin(sl.a)
                    const lx = vx * ca + vy * sa, ly = -vx * sa + vy * ca
                    let uu = (lx + r.w / 2) / r.w
                    const vv = (ly - t.top) / t.hgt
                    if (uu < 0 || uu >= 1 || vv < 0 || vv >= 1) continue
                    if (t.flip) uu = 1 - uu
                    const m = amap.get(t.art)
                    const al = m ? m[Math.min(AH - 1, Math.floor(vv * AH)) * AW + Math.min(AW - 1, Math.floor(uu * AW))] : 0.5
                    open *= 1 - al * r.op
                }
            })
            return 1 - open
        }
        // the slots: one rotation animation each, kept in step with the clock
        const slots = all('.xm-sl').map((e) => {
            const ri = Number(e.dataset.r), j = Number(e.dataset.j), r = rings[ri]
            const from = r.arch ? r.A : -r.A
            const anim = cloudK > 0
                ? e.animate([{transform: `rotate(${from}rad)`}, {transform: `rotate(${-from}rad)`}], {duration: r.D * 1000, iterations: Infinity})
                : null
            return {e, ri, j, r, anim, tl: e.firstElementChild as HTMLElement, imgs: Array.from(e.querySelectorAll('img')), lap: NaN}
        })
        let lastTc = NaN, lastTcAt = 0
        const syncClouds = (T: number, now: number) => {
            const tc = tcOf(T)
            // how fast the clock is running against real time (a preview clock can be paused or sped up)
            let rate = 1
            if (!Number.isNaN(lastTc) && now > lastTcAt) rate = ((tc - lastTc) / ((now - lastTcAt) / 1000)) / (cloudK || 1)
            if (Math.abs(rate - 1) < 0.03) rate = 1
            lastTc = tc; lastTcAt = now
            for (const sl of slots) {
                const st = slotAt(sl.ri, sl.j, tc)
                if (sl.anim) {
                    const want = st.f * sl.r.D * 1000, cur = Number(sl.anim.currentTime ?? 0) % (sl.r.D * 1000)
                    const drift = Math.abs(want - cur)
                    if (drift > 150 && drift < sl.r.D * 1000 - 150) sl.anim.currentTime = want
                    const pr = cloudK > 0 ? rate * cloudK : 0
                    if (Math.abs(sl.anim.playbackRate - pr) > 0.01) sl.anim.playbackRate = pr
                } else sl.e.style.transform = `rotate(${st.a}rad)`
                if (st.lap === sl.lap) continue
                // a new pass: the slot is off-screen right now, give it its next picture
                sl.lap = st.lap
                const t = tileInfo(sl.ri, st.lap, sl.j)
                sl.tl.style.display = t.kind ? '' : 'none'
                if (!t.kind) continue
                sl.tl.style.top = px(t.top)
                sl.imgs.forEach((im, i) => {
                    im.src = cloudSrc(t.art, CLOUD_PAINTS[i])
                    im.style.transform = t.flip ? 'scaleX(-1)' : ''
                })
            }
            return tc
        }

        const light = (T: number, now: number) => {
            const Tb = recipe.hold === 'cycle' ? T : Math.floor(T) + HOLD_D[recipe.hold]
            const B = bodies(Tb)
            cover = recipe.weather === 'auto' ? coverAt(T) : PINNED_COVER[recipe.weather]
            // What stands in front of the sun and moon: the clouds actually on screen there (their alpha
            // maps), and the scene (its matte).
            const tc = syncClouds(T, now)
            const target = {
                sc: recipe.clouds ? cloudOcclusion(B.sun.x, B.sun.y, tc) : 0, mc: recipe.clouds ? cloudOcclusion(B.moon.x, B.moon.y, tc) : 0,
                ss: behindScene(B.sun.x, B.sun.y), ms: behindScene(B.moon.x, B.moon.y),
            }
            const k = snap ? 1 : 0.12
            O.sc += (target.sc - O.sc) * k; O.mc += (target.mc - O.mc) * k; O.ss += (target.ss - O.ss) * k; O.ms += (target.ms - O.ms) * k
            snap = false
            const st = stateAt(B, cover, recipe.aurora ? auroraAt(T) : 0, O)
            night = st.n

            art.style.setProperty('--n', st.n.toFixed(3))
            root.style.setProperty('--n', st.n.toFixed(3))
            sunScale = st.sunScale; lightIsSun = st.light === st.sun
            el.sun.style.opacity = st.sunVis.toFixed(3)
            el.sun.style.setProperty('--sc', st.sunCol); el.sun.style.setProperty('--rays', st.rays.toFixed(3)); el.sun.style.setProperty('--open', st.open.toFixed(3))
            el.moon.style.opacity = st.moonVis.toFixed(3)
            el.cglow.style.setProperty('--gc', st.glowCol); el.cglow.style.opacity = st.cglow.toFixed(3)
            // zenith colour over the open sky above the art, then the art's own gradient from its top
            el.sky.style.background = `linear-gradient(${css(st.sky[0])} 0,${css(st.sky[0])} ${ay.toFixed(1)}px,${css(st.sky[1])} ${(ay + artH * 0.583 * 0.55).toFixed(1)}px,${css(st.sky[2])} 100%)`
            el.stars.style.opacity = el.stars2.style.opacity = el.xstar.style.opacity = st.stars.toFixed(3)
            el.aurora.style.opacity = (recipe.aurora ? st.aurora : 0).toFixed(3)
            el.aurora.style.display = recipe.aurora && st.aurora > 0.004 ? '' : 'none'

            // clouds: day white, low-sun warm and night paints, cross-faded (each tile carries all three)
            // The weights add to 1, but see-through layers do not add up: 60% over 40% is only 76% solid.
            // So the night paint is the solid base and the others blend over it, which gives the same
            // mix at full strength: white over night at w/(w+n), then warm over both at its own weight.
            const lowK = st.low * 0.85
            const wW = (1 - st.n) * (1 - lowK), wN = st.n * (1 - lowK)
            root.style.setProperty('--xm-cw', (wW + wN > 1e-4 ? wW / (wW + wN) : 1).toFixed(3))
            root.style.setProperty('--xm-cs', lowK.toFixed(3))
            for (const c of el.clouds) c.style.display = recipe.clouds ? '' : 'none'

            // fires: lit at night; a small jump of the clock plays the blow-out / relight, a big one snaps
            const jump = Math.abs(st.d - fxD), far = fxD < 0 || Math.min(jump, 1 - jump) > 0.004
            fxD = st.d
            if (st.fire !== fxLit || far) {
                const cls = far ? (st.fire ? 'xm-on' : 'xm-off') : st.fire === fxLit ? null : st.fire ? 'xm-relight' : 'xm-blow'
                fxLit = st.fire
                if (cls) for (const f of fws) f.className = `xm-fw ${cls}`
                if (st.fire) { play(); fireDrawUntil = Infinity } else fireDrawUntil = now + (far ? 0 : 2500)
                if (!st.fire && far) video.pause()
                for (const l of all('.xm-lights')) l.classList.toggle('xm-on', st.fire && recipe.lights)
            }
            if (!st.fire && now > fireDrawUntil && !video.paused) video.pause()
            const smokeOn = recipe.smoke ? 1 : 0
            for (const wsp of wisps) wsp.style.opacity = (st.wisp * smokeOn).toFixed(3)
            el.camp.style.opacity = (st.campSmoke * smokeOn).toFixed(3)

            el.haze.style.background = `linear-gradient(transparent 18%,${css(st.sky[2])} 44%)`
            el.haze.style.opacity = st.haze.toFixed(3)
            el.mlight.style.background = `radial-gradient(circle ${px(75)} at ${px(st.light.x)} ${px(st.light.y)},${st.mLit} 0,${st.mLit} 22%,${st.mFar} 100%)`
            el.mlight.style.opacity = st.mlight.toFixed(3)
            // the plate's light, on the art and on its mirrored copies (sides, top corners) alike
            for (const e of lit.sunl) e.style.opacity = st.sunLight.toFixed(3)
            for (const e of lit.shade) e.style.opacity = st.shade.toFixed(3)
            for (const e of lit.moonl) e.style.opacity = st.moonLight.toFixed(3)
            for (const e of lit.warm) { e.style.background = st.warmCol; e.style.opacity = st.warm.toFixed(3) }
            for (const e of lit.grey) e.style.opacity = st.grey.toFixed(3)
            el.bloom.style.background = st.bloomBg; el.bloom.style.opacity = st.bloom.toFixed(3)
            el.glint.style.background = st.glintBg; el.glint.style.opacity = st.glint.toFixed(3)
            const f = st.fire ? 1 : 0
            glows[0].style.opacity = glows[1].style.opacity = (f * st.glow * 0.75).toFixed(3)
            glows[2].style.opacity = (f * (0.25 + st.glow * 0.7)).toFixed(3)

            if (!swayBanners && Math.abs(st.n - stillBannerN) > 0.01) {
                let ok = true
                for (const b of banners) ok = drawBanner(b, st.n, 0) && ok
                if (ok) stillBannerN = st.n
            }
            debugRef.current?.onState?.({d: st.d, cover, n: st.n, fire: st.fire, flakes: flakes.length})
        }

        // Sun, moon and everything that follows them move EVERY frame (transforms only, compositor-cheap),
        // so the arc is smooth at any day length; colours and light levels stay on the slower light tick.
        const moveBodies = (T: number) => {
            const B = bodies(recipe.hold === 'cycle' ? T : Math.floor(T) + HOLD_D[recipe.hold])
            const L = lightIsSun ? B.sun : B.moon
            el.sun.style.transform = `translate(${px(B.sun.x)},${px(B.sun.y)}) scale(${sunScale.toFixed(3)})`
            el.moon.style.transform = `translate(${px(B.moon.x)},${px(B.moon.y)})`
            const lightT = `translate(${px(L.x)},${px(L.y)})`
            el.cglow.style.transform = lightT
            el.bloom.style.transform = lightT
            el.glint.style.transform = `translateX(${px(L.x)})`
            const sunT = `translate(${px(B.sun.x)},0)`, moonT = `translate(${px(B.moon.x)},0)`
            for (const e of lit.sunlI) e.style.transform = sunT
            for (const e of lit.shadeI) e.style.transform = sunT
            for (const e of lit.moonlI) e.style.transform = moonT
        }

        const frame = (now: number) => {
            raf = requestAnimationFrame(frame)
            const dt = Math.min(0.1, (now - last) / 1000)
            last = now
            const T = debugRef.current?.clock ? debugRef.current.clock() : wallClock()
            if (now - lastLight >= lightEvery) { lastLight = now; light(T, now) }
            moveBodies(T)
            stepSnow(dt, T)
            if (now - lastSnow >= 30) { lastSnow = now; drawSnow() }
            if (swayBanners && now - lastBanner >= 48) { lastBanner = now; for (const b of banners) drawBanner(b, night, now) }
            if (now < fireDrawUntil && now - lastFire >= 30) { lastFire = now; drawFire() }
        }
        raf = requestAnimationFrame(frame)
        return () => {
            cancelAnimationFrame(raf)
            video.pause()
            matteImg.onload = null
            for (const sl of slots) sl.anim?.cancel()
        }
    }, [w, h, u, ay, artH, recipe, showSnow, swayBanners, rings, cloudK, calm])

    const rootStyle: Vars = {width: w, height: h, '--u': `${u}px`}
    const artBox: CSSProperties = {left: ax, top: ay, width: aw, height: artH}
    const cv = (n: number) => `${(n * u).toFixed(2)}px`
    const candle = (left: number, mirror: boolean) => (
        <div className="xm-fw xm-off" style={{'--f': cv(0.32)} as Vars}>
            <div className="xm-candle xm-flame" style={{left: cv(left)}}><canvas style={mirror ? {transform: 'scaleX(-1)'} : undefined}/></div>
            <div className="xm-gust" style={{left: cv(left), top: cv(8.4)}}><i/><i/><i/></div>
        </div>
    )
    // The plate with its light and its Christmas lights, as an art-sized block: used for the mirrored
    // copies in the side margins and above the top corners, so they grade exactly like the art.
    // One element per ring slot; the effect gives each its picture and keeps its rotation in step.
    const cloudSlots = (front: boolean) =>
        rings.flatMap((r, ri) => (r.front !== front ? [] : Array.from({length: r.K}, (_, j) => (
            <div key={`${ri}-${j}`} className="xm-sl" data-r={ri} data-j={j} style={{top: cv(r.py), left: cv(50), zIndex: ri}}>
                <div className="xm-tl" style={{width: cv(r.w), left: cv(-r.w / 2), opacity: r.op, display: 'none'}}>
                    {CLOUD_PAINTS.map((p) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={p} className={`xm-c-${p}`} alt="" draggable={false}/>
                    ))}
                </div>
            </div>
        ))))
    const litPlate = (style: CSSProperties) => (
        <div className="xm-mirror" style={{width: aw, height: artH, ...style}}>
            {plate('')}
            <div className="xm-lit xm-shade"><i/></div>
            <div className="xm-lit xm-sunl"><i/></div>
            <div className="xm-lit xm-moonl"><i/></div>
            <div className="xm-tint xm-warm"/>
            <div className="xm-tint xm-grey"/>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="xm-lights" src={XM_ASSETS.lights} alt="" draggable={false}/>
        </div>
    )
    // The price cupboard: one picture put together from its pieces (cupboard.ts) at the chosen rows
    // and row height, drawn at its size, day paint with the night cross-faded over it, then its OWN copies of the plate's light
    // layers masked to it, so it is lit like the art wherever it stands. It comes after the front
    // clouds: it is furniture, and clouds pass behind it. Its elements stay mounted while it is on, so
    // the light loop keeps hold of them while a new picture is being built.
    const ap = (v: number) => cv((v * 100) / XM_ART.w) // art px -> css px
    const cupBox: CSSProperties = cupPic
        ? { // placed by the centre of its bottom edge, so it grows upward and size keeps its feet put
            left: ap(XM_CUP.x + XM_CUP.w / 2 - (cupPic.w * recipe.cupScale) / 2 + recipe.cupX),
            top: ap(XM_CUP.bottom - cupPic.h * recipe.cupScale + recipe.cupY),
            width: ap(cupPic.w * recipe.cupScale),
            height: ap(cupPic.h * recipe.cupScale),
        }
        : {display: 'none'}
    const cupMaskLayer = cupPic ? `url(${cupPic.day}) ${cupBox.left} ${cupBox.top}/${cupBox.width} ${cupBox.height} no-repeat` : ''
    const cupLit: CSSProperties = cupPic ? {WebkitMask: cupMaskLayer, mask: cupMaskLayer} : {display: 'none'}
    const cupboard = (
        <div className="xm-cup">
            <div className="xm-cuppc" style={cupBox}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {cupPic && <img src={cupPic.day} alt="" draggable={false}/>}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {cupPic && <img className="xm-nt" src={cupPic.night} alt="" draggable={false}/>}
                {/* prices: under the light layers, so they are dimmed and warmed with the wood */}
                {cupPic && (prices ?? []).slice(0, cupPic.rows).map((p, i) => {
                    const k = recipe.cupScale
                    const top = ((XM_CUP.topH - XM_CUP.rowH) + i * cupPic.rowH + CUP_PLAQUE.centreShift) * k
                    const row: CSSProperties = {top: ap(top), height: ap(cupPic.rowH * k), fontSize: ap(cupPic.rowH * 0.42 * recipe.cupFontScale * k)}
                    return (
                        <div key={p.id} className="xm-pr" style={row}>
                            <span className="xm-pr-l" style={{left: ap(CUP_PLAQUE.label.x0 * k), width: ap((CUP_PLAQUE.label.x1 - CUP_PLAQUE.label.x0) * k)}}>{p.label}</span>
                            <span className="xm-pr-c" style={{left: ap(CUP_PLAQUE.count.x0 * k), width: ap((CUP_PLAQUE.count.x1 - CUP_PLAQUE.count.x0) * k)}}>{p.count}</span>
                        </div>
                    )
                })}
            </div>
            <div className="xm-lit xm-shade" style={cupLit}><i/></div>
            <div className="xm-lit xm-sunl" style={cupLit}><i/></div>
            <div className="xm-lit xm-moonl" style={cupLit}><i/></div>
            <div className="xm-tint xm-warm" style={cupLit}/>
            <div className="xm-tint xm-grey" style={cupLit}/>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="xm-lights" src={cupPic?.lights} alt="" draggable={false} style={cupBox}/>
        </div>
    )
    const plate = (cls: string) => (
        <div className={`xm-plate ${cls}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={XM_ASSETS.plateDay} alt="" draggable={false}/>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="xm-nt" src={XM_ASSETS.plateNight} alt="" draggable={false}/>
        </div>
    )

    return (
        <div ref={rootRef} className={calm ? 'xm-root xm-still' : 'xm-root'} style={rootStyle}>
            <div className="xm-skyall">
                <div className="xm-sky" style={{height: skyH}}/>
                <div className="xm-stars" style={{height: ay + u * 29.3}}/>
                <div className="xm-stars2" style={{height: ay + u * 29.3}}><i/></div>
                <div className="xm-skyart" style={artBox}>
                    <div className="xm-xstar"><i/></div>
                    <div className="xm-aurora"><i/><i/><i/></div>
                    <div className="xm-sunw"><i className="xm-flare"/><i className="xm-rays"/><i className="xm-rays xm-b"/><i className="xm-cor"/><i className="xm-disc"/></div>
                    <div className="xm-moonw"><i className="xm-halo"/><i className="xm-disc"/></div>
                    <div className="xm-clouds xm-back">
                        {cloudSlots(false)}
                        <i className="xm-cglow"/>
                    </div>
                </div>
            </div>
            {ax > 0.5 && (['l', 'r'] as const).map((side) => (
                // The plate's outermost columns, mirrored into the side margin (day and night, like the plate).
                <div key={side} className="xm-edge" style={{left: side === 'l' ? 0 : ax + aw, top: ay, width: Math.ceil(ax) + 1, height: artH}}>
                    {litPlate({left: side === 'l' ? ax - aw : 0, transform: 'scaleX(-1)'})}
                </div>
            ))}
            {ay > 0.5 && (
                // The posts and pine boughs at the art's top corners, mirrored upward so they carry on into
                // the open sky instead of ending in a straight cut. Middle columns are clipped away (the
                // mountain peak is not mirrored). The corners beside it get a copy mirrored both ways.
                <div className="xm-edge xm-top" style={{left: 0, top: 0, width: w, height: ay + 1}}>
                    {litPlate({left: ax, top: ay - artH, transform: 'scaleY(-1)'})}
                </div>
            )}
            {ax > 0.5 && ay > 0.5 && (['l', 'r'] as const).map((side) => (
                // the top corners: the plate mirrored both ways, so the side and top strips meet without a hole
                <div key={`c${side}`} className="xm-edge" style={{left: side === 'l' ? 0 : ax + aw, top: 0, width: Math.ceil(ax) + 1, height: ay + 1}}>
                    {litPlate({left: side === 'l' ? ax - aw : 0, top: ay - artH, transform: 'scale(-1,-1)'})}
                </div>
            ))}
            <div className="xm-art" style={artBox}>
                {plate('')}
                <canvas className="xm-banner" style={{left: cv(9.961)}}/>
                <canvas className="xm-banner" style={{left: cv(81.641)}}/>
                {candle(14.84, false)}
                {candle(85.16, true)}
                <div className="xm-smoke xm-wisp" style={{left: cv(14.84), top: cv(7.3), '--w': cv(0.9), '--h': cv(1.9), '--dur': '2.6s', opacity: 0} as Vars}><i/><i/></div>
                <div className="xm-smoke xm-wisp" style={{left: cv(85.16), top: cv(7.3), '--w': cv(0.9), '--h': cv(1.9), '--dur': '2.6s', opacity: 0} as Vars}><i/><i/></div>
                <div className="xm-mlight"/>
                <div className="xm-haze"/>
                <div className="xm-fw xm-off" data-k="bon" style={{'--f': cv(1)} as Vars}><div className="xm-bonfire xm-flame"><canvas/></div></div>
                {plate('xm-logs')}
                <div className="xm-fw xm-off" style={{'--f': cv(1)} as Vars}>
                    <div className="xm-core"/>
                    <div className="xm-sparks" style={showSparks ? undefined : {display: 'none'}}>
                        {SPARKS.map(([x0, x1, y1, sd, dl], k) => (
                            <i key={k} style={{'--k': k, '--x0': cv(x0), '--x1': cv(x1), '--y1': cv(y1), '--sd': `${sd}s`, '--dl': `${dl}s`} as Vars}/>
                        ))}
                    </div>
                    <div className="xm-gust" style={{left: cv(29.1), top: cv(38.2)}}><i/><i/><i/></div>
                </div>
                <div className="xm-smoke xm-camp" style={{left: cv(29), top: cv(41), '--w': cv(5.4), '--h': cv(15), '--dur': '7.5s', opacity: 0} as Vars}><i/><i/></div>
                <div className="xm-lit xm-shade"><i/></div>
                <div className="xm-lit xm-sunl"><i/></div>
                <div className="xm-lit xm-moonl"><i/></div>
                <div className="xm-tint xm-warm"/>
                <div className="xm-tint xm-grey"/>
                {/* Front clouds come AFTER the plate's light layers: those cover the mountain only, so under
                    them a cloud was shaded only where it crossed the mountain and looked see-through.
                    The clouds take their light from their own day / sunset / night paints instead. Their
                    mask (sky + mountain) keeps them off the furniture, fire and smoke. */}
                <div className="xm-clouds xm-front">
                    {cloudSlots(true)}
                </div>
                {recipe.cupboard && cupboard}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="xm-lights" src={XM_ASSETS.lights} alt="" draggable={false}/>
                <div className="xm-bloom"/>
                <div className="xm-glint"/>
                <div className="xm-glow" style={{left: cv(9.6), top: cv(3.8), width: cv(10.5), height: cv(10.5), opacity: 0}}/>
                <div className="xm-glow xm-b" style={{left: cv(79.9), top: cv(3.8), width: cv(10.5), height: cv(10.5), opacity: 0}}/>
                <div className="xm-glow xm-c" style={{left: cv(22.1), top: cv(32), width: cv(14), height: cv(14), opacity: 0}}/>
                <video className="xm-firevid" src={RIPS_VIDEOS.fire.src} muted loop playsInline autoPlay preload="auto"/>
            </div>
            {/* snow falls through the whole box, open sky included */}
            <canvas className="xm-snowc"/>
        </div>
    )
}
