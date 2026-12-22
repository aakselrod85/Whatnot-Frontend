'use client'

// Preview / test page for the Christmas mode of `ripsScene` (rips_scene/christmas). Nothing here is
// saved: the manager's switches live on the element in /obs/controls. This page is for LOOKING —
// scrub the day, run it fast, pin the weather — and for automated captures.
//
// URL parameters (all optional), so a capture tool or an OBS browser source can pin a moment:
//   ?bare=1        only the scene, 1080 px wide at the page's top-left, no controls
//   ?h=498         box height in px (default 498, the stream's box; extra height becomes sky)
//   ?scale=0.9     scenery size, share of the width (0.75..1)
//   ?px=1          pixel-exact: one stream px per screen px (on a retina screen the page is shown at half size)
//   ?d=0.5         freeze the time of day (0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset)
//   ?from=0.26     start running from this time of day instead
//   ?day=3         which day's forecast (any whole number)
//   ?secs=300      real seconds one day takes when running (default 300 = the stream's 5-minute day)
//   ?weather=snow  auto | clear | cloudy | snow        ?calm=1   calm mode
//   ?sold=12       cells already sold on the board under the scene (Christmas tiers + fresco back)
//   ?board=0       hide the board (with ?bare=1 the board is shown only if ?board=1)
//   ?rows=4        price cupboard rows (1..12, 0 = no cupboard)   ?rh=1.4 row height   ?cs=1.1 cupboard size   ?cx=20&cy=-10 nudge (scenery px)
//   ?prices=5      draw N sample price ranges on the plaques (rows follow them)   ?fs=1.2 price text size (0.5..2)
//   ?phone=1       phone view: the whole 1080x1920 stream canvas on an iPhone-size screen, filled the way
//                  the app fills it (by height, sides cropped)
// No auth/login handling here on purpose — this page never calls the backend.

import {useEffect, useMemo, useRef, useState} from 'react'
import {ChristmasScene, type ChristmasDebug, type CupPrice} from '@/app/obs/rips_scene/christmas/ChristmasScene'
import {DEFAULT_CHRISTMAS, XM_WEATHERS, type ChristmasRecipe} from '@/app/obs/rips_scene/christmas/recipe'
import {CUP_ROWH_MAX, CUP_ROWH_MIN, CUP_ROWS_MAX} from '@/app/obs/rips_scene/christmas/cupboard'
import {BOARD_H, useChristmasBoardPreview} from './ChristmasBoardPreview'

const SAMPLE_EDGES = [1, 10, 25, 50, 100, 200, 350, 500, 750, 1000, 1500, 2500]
const samplePrices = (n: number): CupPrice[] => Array.from({length: n}, (_, i) => ({
    id: i,
    label: i === n - 1 ? `$${SAMPLE_EDGES[Math.min(i, 11)]}+` : `$${SAMPLE_EDGES[Math.min(i, 11)]} - $${SAMPLE_EDGES[Math.min(i + 1, 11)] - 1}`,
    count: [12, 7, 24, 3, 18, 9, 31, 5, 14, 2, 21, 8][i % 12],
}))

type Readout = {d: number; cover: number; n: number; fire: boolean; flakes: number}

