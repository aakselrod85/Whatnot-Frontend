'use client'

// Christmas ("North Pole") mode of the `ripsScene` element. Drawn INSTEAD of RipsScene when the
// element's theme is 'christmas' (RipsSceneElement.tsx); the Olympus scene's code path is not
// touched by anything in this folder.
//
// How it is built, back to front (all inside one box, top-anchored at the art's own aspect):
//   sky gradient, stars, northern lights, sun, moon
//   clouds cut from the channel's own cloud paintings, drifting; how many show follows the forecast
//   the scene art: one day plate with the night plate cross-faded over it (`--n`)
//   banners (canvas cloth sway), candle and campfire flames (one video drawn to three canvases)
//   low cloud across the mountain, smoke, sparks, snow
//   light: sun / moon pools, shade, warm and grey washes, Christmas lights, fire glows
//
// What moves every frame is compositor-only (`transform` / `opacity` keyframes) plus three small
// canvases. Everything about the LIGHT is set from one function of the clock a few times a second
// (engine.ts), from the wall clock — a reloaded browser source lands on the same moment.

import {useEffect, useMemo, useRef} from 'react'
import type {CSSProperties} from 'react'
import {RIPS_VIDEOS} from '../assets'
import {XM_ART, XM_ASSETS, XM_BANK, XM_PUFFS} from './assets'
import {auroraAt, bodies, clamp, coverAt, css, rng, smooth, snowOf, stateAt, windAt, type Occlusion} from './engine'
import type {ChristmasRecipe} from './recipe'
import './ChristmasScene.css'

const STAGE_W = 1080

export type ChristmasDebug = {
    /** Replaces the wall clock: returns the time in DAYS (integer part = day number). */
    clock?: () => number
    /** Called a few times a second with what the scene is showing (for the test page's readout). */
    onState?: (s: {d: number; cover: number; n: number; fire: boolean; flakes: number}) => void
}

type Props = {w: number; h: number; recipe: ChristmasRecipe; debug?: ChristmasDebug}

// Single clouds crossing the sky right to left. Stage px of a 1080-wide box; `speed` px/s (times
// the recipe's `cloudSpeed`); `at` = where in its crossing the cloud is at time 0; `from` = the
// cloud cover at which it joins in (0 = always there).
type Puff = {art: number; y: number; width: number; speed: number; at: number; from: number; flip?: boolean}
const PUFFS: Puff[] = [
    {art: 2, y: 34, width: 300, speed: 7, at: 0.3, from: 0},
    {art: 5, y: 96, width: 230, speed: 5, at: 0.78, from: 0, flip: true},
    {art: 0, y: 8, width: 260, speed: 9, at: 0.55, from: 0.14},
    {art: 6, y: 70, width: 330, speed: 6, at: 0.05, from: 0.22},
    {art: 3, y: 128, width: 280, speed: 4.5, at: 0.42, from: 0.3, flip: true},
    {art: 1, y: -4, width: 420, speed: 8, at: 0.9, from: 0.38},
    {art: 4, y: 52, width: 360, speed: 6.5, at: 0.66, from: 0.46},
    {art: 7, y: 108, width: 310, speed: 5.5, at: 0.18, from: 0.54, flip: true},
    {art: 2, y: 14, width: 400, speed: 7.5, at: 0.02, from: 0.62, flip: true},
    {art: 6, y: 88, width: 420, speed: 5, at: 0.5, from: 0.7},
]
// Long banks: `y` top edge, `width` of one tile, `speed` px/s leftwards.
type BankCfg = {y: number; width: number; speed: number; at: number; flip?: boolean}
const BANK_HORIZON: BankCfg = {y: 96, width: 1500, speed: 4, at: 0.2}
const BANK_FRONT: BankCfg = {y: 150, width: 1400, speed: 9, at: 0.6, flip: true}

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

function PuffCloud({p, s, k}: {p: Puff; s: number; k: number}) {
    const a = XM_PUFFS[p.art]
    const span = STAGE_W + p.width + 80 // off the right edge to off the left edge
    const speed = p.speed * k
    const style: Vars = {top: p.y * s, width: p.width * s, height: ((p.width * a.h) / a.w) * s, '--xm-from': `${(STAGE_W + 40) * s}px`, '--xm-to': `${-(p.width + 40) * s}px`}
    if (speed > 0) { style.animationDuration = `${span / speed}s`; style.animationDelay = `${(-p.at * span) / speed}s` }
    else style.transform = `translateX(${(STAGE_W + 40 - p.at * span) * s}px)`
    return (
        <div className={speed > 0 ? 'xm-puff' : 'xm-puff xm-fixed'} data-from={p.from} style={style}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.src} alt="" draggable={false} style={p.flip ? {transform: 'scaleX(-1)'} : undefined}/>
        </div>
    )
}

