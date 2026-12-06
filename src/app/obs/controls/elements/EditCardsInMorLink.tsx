'use client'

// Link to the planned show attached to the break's show in MOR, where scanned cards are renamed,
// repriced and removed. Renders nothing when the break has no planned show or the MOR URL is unset.

import {useEffect, useState} from 'react'
import {getEndpoints, postChecked} from '@/app/lib/backend'
import {MobAioLink} from '@/app/component/mobAioLink'

export default function EditCardsInMorLink({breakId}: { breakId: number }) {
    const [plannedShowId, setPlannedShowId] = useState<number | null>(null)

    useEffect(() => {
        let alive = true
        setPlannedShowId(null)
        postChecked<{ planned_show_id: number } | null>(getEndpoints().break_build, {break_id: breakId}).then((r) => {
            if (alive && !r.error && r.data) setPlannedShowId(r.data.planned_show_id)
        })
        return () => { alive = false }
    }, [breakId])

    if (plannedShowId === null) return null
    return <MobAioLink path={`/planned-shows/${plannedShowId}`} label="Edit cards in MOR"/>
}
