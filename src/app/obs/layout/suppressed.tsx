'use client'

// Layout-side suppression (faceCam): an element asks the render loop to skip another element's
// key while it is on screen. Owner-keyed — each owner holds at most one target — so an owner's
// unmount or config change clears exactly its own entry and never another owner's.

import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react'

type SuppressApi = { setSuppressed: (ownerKey: string, targetKey: string | null) => void }

const SuppressedSet = createContext<ReadonlySet<string>>(new Set())
const SuppressApiContext = createContext<SuppressApi>({ setSuppressed: () => {} })

export function SuppressProvider({ children }: { children: ReactNode }) {
    const [byOwner, setByOwner] = useState<Record<string, string>>({})
    const setSuppressed = useCallback((ownerKey: string, targetKey: string | null) => {
        setByOwner((prev) => {
            if ((prev[ownerKey] ?? null) === targetKey) return prev
            const next = { ...prev }
            if (targetKey === null) delete next[ownerKey]
            else next[ownerKey] = targetKey
            return next
        })
    }, [])
    const api = useMemo(() => ({ setSuppressed }), [setSuppressed])
    const set = useMemo(() => new Set(Object.values(byOwner)), [byOwner])
    return (
        <SuppressApiContext.Provider value={api}>
            <SuppressedSet.Provider value={set}>{children}</SuppressedSet.Provider>
        </SuppressApiContext.Provider>
    )
}

/** For an element that suppresses another one. */
export function useSuppress(): SuppressApi {
    return useContext(SuppressApiContext)
}

/** For the render loop: the element keys to skip. */
export function useSuppressed(): ReadonlySet<string> {
    return useContext(SuppressedSet)
}
