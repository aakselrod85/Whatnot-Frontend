'use client'

// Settings for `faceCam`. Every write is `onPatchElement` (config only, no backend setting, so no
// `useSettingWrite`). The OBS source picker is copied from ObsToggleSettings (single value instead
// of a list). "Swap now" fires the `face_cam_swap` scene event through `onFireCue`, the same
// durable-cue path the Actions strip and the Stream Deck use.

import { useEffect, useRef, useState } from 'react'
import { getEndpoints, postMultipart } from '@/app/lib/backend'
import type { LayoutImage } from '@/app/entity/entities'
import LayoutImageGallery from './LayoutImageGallery'
import type { DurableCue, Element, LayoutConfig } from '@/app/obs/layout/schema'
import type { MyOBSWebsocket } from '@/app/entity/my_obs_websocket'
import type { PatchElement } from './ElementBlock'
import { ColorField } from './TickerSettings'

// Same limits as ImageBoxSettings (copied, per ADDING_AN_ELEMENT.md's copy rule).
const MAX_FILE_BYTES = 10 * 1024 * 1024
const ACCEPT = 'image/png,image/jpeg,image/gif,image/webp'

type Props = {
    channelId: number
    elementKey: string
    element: Element
    config: LayoutConfig
    onPatchElement: PatchElement
    onFireCue?: (cue: DurableCue) => void
    obs: MyOBSWebsocket | null
    isConnected: boolean
}

