'use client'

// Preview / test page for the Christmas mode of `ripsScene` (rips_scene/christmas). Nothing here is
// saved: the manager's switches live on the element in /obs/controls. This page is for LOOKING —
// scrub the day, run it fast, pin the weather — and for automated captures.
//
// URL parameters (all optional), so a capture tool or an OBS browser source can pin a moment:
//   ?bare=1        only the scene, 1080 px wide at the page's top-left, no controls
//   ?h=640         box height in px (default 640; the art itself is 498 tall)
//   ?d=0.5         freeze the time of day (0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset)
//   ?from=0.26     start running from this time of day instead
//   ?day=3         which day's forecast (any whole number)
//   ?secs=240      real seconds one day takes when running (default 240 here; streams use minutes)
//   ?weather=snow  auto | clear | cloudy | snow        ?calm=1   calm mode
// No auth/login handling here on purpose — this page never calls the backend.

import {useEffect, useMemo, useRef, useState} from 'react'
import {ChristmasScene, type ChristmasDebug} from '@/app/obs/rips_scene/christmas/ChristmasScene'
import {DEFAULT_CHRISTMAS, XM_WEATHERS, type ChristmasRecipe} from '@/app/obs/rips_scene/christmas/recipe'

type Readout = {d: number; cover: number; n: number; fire: boolean; flakes: number}

const clock24 = (d: number) => {
    const m = Math.round(d * 1440) % 1440
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export default function RipsChristmasSetupPage() {
    const [mounted, setMounted] = useState(false)
    const [bare, setBare] = useState(false)
    const [height, setHeight] = useState(640)
    const [recipe, setRecipe] = useState<ChristmasRecipe>(DEFAULT_CHRISTMAS)
    const [secs, setSecs] = useState(240)
    const [running, setRunning] = useState(true)
    const [readout, setReadout] = useState<Readout | null>(null)
    const [fit, setFit] = useState(1)
    // The page's own clock, in days. `t0`/`at` let it be paused, scrubbed and re-timed without a jump.
    const clk = useRef({t0: 0, at: 0, secs: 240, running: true})

    useEffect(() => {
        const p = new URLSearchParams(window.location.search)
        const num = (k: string) => (p.get(k) !== null && Number.isFinite(Number(p.get(k))) ? Number(p.get(k)) : null)
        const day = num('day') ?? 0
        const d = num('d')
        const sc = num('secs')
        clk.current = {t0: day + (d ?? num('from') ?? 0.3), at: performance.now(), secs: sc && sc > 0 ? sc : 240, running: d === null}
        setSecs(clk.current.secs)
        setRunning(clk.current.running)
        setBare(p.get('bare') === '1')
        const hh = num('h')
        if (hh && hh >= 100) setHeight(Math.min(1920, hh))
        const wz = p.get('weather')
        setRecipe((r) => ({
            ...r,
            weather: (XM_WEATHERS as readonly string[]).includes(wz ?? '') ? (wz as ChristmasRecipe['weather']) : r.weather,
            calm: p.get('calm') === '1',
        }))
        const onResize = () => setFit(Math.min(1, (window.innerWidth - 32) / 1080))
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
    const debug = useMemo<ChristmasDebug>(() => ({clock: () => now(), onState: setReadout}), []) // eslint-disable-line react-hooks/exhaustive-deps

    if (!mounted) return null
    if (bare) return <div style={{position: 'fixed', left: 0, top: 0, background: '#000'}}><ChristmasScene w={1080} h={height} recipe={recipe} debug={debug}/></div>

    const d = readout ? readout.d : 0
    const set = (patch: Partial<ChristmasRecipe>) => setRecipe((r) => ({...r, ...patch}))
    const toggles: Array<[keyof ChristmasRecipe, string]> = [
        ['calm', 'Calm mode'], ['snow', 'Snow'], ['clouds', 'Clouds'], ['mist', 'Low mist'], ['aurora', 'Northern lights'],
        ['banners', 'Banner sway'], ['sparks', 'Sparks'], ['smoke', 'Smoke'], ['lights', 'Christmas lights'],
    ]
    return (
        <div style={{padding: 16, background: '#14161c', color: '#e8eaf0', minHeight: '100vh'}}>
            <h1 style={{fontSize: 20, margin: '0 0 4px'}}>Rips scene — Christmas mode preview</h1>
            <p style={{fontSize: 13, opacity: 0.75, margin: '0 0 12px', maxWidth: 760}}>
                For looking only: nothing on this page is saved. To put the scene on a stream, set Theme to Christmas on the Rips scene
                element in the channel&apos;s controls page.
            </p>
            <div style={{width: 1080 * fit, height: height * fit, overflow: 'hidden', outline: '1px solid #333'}}>
                <div style={{width: 1080, height, transform: `scale(${fit})`, transformOrigin: '0 0'}}>
                    <ChristmasScene w={1080} h={height} recipe={recipe} debug={debug}/>
                </div>
            </div>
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
                        {[30, 60, 240, 600, 2400].map((v) => <option key={v} value={v}>{v < 120 ? `${v} s` : `${v / 60} min`}</option>)}
                    </select>
                </label>
                <label>
                    Weather{' '}
                    <select value={recipe.weather} onChange={(e) => set({weather: e.target.value as ChristmasRecipe['weather']})}>
                        {XM_WEATHERS.map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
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
