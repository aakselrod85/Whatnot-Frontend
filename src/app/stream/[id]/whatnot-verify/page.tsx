'use client'

import {MobAioLink} from "@/app/component/mobAioLink";

export default function Page({params}: {params: {id: string}}) {
    const streamId = parseInt(params.id)
    return (
        <main className="container mt-4">
            <p>Reconciliation now lives in MOR.</p>
            <MobAioLink path={`/shows/${streamId}`} label="Open the show in MOR"/>
        </main>
    )
}