const clock24 = (d: number) => {
    const m = Math.round(d * 1440) % 1440
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export default function RipsChristmasSetupPage() {
    const [mounted, setMounted] = useState(false)
    const [bare, setBare] = useState(false)
    const [height, setHeight] = useState(498)
    const [exact, setExact] = useState(false)
    const [recipe, setRecipe] = useState<ChristmasRecipe>(DEFAULT_CHRISTMAS)
    const [secs, setSecs] = useState(300)
    const [running, setRunning] = useState(true)
    const [readout, setReadout] = useState<Readout | null>(null)
    const [fit, setFit] = useState(1)
    const [boardOn, setBoardOn] = useState<boolean | null>(null)
    const [initialSold, setInitialSold] = useState(0)
    const [phone, setPhone] = useState(false)
    const [priceN, setPriceN] = useState(0)
    // The page's own clock, in days. `t0`/`at` let it be paused, scrubbed and re-timed without a jump.
    const clk = useRef({t0: 0, at: 0, secs: 300, running: true})
    const exactRef = useRef(false)
    useEffect(() => {
        exactRef.current = exact
        window.dispatchEvent(new Event('resize'))
    }, [exact])

    useEffect(() => {
        const p = new URLSearchParams(window.location.search)
        const num = (k: string) => (p.get(k) !== null && Number.isFinite(Number(p.get(k))) ? Number(p.get(k)) : null)
        const day = num('day') ?? 0
        const d = num('d')
        const sc = num('secs')
        clk.current = {t0: day + (d ?? num('from') ?? 0.3), at: performance.now(), secs: sc && sc > 0 ? sc : 300, running: d === null}
        setSecs(clk.current.secs)
        setRunning(clk.current.running)
        setBare(p.get('bare') === '1')
        setPhone(p.get('phone') === '1')
        setBoardOn(p.get('board') === null ? p.get('bare') !== '1' : p.get('board') === '1')
        setInitialSold(Math.max(0, Math.min(33, num('sold') ?? 0)))
        const hh = num('h')
        if (hh && hh >= 100) setHeight(Math.min(1920, hh))
        setExact(p.get('px') === '1')
        const scale = num('scale')
        if (scale !== null) setRecipe((r) => ({...r, artScale: Math.max(0.75, Math.min(1, scale))}))
        const wz = p.get('weather')
        setRecipe((r) => ({
            ...r,
            weather: (XM_WEATHERS as readonly string[]).includes(wz ?? '') ? (wz as ChristmasRecipe['weather']) : r.weather,
            calm: p.get('calm') === '1',
        }))
        setPriceN(Math.max(0, Math.min(CUP_ROWS_MAX, Math.round(num('prices') ?? 0))))
        const fs = num('fs')
        const rows = num('rows'), rh = num('rh'), cs = num('cs'), cx = num('cx'), cy = num('cy')
        setRecipe((r) => ({
            ...r,
            cupboard: rows === null ? r.cupboard : rows > 0,
            cupRows: rows ? Math.max(1, Math.min(CUP_ROWS_MAX, Math.round(rows))) : r.cupRows,
            cupFontScale: fs === null ? r.cupFontScale : Math.max(0.5, Math.min(2, fs)),
            cupRowH: rh === null ? r.cupRowH : Math.max(CUP_ROWH_MIN, Math.min(CUP_ROWH_MAX, rh)),
            cupScale: cs === null ? r.cupScale : Math.max(0.5, Math.min(1.5, cs)),
            cupX: cx === null ? r.cupX : Math.max(-400, Math.min(400, cx)),
            cupY: cy === null ? r.cupY : Math.max(-250, Math.min(100, cy)),
        }))
        const onResize = () => setFit(Math.min(1, (window.innerWidth - 32) / 1080) / (exactRef.current ? (window.devicePixelRatio || 1) : 1))
        onResize()
        window.addEventListener('resize', onResize)
        setMounted(true)
        return () => window.removeEventListener('resize', onResize)
    }, [])

    const now = () => {
        const c = clk.current
        return c.running ? c.t0 + (performance.now() - c.at) / 1000 / c.secs : c.t0
    }
    const rebase = (patch: Partial<typeof clk.current>) => {
        clk.current = {...clk.current, t0: now(), at: performance.now(), ...patch}
    }
    const debug = useMemo<ChristmasDebug>(() => ({clock: () => now(), daySeconds: () => clk.current.secs, onState: setReadout}), []) // eslint-disable-line react-hooks/exhaustive-deps

    if (!mounted || boardOn === null) return null
    return <Preview {...{priceN, setPriceN, phone, setPhone, exact, setExact, bare, boardOn, initialSold, height, recipe, debug, fit, d: readout ? readout.d : 0, readout, running, secs, setRunning, setSecs, setHeight, setRecipe, rebase, now, clk}}/>
}

type PreviewProps = {
    priceN: number; setPriceN: (v: number) => void
    phone: boolean; setPhone: (v: boolean) => void
    exact: boolean; setExact: (v: boolean) => void
    bare: boolean; boardOn: boolean; initialSold: number; height: number; recipe: ChristmasRecipe; debug: ChristmasDebug; fit: number
    d: number; readout: Readout | null; running: boolean; secs: number
    setRunning: (v: boolean) => void; setSecs: (v: number) => void; setHeight: (v: number) => void
    setRecipe: React.Dispatch<React.SetStateAction<ChristmasRecipe>>
    rebase: (patch: Partial<{t0: number; at: number; secs: number; running: boolean}>) => void
    now: () => number
    clk: React.MutableRefObject<{t0: number; at: number; secs: number; running: boolean}>
}

// Split out so the board hook mounts only after the URL is read (its initial sales come from ?sold).
function Preview({priceN, setPriceN, phone, setPhone, exact, setExact, bare, boardOn, initialSold, height, recipe, debug, fit, d, readout, running, secs, setRunning, setSecs, setHeight, setRecipe, rebase, now, clk}: PreviewProps) {
    const board = useChristmasBoardPreview(initialSold)
    const prices = useMemo(() => (priceN > 0 ? samplePrices(priceN) : undefined), [priceN])
    const stackH = height + (boardOn ? BOARD_H : 0)
    const stack = (
        <>
            <ChristmasScene w={1080} h={height} recipe={recipe} prices={prices} debug={debug}/>
            {boardOn && <div style={{background: '#0b1222'}}>{board.board}</div>}
        </>
    )
    if (bare) return <div style={{position: 'fixed', left: 0, top: 0, background: '#000'}}>{stack}</div>

    const set = (patch: Partial<ChristmasRecipe>) => setRecipe((r) => ({...r, ...patch}))
    const toggles: Array<[keyof ChristmasRecipe, string]> = [
        ['calm', 'Calm mode'], ['snow', 'Snow'], ['clouds', 'Clouds'], ['aurora', 'Northern lights'],
        ['banners', 'Banner sway'], ['sparks', 'Sparks'], ['smoke', 'Smoke'], ['lights', 'Christmas lights'],
    ]
    return (
        <div style={{padding: 16, background: '#14161c', color: '#e8eaf0', minHeight: '100vh'}}>
            <h1 style={{fontSize: 20, margin: '0 0 4px'}}>Rips scene — Christmas mode preview</h1>
            <p style={{fontSize: 13, opacity: 0.75, margin: '0 0 12px', maxWidth: 760}}>
                For looking only: nothing on this page is saved. To put the scene on a stream, set Theme to Christmas on the Rips scene
                element in the channel&apos;s controls page.
            </p>
            {phone ? <PhoneView stack={stack}/> : (
                <div style={{width: 1080 * fit, height: stackH * fit, overflow: 'hidden', outline: '1px solid #333'}}>
                    <div style={{width: 1080, height: stackH, transform: `scale(${fit})`, transformOrigin: '0 0'}}>
                        {stack}
                    </div>
                </div>
            )}
            {boardOn && <div style={{marginTop: 12}}>{board.controls}</div>}
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', marginTop: 12, fontSize: 13}}>
                <button type="button" className="btn btn-sm btn-light" onClick={() => { rebase({running: !running}); setRunning(!running) }}>
                    {running ? 'Pause' : 'Play'}
                </button>
                <label>
                    Time of day {clock24(d)}{' '}
                    <input
                        type="range" min={0} max={0.999} step={0.001} value={d} style={{width: 320, verticalAlign: 'middle'}}
                        onChange={(e) => { clk.current = {...clk.current, t0: Math.floor(now()) + Number(e.target.value), at: performance.now()} }}
                    />
                </label>
                {[['Midnight', 0], ['Sunrise', 0.26], ['Noon', 0.5], ['Sunset', 0.74], ['Dusk', 0.78]].map(([label, v]) => (
                    <button key={label} type="button" className="btn btn-sm btn-outline-light" onClick={() => { clk.current = {...clk.current, t0: Math.floor(now()) + (v as number), at: performance.now()} }}>
                        {label}
                    </button>
                ))}
                <button type="button" className="btn btn-sm btn-outline-light" onClick={() => { clk.current = {...clk.current, t0: now() + 1, at: performance.now()} }}>
                    Next day&apos;s weather
                </button>
                <label>
                    One day takes{' '}
                    <select value={secs} onChange={(e) => { const v = Number(e.target.value); rebase({secs: v}); setSecs(v) }}>
                        {[30, 60, 240, 300, 360, 600].map((v) => <option key={v} value={v}>{v < 120 ? `${v} s` : `${v / 60} min`}{v === 300 ? ' (as on stream)' : ''}</option>)}
                    </select>
                </label>
                <label>
                    Weather{' '}
                    <select value={recipe.weather} onChange={(e) => set({weather: e.target.value as ChristmasRecipe['weather']})}>
                        {XM_WEATHERS.map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
                </label>
                <label>
                    Scenery size {Math.round(recipe.artScale * 100)}%{' '}
                    <input type="range" min={0.75} max={1} step={0.01} value={recipe.artScale} style={{width: 140, verticalAlign: 'middle'}} onChange={(e) => set({artScale: Number(e.target.value)})}/>
                </label>
                <label>
                    Cupboard{' '}
                    <select value={recipe.cupboard ? recipe.cupRows : 0} onChange={(e) => { const v = Number(e.target.value); set(v ? {cupboard: true, cupRows: v} : {cupboard: false}) }}>
                        <option value={0}>off</option>
                        {Array.from({length: CUP_ROWS_MAX}, (_, i) => i + 1).map((v) => <option key={v} value={v}>{v} row{v > 1 ? 's' : ''}</option>)}
                    </select>{' '}
                    row height {Math.round(recipe.cupRowH * 100)}%{' '}
                    <input type="range" min={CUP_ROWH_MIN} max={CUP_ROWH_MAX} step={0.01} value={recipe.cupRowH} style={{width: 90, verticalAlign: 'middle'}} onChange={(e) => set({cupRowH: Number(e.target.value)})}/>
                    {' '}size {Math.round(recipe.cupScale * 100)}%{' '}
                    <input type="range" min={0.5} max={1.5} step={0.01} value={recipe.cupScale} style={{width: 90, verticalAlign: 'middle'}} onChange={(e) => set({cupScale: Number(e.target.value)})}/>
                    {' '}x <input type="range" min={-400} max={400} value={recipe.cupX} style={{width: 90, verticalAlign: 'middle'}} onChange={(e) => set({cupX: Number(e.target.value)})}/>
                    {' '}y <input type="range" min={-250} max={100} value={recipe.cupY} style={{width: 70, verticalAlign: 'middle'}} onChange={(e) => set({cupY: Number(e.target.value)})}/>
                </label>
                <label>
                    Sample prices{' '}
                    <select value={priceN} onChange={(e) => setPriceN(Number(e.target.value))}>
                        <option value={0}>none</option>
                        {Array.from({length: CUP_ROWS_MAX}, (_, i) => i + 1).map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>{' '}
                    text {Math.round(recipe.cupFontScale * 100)}%{' '}
                    <input type="range" min={0.5} max={2} step={0.01} value={recipe.cupFontScale} style={{width: 90, verticalAlign: 'middle'}} onChange={(e) => set({cupFontScale: Number(e.target.value)})}/>
                </label>
                <label title="The whole stream canvas on a phone screen, as a viewer sees it.">
                    <input type="checkbox" checked={phone} onChange={(e) => setPhone(e.target.checked)}/> Phone view
                </label>
                <label title="One stream pixel per screen pixel. On a retina screen the normal view doubles every pixel, which looks softer than the stream.">
                    <input type="checkbox" checked={exact} onChange={(e) => setExact(e.target.checked)}/> Pixel-exact
                </label>
                <label>
                    Box height{' '}
                    <input type="number" min={300} max={1200} value={height} style={{width: 70}} onChange={(e) => { const v = Number(e.target.value); if (v >= 100) setHeight(Math.min(1920, v)) }}/>
                </label>
            </div>
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 10, fontSize: 13}}>
                {toggles.map(([k, label]) => (
                    <label key={k}><input type="checkbox" checked={recipe[k] as boolean} onChange={(e) => set({[k]: e.target.checked})}/> {label}</label>
                ))}
            </div>
            {readout && (
                <p style={{fontSize: 12, opacity: 0.7, marginTop: 10, fontFamily: 'monospace'}}>
                    cloud cover {readout.cover.toFixed(2)} · night {readout.n.toFixed(2)} · fires {readout.fire ? 'lit' : 'out'} · flakes {readout.flakes}
                </p>
            )}
        </div>
    )
}

// iPhone 15 / 16: 393 x 852 pt. The app fills the screen with the 9:16 stream by height, so the
// 1080 x 1920 canvas is scaled to 852 pt tall and about 43 pt is cropped off each side. The scene
// and board sit at the top of the canvas as on the stream; below them is where the camera shows.
const PHONE = {w: 393, h: 852}
function PhoneView({stack}: {stack: React.ReactNode}) {
    // 0 = fit the browser window's height; otherwise a fixed size (1 = real phone size).
    const [choice, setChoice] = useState(0)
    const [winH, setWinH] = useState(() => window.innerHeight)
    useEffect(() => {
        const onResize = () => setWinH(window.innerHeight)
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
    }, [])
    const zoom = choice || Math.max(0.5, (winH - 130) / (PHONE.h + 24))
    const k = PHONE.h / 1920
    return (
        <div style={{display: 'flex', gap: 24, alignItems: 'flex-start'}}>
            <div style={{width: PHONE.w * zoom + 24, height: PHONE.h * zoom + 24, padding: 12, borderRadius: 56 * zoom, background: '#050505', boxShadow: '0 0 0 2px #3a3a40, 0 20px 60px #000a'}}>
                <div style={{position: 'relative', width: PHONE.w * zoom, height: PHONE.h * zoom, overflow: 'hidden', borderRadius: 46 * zoom, background: '#000'}}>
                    <div style={{position: 'absolute', left: '50%', top: 0, width: 1080, height: 1920, transform: `translateX(-50%) scale(${k * zoom})`, transformOrigin: '50% 0'}}>
                        {stack}
                        <div style={{width: 1080, flex: 1, height: 1920, background: 'linear-gradient(#1b1d24, #0c0d10)', color: '#555b66', fontSize: 40, textAlign: 'center', paddingTop: 300}}>camera / cards</div>
                    </div>
                </div>
            </div>
            <div style={{fontSize: 13, maxWidth: 300, opacity: 0.8}}>
                <p style={{marginTop: 0}}>The whole stream on an iPhone-size screen, filled by height as the app does (about 43 pt cropped off each side).</p>
                <p>Not simulated: the stream&apos;s compression, which softens fine detail a little more.</p>
                <label>Size on this screen{' '}
                    <select value={choice} onChange={(e) => setChoice(Number(e.target.value))}>
                        <option value={0}>Fit window</option><option value={1}>1x (real phone size)</option><option value={1.25}>1.25x</option><option value={1.5}>1.5x</option>
                    </select>
                </label>
            </div>
        </div>
    )
}
