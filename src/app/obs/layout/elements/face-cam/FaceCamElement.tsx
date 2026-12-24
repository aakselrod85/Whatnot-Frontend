'use client'

// The `faceCam` registry component: a bordered backdrop image for the host's face webcam, which is
// a chroma-keyed OBS source placed OVER the browser source (so the page paints what shows behind
// the host). Optionally swapped in place for a
// `resultsThin` element, on a timer or on the `face_cam_swap` scene event. Everything — timers,
// suppression, OBS enable/disable — runs here on the layout page (one clock, never throttled).
// Reads no spine data. See obs-layout-plan.md §2.23.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ElementProps } from '../../registry'
import { useLayoutData } from '../../useLayoutData'
import { useSceneEvent } from '../../sceneEventBus'
import { useSuppress } from '../../suppressed'
import { useLayoutObs } from '../../obsConnection'
import './FaceCamElement.css'

// Same SSR-safe fallback as [id]/Stage.tsx.
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

export const DEFAULT_SHOW_SEC = 10
export const DEFAULT_BORDER_WIDTH = 6
export const DEFAULT_BORDER_COLOR = '#d4af37'
export const DEFAULT_RADIUS = 0
// Placeholder until the thematic art is delivered; `bgUrl` on the element overrides it.
export const DEFAULT_BG_URL = '/images/face_cam/tavern.jpg'

export function FaceCamElement({ elementKey, element }: ElementProps) {
    const cam = element.kind === 'faceCam' ? element : null
    const { config } = useLayoutData()
    const obs = useLayoutObs()
    const { setSuppressed } = useSuppress()
    // Read once on mount: the element mounts when a stage that places it becomes active, so this is
    // the state that stage starts in. Editing `startWith` later does not flip a live element.
    const [showingResults, setShowingResults] = useState(() => cam?.startWith === 'results')

    const swapWith = cam?.swapWith ?? ''
    const canSwap = !!cam && swapWith !== '' && config.elements[swapWith]?.kind === 'resultsThin'
    // Without a valid target the camera is simply always up.
    const results = canSwap && showingResults
    const intervalSec = cam?.intervalSec ?? 0
    // 0 = switch mode: a swap latches until the next swap, and the interval timer is off (it
    // would otherwise leave the results up for good). Unset = the default duration.
    const latch = cam?.showSec === 0
    const showSec = cam?.showSec && cam.showSec > 0 ? cam.showSec : DEFAULT_SHOW_SEC
    const source = cam?.source?.trim() ?? ''

    useSceneEvent(elementKey, 'face_cam_swap', () => {
        if (canSwap) setShowingResults((v) => !v)
    })

    // Timers. Re-run on every state flip, which is what restarts them after a manual swap.
    useEffect(() => {
        if (!canSwap || latch) return
        if (showingResults) {
            const t = setTimeout(() => setShowingResults(false), showSec * 1000)
            return () => clearTimeout(t)
        }
        if (intervalSec > 0) {
            const t = setTimeout(() => setShowingResults(true), intervalSec * 1000)
            return () => clearTimeout(t)
        }
    }, [canSwap, latch, showingResults, intervalSec, showSec])

    // Suppression of the swap target while the camera is up; cleared on unmount / change. A LAYOUT
    // effect so the provider re-renders before paint: with a plain effect the results would show
    // for one frame over the camera on stage entry and on every swap back.
    useIsomorphicLayoutEffect(() => {
        setSuppressed(elementKey, canSwap && !results ? swapWith : null)
        return () => setSuppressed(elementKey, null)
    }, [setSuppressed, elementKey, canSwap, results, swapWith])

    // OBS: enabled while the camera is up. `desired` is a ref so reconnect re-asserts the latest.
    const desired = useRef(!results)
    desired.current = !results
    useEffect(() => {
        if (!obs || !source) return
        let cancelled = false
        async function apply(enabled: boolean) {
            try {
                if (!obs || !obs.isConnected()) return
                const scene = await obs.programScene()
                const item = await obs.resolveItem(scene, source)
                if (!item) {
                    console.info(`[faceCam ${elementKey}] "${source}" not found in scene "${scene}"`)
                    return
                }
                if (cancelled && enabled) return
                await obs.setSceneItemEnabled(item.scene, item.sceneItemId, enabled)
            } catch (e) {
                console.info(`[faceCam ${elementKey}] OBS call failed: ${String(e)}`)
            }
        }
        void apply(desired.current)
        const off = obs.onConnected(() => void apply(desired.current))
        return () => {
            cancelled = true
            off()
            // Element leaves the stage (or the source changes): the camera goes away with it.
            void apply(false)
        }
        // `results` is handled by the effect below so a swap does not blink through this cleanup.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [obs, source, elementKey])

    const first = useRef(true)
    useEffect(() => {
        if (first.current) {
            first.current = false
            return
        }
        if (!obs || !source) return
        const enabled = !results
        void (async () => {
            try {
                if (!obs.isConnected()) return
                const scene = await obs.programScene()
                const item = await obs.resolveItem(scene, source)
                if (item) await obs.setSceneItemEnabled(item.scene, item.sceneItemId, enabled)
            } catch (e) {
                console.info(`[faceCam ${elementKey}] OBS call failed: ${String(e)}`)
            }
        })()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [results])

    if (!cam || results) return null
    return (
        <div
            className="fcam-frame"
            style={{
                borderWidth: `${cam.borderWidth ?? DEFAULT_BORDER_WIDTH}px`,
                borderColor: cam.borderColor ?? DEFAULT_BORDER_COLOR,
                borderRadius: `${cam.radius ?? DEFAULT_RADIUS}px`,
                backgroundImage: `url("${cam.bgUrl?.trim() || DEFAULT_BG_URL}")`,
            }}
        />
    )
}
