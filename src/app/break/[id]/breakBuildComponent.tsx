'use client'

import React, {FC, useEffect, useState} from "react";
import {getEndpoints, postChecked} from "@/app/lib/backend";
import {MobAioLink} from "@/app/component/mobAioLink";

// What the break gets from the planned show attached to its show in MOB AIO (see series-to-build-plan.md).
interface BreakBuild {
    planned_show_id: number
    title: string
    break_number: number | null
    cards: number
    taken: number
}

export const BreakBuildComponent: FC<{breakId: number}> = ({breakId}) => {
    const [build, setBuild] = useState<BreakBuild | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [loaded, setLoaded] = useState(false)

    useEffect(() => {
        let alive = true
        const load = () => postChecked<BreakBuild | null>(getEndpoints().break_build, {break_id: breakId}).then((r) => {
            if (!alive) return
            setError(r.error)
            setBuild(r.error ? null : r.data ?? null)
            setLoaded(true)
        })
        load()
        const timer = setInterval(load, 30000)
        return () => { alive = false; clearInterval(timer) }
    }, [breakId])

    return (
        <div>
            <div>Planned show (MOB AIO):</div>
            {!loaded && <span className="text-muted small">Loading…</span>}
            {loaded && error && <span className="text-danger small">{error}</span>}
            {loaded && !error && !build && (
                <span className="text-muted small">None attached. Attach one on the shows page in MOB AIO.</span>
            )}
            {loaded && !error && build && (
                <div className="d-flex align-items-center gap-2 flex-wrap">
                    <span className="badge bg-success">{build.title}</span>
                    <span className="small">
                        {build.break_number !== null ? `Break ${build.break_number}` : 'Not matched to a planned break'}
                        {' · '}{build.cards} cards, {build.taken} taken
                    </span>
                    {build.cards > 0
                        ? <span className="text-muted small">The cards board uses these cards, not the series.</span>
                        : <span className="text-muted small">No scanned cards for this break; the cards board uses the series.</span>}
                    <MobAioLink path={`/planned-shows/${build.planned_show_id}`} label="Edit cards in MOR"/>
                </div>
            )}
        </div>
    )
}