/** A long cloud bank that scrolls left for ever: tiles overlap by their soft ends. */
function Bank({cfg, s, k, w}: {cfg: BankCfg; s: number; k: number; w: number}) {
    const pitch = (cfg.width - 110) * s
    const tileW = cfg.width * s
    const n = Math.ceil(w / pitch) + 3
    const speed = cfg.speed * k
    const style: Vars = {top: cfg.y * s, height: ((cfg.width * XM_BANK.h) / XM_BANK.w) * s, '--xm-pitch': `${pitch}px`}
    // tiles alternate mirrored, so the picture repeats every TWO tiles
    if (speed > 0) { style.animationDuration = `${(2 * (cfg.width - 110)) / speed}s`; style.animationDelay = `${(-cfg.at * 2 * (cfg.width - 110)) / speed}s` }
    else style.transform = `translateX(${-cfg.at * pitch}px)`
    return (
        <div className={speed > 0 ? 'xm-bank' : 'xm-bank xm-fixed'} style={style}>
            {Array.from({length: n}, (_, j) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={j} src={XM_BANK.src} alt="" draggable={false} style={{left: (j - 1) * pitch, width: tileW, transform: (j % 2 === 1) !== !!cfg.flip ? 'scaleX(-1)' : undefined}}/>
            ))}
        </div>
    )
}

type Flake = {x: number; y: number; cls: number; size: number; art: number; ph: number; spin: number}

function loadImage(src: string): HTMLImageElement {
    const im = new Image()
    im.src = src
    return im
}

