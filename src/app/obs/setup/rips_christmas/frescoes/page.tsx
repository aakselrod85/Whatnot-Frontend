'use client'

// All Christmas frescoes (the christmas_auto tile set's flip-art backs), listed by the same API the
// board uses, so a file dropped into public/images/rips_board/FlippedArtChristmas/ shows up here too.
// Each is drawn over the ice board as on the stream. Nothing here is saved; no backend calls.

import {useEffect, useState} from 'react'
import type {FlipArtResponse} from '@/pages/api/flip-art'

export default function ChristmasFrescoesPage() {
    const [files, setFiles] = useState<string[] | null>(null)
    const [open, setOpen] = useState<string | null>(null)
    useEffect(() => {
        fetch('/api/flip-art?set=christmas').then((r) => r.json()).then((j: FlipArtResponse) => setFiles(j.files)).catch(() => setFiles([]))
    }, [])
    const name = (src: string) => decodeURIComponent(src.split('/').pop() ?? '').replace(/\.\w+$/, '')
    return (
        <div style={{padding: 20, background: '#14161c', color: '#e8eaf0', minHeight: '100vh'}}>
            <h1 style={{fontSize: 20, margin: '0 0 4px'}}>Christmas frescoes ({files?.length ?? '…'})</h1>
            <p style={{fontSize: 13, opacity: 0.75, margin: '0 0 16px'}}>
                What sold cells reveal with the Christmas tile set: one is picked at random per page load. Shown on the ice board. Click one to see it large.{' '}
                <a href="/obs/setup/rips_christmas" style={{color: '#9cc7ff'}}>Back to the scene preview</a>
            </p>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(460px, 1fr))', gap: 16}}>
                {files?.map((src, i) => (
                    <button key={src} type="button" onClick={() => setOpen(src)} style={{all: 'unset', cursor: 'zoom-in'}}>
                        <div style={{fontSize: 13, opacity: 0.8, marginBottom: 6}}>{i + 1} · {name(src)}</div>
                        <div style={{padding: '3.5%', background: "url('/images/rips_board/BoardSeparateIce.png') 0 0 / 100% 100%"}}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- static preview of public art */}
                            <img src={src} alt={name(src)} style={{display: 'block', width: '100%'}}/>
                        </div>
                    </button>
                ))}
            </div>
            {open && (
                <div onClick={() => setOpen(null)} style={{position: 'fixed', inset: 0, background: '#000d', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'zoom-out', padding: 24}}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- static preview of public art */}
                    <img src={open} alt={name(open)} style={{maxWidth: '100%', maxHeight: '100%'}}/>
                </div>
            )}
        </div>
    )
}