export default function FaceCamSettings({ channelId, elementKey, element, config, onPatchElement, onFireCue, obs, isConnected }: Props) {
    const cam = element.kind === 'faceCam' ? element : null
    const source = cam?.source ?? ''
    const [sourceNames, setSourceNames] = useState<string[]>([])
    const [draft, setDraft] = useState(source)

    function refreshSources() {
        if (!obs || !isConnected) {
            setSourceNames([])
            return
        }
        obs.getProgramSceneItemNames().then(setSourceNames).catch(() => setSourceNames([]))
    }
    useEffect(() => {
        refreshSources()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isConnected, obs])
    useEffect(() => setDraft(source), [source])

    // Backdrop image: upload + per-channel gallery, copied from ImageBoxSettings (same endpoint,
    // so an upload here also lands in the channel's gallery).
    const [galleryOpen, setGalleryOpen] = useState(false)
    const [uploading, setUploading] = useState(false)
    const [uploadError, setUploadError] = useState<string | null>(null)
    const fileInputRef = useRef<HTMLInputElement>(null)

    if (!cam) return null

    async function upload() {
        const file = fileInputRef.current?.files?.[0]
        if (!file) return
        if (file.size > MAX_FILE_BYTES) {
            setUploadError('File is too large — max 10 MB.')
            return
        }
        setUploadError(null)
        setUploading(true)
        try {
            let width = 0
            let height = 0
            try {
                const bmp = await createImageBitmap(file)
                width = bmp.width
                height = bmp.height
                bmp.close()
            } catch {
                // Measurement failed — the backend still accepts 0/0.
            }
            const form = new FormData()
            form.append('file', file)
            form.append('channel_id', String(channelId))
            form.append('name', '')
            form.append('width', String(width))
            form.append('height', String(height))
            const result = await postMultipart(getEndpoints().layout_image_upload, form)
            if (result && typeof result.url === 'string') {
                onPatchElement(elementKey, { bgUrl: result.url })
                if (fileInputRef.current) fileInputRef.current.value = ''
            } else {
                setUploadError('Upload failed.')
            }
        } catch (e) {
            setUploadError(e instanceof Error ? e.message : 'Upload failed.')
        } finally {
            setUploading(false)
        }
    }

    function patch(p: Record<string, unknown>) {
        onPatchElement(elementKey, p)
    }
    function setSource(v: string) {
        const t = v.trim()
        patch({ source: t === '' ? undefined : t })
    }
    // Empty input = unset; otherwise a number >= 0.
    function numField(label: string, field: 'intervalSec' | 'showSec' | 'borderWidth' | 'radius', placeholder: string) {
        return (
            <div>
                <label className="form-label mb-0 small">{label}</label>
                <input
                    type="number"
                    min={0}
                    className="form-control form-control-sm"
                    style={{ width: '120px' }}
                    placeholder={placeholder}
                    value={cam?.[field] ?? ''}
                    onChange={(e) => {
                        const n = parseFloat(e.target.value)
                        patch({ [field]: e.target.value === '' || !Number.isFinite(n) || n < 0 ? undefined : n })
                    }}
                />
            </div>
        )
    }

    const thinKeys = Object.entries(config.elements)
        .filter(([, el]) => el.kind === 'resultsThin')
        .map(([k]) => k)
    const swapWith = cam.swapWith ?? ''
    const extraSource = source && !sourceNames.includes(source) ? source : null

    return (
        <div className="d-flex flex-column gap-2">
            <div>
                <label className="form-label mb-0 small">OBS source (camera)</label>
                <div className="d-flex align-items-center gap-2">
                    <select
                        className="form-select form-select-sm"
                        style={{ width: '220px' }}
                        disabled={sourceNames.length === 0}
                        value={source}
                        onChange={(e) => setSource(e.target.value)}
                    >
                        <option value="">
                            {sourceNames.length === 0 ? (isConnected ? 'No scene items found' : 'Connect to OBS to choose') : 'None'}
                        </option>
                        {extraSource && <option value={extraSource}>{`${extraSource} (not in program scene)`}</option>}
                        {sourceNames.map((n) => (
                            <option key={n} value={n}>
                                {n}
                            </option>
                        ))}
                    </select>
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={refreshSources}>
                        Refresh
                    </button>
                </div>
                <input
                    type="text"
                    className="form-control form-control-sm mt-1"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={(e) => setSource(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                    }}
                />
            </div>

            <div>
                <label className="form-label mb-0 small">Swap with</label>
                <select
                    className="form-select form-select-sm"
                    style={{ width: '220px' }}
                    value={swapWith}
                    onChange={(e) => patch({ swapWith: e.target.value === '' ? undefined : e.target.value })}
                >
                    <option value="">None</option>
                    {swapWith && !thinKeys.includes(swapWith) && <option value={swapWith}>{`${swapWith} (missing)`}</option>}
                    {thinKeys.map((k) => (
                        <option key={k} value={k}>
                            {k}
                        </option>
                    ))}
                </select>
            </div>

            <div>
                <label className="form-label mb-0 small">Start with</label>
                <select
                    className="form-select form-select-sm"
                    style={{ width: '220px' }}
                    value={cam.startWith === 'results' ? 'results' : 'camera'}
                    onChange={(e) => patch({ startWith: e.target.value === 'results' ? 'results' : undefined })}
                >
                    <option value="camera">Face camera</option>
                    <option value="results">Results</option>
                </select>
            </div>

            <div className="d-flex flex-wrap gap-3">
                {numField('Interval (sec, 0 = off)', 'intervalSec', '0')}
                {numField('Show duration (sec, 0 = switch)', 'showSec', '10')}
                {numField('Border width (px)', 'borderWidth', '6')}
                {numField('Radius (px)', 'radius', '0')}
            </div>
            <div>
                <label className="form-label mb-0 small">Border colour</label>
                <ColorField key={cam.borderColor ?? ''} value={cam.borderColor ?? '#d4af37'} onCommit={(c) => patch({ borderColor: c })} />
            </div>

            <div>
                <label className="form-label mb-0 small">Background image</label>
                <div className="d-flex flex-wrap align-items-center gap-2">
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept={ACCEPT}
                        className="form-control form-control-sm"
                        style={{ maxWidth: 220 }}
                        disabled={uploading}
                    />
                    <button type="button" className="btn btn-sm btn-outline-primary text-nowrap" disabled={uploading} onClick={upload}>
                        {uploading ? 'Uploading…' : 'Upload'}
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-secondary text-nowrap" onClick={() => setGalleryOpen(true)}>
                        Gallery
                    </button>
                    {cam.bgUrl && (
                        <button type="button" className="btn btn-sm btn-outline-danger text-nowrap" onClick={() => patch({ bgUrl: undefined })}>
                            Remove
                        </button>
                    )}
                </div>
                {uploadError && <div className="small text-danger">{uploadError}</div>}
                <div className="small text-secondary text-break">
                    {cam.bgUrl ? cam.bgUrl.split('/').pop() : 'No image chosen — the sample backdrop is shown.'}
                </div>
                {cam.bgUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cam.bgUrl} alt="" style={{ maxWidth: 160, maxHeight: 120, marginTop: 4 }} />
                )}
                {galleryOpen && (
                    <LayoutImageGallery
                        channelId={channelId}
                        currentUrl={cam.bgUrl || undefined}
                        onSelect={(img: LayoutImage) => patch({ bgUrl: img.url })}
                        onClose={() => setGalleryOpen(false)}
                    />
                )}
            </div>

            <div>
                <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    disabled={!onFireCue}
                    onClick={() => onFireCue?.({ kind: 'event', name: 'face_cam_swap' })}
                >
                    Swap now
                </button>
            </div>

            <div className="small text-secondary">
                The camera source must be chroma-keyed and sit ABOVE the browser source in OBS; this element paints
                the backdrop behind it. The results element needs its own box on this stage (usually the same one). Don&apos;t also list this
                camera source in an &quot;OBS visibility&quot; element on the same stage.
            </div>
        </div>
    )
}