export function ChristmasScene({w, h, recipe, debug}: Props) {
    const rootRef = useRef<HTMLDivElement>(null)
    const debugRef = useRef(debug)
    debugRef.current = debug

    const s = w / STAGE_W
    const u = w / 100
    const artH = (w * XM_ART.h) / XM_ART.w
    const groundH = Math.max(0, h - artH)
    const calm = recipe.calm
    const cloudK = recipe.cloudSpeed * (calm ? 0.5 : 1)
    const showSnow = recipe.snow && !calm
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
            sunl: q('.xm-sunl'), sunlI: q('.xm-sunl>i'), shade: q('.xm-shade'), shadeI: q('.xm-shade>i'),
            moonl: q('.xm-moonl'), moonlI: q('.xm-moonl>i'), warm: q('.xm-tint.xm-warm'), grey: q('.xm-tint.xm-grey'),
            bloom: q('.xm-bloom'), glint: q('.xm-glint'), lights: q('.xm-lights'), camp: q('.xm-smoke.xm-camp'),
            clSky: q('.xm-cl-sky'), clMid: q('.xm-cl-mid'), clFront: q('.xm-cl-front'),
            mist: root.querySelector('.xm-mist') as HTMLElement | null,
        }
        const glows = all('.xm-glow')
        const puffs = all('.xm-puff').map((e) => ({e, from: Number(e.dataset.from) || 0}))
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

        const light = (T: number, now: number) => {
            const Tb = recipe.hold === 'cycle' ? T : Math.floor(T) + HOLD_D[recipe.hold]
            const B = bodies(Tb)
            cover = recipe.weather === 'auto' ? coverAt(T) : PINNED_COVER[recipe.weather]
            // What stands in front of the sun and moon. Cloud is a proxy from the forecast (with a slow
            // wobble so the sun breaks through now and then); the scene is read from its matte.
            const wob = 0.72 + 0.28 * Math.sin(T * 2 * Math.PI * 41) * Math.sin(T * 2 * Math.PI * 17 + 1.3)
            const cl = recipe.clouds ? smooth(0.3, 0.85, cover) * wob : 0
            const target = {sc: cl, mc: cl, ss: behindScene(B.sun.x, B.sun.y), ms: behindScene(B.moon.x, B.moon.y)}
            const k = snap ? 1 : 0.12
            O.sc += (target.sc - O.sc) * k; O.mc += (target.mc - O.mc) * k; O.ss += (target.ss - O.ss) * k; O.ms += (target.ms - O.ms) * k
            snap = false
            const st = stateAt(B, cover, recipe.aurora ? auroraAt(T) : 0, O)
            night = st.n

            art.style.setProperty('--n', st.n.toFixed(3))
            root.style.setProperty('--n', st.n.toFixed(3))
            el.sun.style.transform = `translate(${px(st.sun.x)},${px(st.sun.y)}) scale(${st.sunScale.toFixed(3)})`
            el.sun.style.opacity = st.sunVis.toFixed(3)
            el.sun.style.setProperty('--sc', st.sunCol); el.sun.style.setProperty('--rays', st.rays.toFixed(3)); el.sun.style.setProperty('--open', st.open.toFixed(3))
            el.moon.style.transform = `translate(${px(st.moon.x)},${px(st.moon.y)})`
            el.moon.style.opacity = st.moonVis.toFixed(3)
            el.cglow.style.transform = `translate(${px(st.light.x)},${px(st.light.y)})`
            el.cglow.style.setProperty('--gc', st.glowCol); el.cglow.style.opacity = st.cglow.toFixed(3)
            el.sky.style.background = `linear-gradient(${css(st.sky[0])} 0%,${css(st.sky[1])} 55%,${css(st.sky[2])} 100%)`
            el.stars.style.opacity = el.stars2.style.opacity = el.xstar.style.opacity = st.stars.toFixed(3)
            el.aurora.style.opacity = (recipe.aurora ? st.aurora : 0).toFixed(3)
            el.aurora.style.display = recipe.aurora && st.aurora > 0.004 ? '' : 'none'

            // clouds: how much of each bank shows follows the forecast; the white paint is dimmed for
            // night and warmed at sunrise and sunset
            // (sepia + a half-turn of hue = a blue cast for night; plain sepia = the warm cast of a low sun)
            const blue = smooth(0.5, 0.9, st.n), warmK = st.low * 0.42 * (1 - smooth(0.3, 0.6, st.n))
            const tone = `brightness(${(1 - 0.56 * st.n).toFixed(3)}) sepia(${(warmK + 0.9 * blue).toFixed(3)}) hue-rotate(${(190 * smooth(0.45, 0.75, st.n)).toFixed(1)}deg) saturate(${(1 + st.low * 0.4 * (1 - blue) + 1.4 * blue).toFixed(3)})`
            const on = recipe.clouds ? 1 : 0
            for (const p of puffs) p.e.style.opacity = (p.from <= 0 ? 0.92 : smooth(p.from, p.from + 0.1, cover) * 0.95).toFixed(3)
            el.clSky.style.opacity = String(on)
            el.clMid.style.opacity = (on * smooth(0.3, 0.72, cover)).toFixed(3)
            el.clFront.style.opacity = (on * smooth(0.5, 0.92, cover) * 0.78).toFixed(3)
            el.clSky.style.filter = el.clMid.style.filter = el.clFront.style.filter = tone
            if (el.mist) el.mist.style.filter = tone

            // fires: lit at night; a small jump of the clock plays the blow-out / relight, a big one snaps
            const jump = Math.abs(st.d - fxD), far = fxD < 0 || Math.min(jump, 1 - jump) > 0.004
            fxD = st.d
            if (st.fire !== fxLit || far) {
                const cls = far ? (st.fire ? 'xm-on' : 'xm-off') : st.fire === fxLit ? null : st.fire ? 'xm-relight' : 'xm-blow'
                fxLit = st.fire
                if (cls) for (const f of fws) f.className = `xm-fw ${cls}`
                if (st.fire) { play(); fireDrawUntil = Infinity } else fireDrawUntil = now + (far ? 0 : 2500)
                if (!st.fire && far) video.pause()
                el.lights.classList.toggle('xm-on', st.fire && recipe.lights)
            }
            if (!st.fire && now > fireDrawUntil && !video.paused) video.pause()
            const smokeOn = recipe.smoke ? 1 : 0
            for (const wsp of wisps) wsp.style.opacity = (st.wisp * smokeOn).toFixed(3)
            el.camp.style.opacity = (st.campSmoke * smokeOn).toFixed(3)

            el.haze.style.background = `linear-gradient(transparent 18%,${css(st.sky[2])} 44%)`
            el.haze.style.opacity = st.haze.toFixed(3)
            el.mlight.style.background = `radial-gradient(circle ${px(75)} at ${px(st.light.x)} ${px(st.light.y)},${st.mLit} 0,${st.mLit} 22%,${st.mFar} 100%)`
            el.mlight.style.opacity = st.mlight.toFixed(3)
            el.sunlI.style.transform = el.shadeI.style.transform = `translate(${px(st.sun.x)},0)`
            el.moonlI.style.transform = `translate(${px(st.moon.x)},0)`
            el.sunl.style.opacity = st.sunLight.toFixed(3); el.shade.style.opacity = st.shade.toFixed(3); el.moonl.style.opacity = st.moonLight.toFixed(3)
            el.warm.style.background = st.warmCol; el.warm.style.opacity = st.warm.toFixed(3); el.grey.style.opacity = st.grey.toFixed(3)
            el.bloom.style.transform = `translate(${px(st.light.x)},${px(st.light.y)})`; el.bloom.style.background = st.bloomBg; el.bloom.style.opacity = st.bloom.toFixed(3)
            el.glint.style.transform = `translateX(${px(st.light.x)})`; el.glint.style.background = st.glintBg; el.glint.style.opacity = st.glint.toFixed(3)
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

        const frame = (now: number) => {
            raf = requestAnimationFrame(frame)
            const dt = Math.min(0.1, (now - last) / 1000)
            last = now
            const T = debugRef.current?.clock ? debugRef.current.clock() : wallClock()
            if (now - lastLight >= lightEvery) { lastLight = now; light(T, now) }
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
        }
    }, [w, u, recipe, showSnow, swayBanners])

    const rootStyle: Vars = {width: w, height: h, '--u': `${u}px`}
    const cv = (n: number) => `${(n * u).toFixed(2)}px`
    const candle = (left: number, mirror: boolean) => (
        <div className="xm-fw xm-off" style={{'--f': cv(0.32)} as Vars}>
            <div className="xm-candle xm-flame" style={{left: cv(left)}}><canvas style={mirror ? {transform: 'scaleX(-1)'} : undefined}/></div>
            <div className="xm-gust" style={{left: cv(left), top: cv(8.4)}}><i/><i/><i/></div>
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
            <div className="xm-art" style={{height: artH}}>
                <div className="xm-sky"/>
                <div className="xm-stars"/>
                <div className="xm-stars2"><i/></div>
                <div className="xm-xstar"><i/></div>
                <div className="xm-aurora"><i/><i/><i/></div>
                <div className="xm-sunw"><i className="xm-flare"/><i className="xm-rays"/><i className="xm-rays xm-b"/><i className="xm-cor"/><i className="xm-disc"/></div>
                <div className="xm-moonw"><i className="xm-halo"/><i className="xm-disc"/></div>
                <div className="xm-clouds xm-back">
                    <div className="xm-cl xm-cl-sky">
                        {recipe.clouds && PUFFS.map((p, i) => <PuffCloud key={i} p={p} s={s} k={cloudK}/>)}
                    </div>
                    <div className="xm-cl xm-cl-mid">{recipe.clouds && <Bank cfg={BANK_HORIZON} s={s} k={cloudK} w={w}/>}</div>
                    <i className="xm-cglow"/>
                </div>
                {plate('')}
                <canvas className="xm-banner" style={{left: cv(9.961)}}/>
                <canvas className="xm-banner" style={{left: cv(81.641)}}/>
                {candle(14.84, false)}
                {candle(85.16, true)}
                <div className="xm-smoke xm-wisp" style={{left: cv(14.84), top: cv(7.3), '--w': cv(0.9), '--h': cv(1.9), '--dur': '2.6s', opacity: 0} as Vars}><i/><i/></div>
                <div className="xm-smoke xm-wisp" style={{left: cv(85.16), top: cv(7.3), '--w': cv(0.9), '--h': cv(1.9), '--dur': '2.6s', opacity: 0} as Vars}><i/><i/></div>
                <div className="xm-mlight"/>
                <div className="xm-haze"/>
                <div className="xm-clouds xm-front">
                    <div className="xm-cl xm-cl-front">{recipe.clouds && <Bank cfg={BANK_FRONT} s={s} k={cloudK} w={w}/>}</div>
                </div>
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
                <canvas className="xm-snowc"/>
                {plate('xm-live1')}
                <div className="xm-lit xm-shade"><i/></div>
                <div className="xm-lit xm-sunl"><i/></div>
                <div className="xm-lit xm-moonl"><i/></div>
                <div className="xm-tint xm-warm"/>
                <div className="xm-tint xm-grey"/>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="xm-lights" src={XM_ASSETS.lights} alt="" draggable={false}/>
                <div className="xm-bloom"/>
                <div className="xm-glint"/>
                <div className="xm-glow" style={{left: cv(9.6), top: cv(3.8), width: cv(10.5), height: cv(10.5), opacity: 0}}/>
                <div className="xm-glow xm-b" style={{left: cv(79.9), top: cv(3.8), width: cv(10.5), height: cv(10.5), opacity: 0}}/>
                <div className="xm-glow xm-c" style={{left: cv(22.1), top: cv(32), width: cv(14), height: cv(14), opacity: 0}}/>
                <video className="xm-firevid" src={RIPS_VIDEOS.fire.src} muted loop playsInline autoPlay preload="auto"/>
            </div>
            {groundH > 1 && (
                <div className="xm-ground" style={{top: artH - 1}}><i/><i style={{opacity: 'var(--n)'}}/></div>
            )}
            {groundH > 1 && recipe.mist && (
                <div className="xm-mist">
                    <Bank cfg={{y: XM_ART.h - 30, width: 1100, speed: 7, at: 0.1}} s={s} k={cloudK} w={w}/>
                    <Bank cfg={{y: Math.max(XM_ART.h + 10, h / s - 104), width: 1000, speed: 11, at: 0.7, flip: true}} s={s} k={cloudK} w={w}/>
                </div>
            )}
        </div>
    )
}
