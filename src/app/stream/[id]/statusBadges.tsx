'use client'

import React from "react";

const streamColors: Record<string, string> = {
    planned: 'bg-secondary', live: 'bg-success', ended: 'bg-dark border border-secondary', failed_to_verify: 'bg-danger', verified: 'bg-primary',
}
export function StreamStatusBadge({status}: {status?: string}) {
    if (!status) return null
    return <span className={`badge ${streamColors[status] ?? 'bg-secondary'}`}>{status === 'failed_to_verify' ? 'Failed to verify' : status}</span>
}
