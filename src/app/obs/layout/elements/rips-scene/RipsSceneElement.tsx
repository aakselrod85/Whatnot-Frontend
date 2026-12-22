'use client'

// The `ripsScene` registry component (rips-scene-plan.md §5). All the drawing is the shared pure
// renderer in ../../../rips_scene/RipsScene.tsx (also used by /obs/setup/rips_scene); this wrapper
// only turns the element's opaque `recipe` blob into a complete recipe and hands over the box size.
// Layout data is read only for the Christmas cupboard: the series' price ranges (same needs as
// `priceSign`, see needs.ts) are passed to the scene, which draws them on the plaques.
//
// `theme: 'christmas'` swaps in the North Pole scene (rips_scene/christmas); anything else,
// including every element stored before the field existed, renders RipsScene exactly as before.

import { useMemo } from 'react'
import type { ElementProps } from '../../registry'
import { RipsScene } from '../../../rips_scene/RipsScene'
import { mergeRecipe } from '../../../rips_scene/recipe'
import { ChristmasScene } from '../../../rips_scene/christmas/ChristmasScene'
import { useLayoutData } from '../../useLayoutData'
import { rangeLabel } from '@/app/lib/priceRange'
import type { CupPrice } from '../../../rips_scene/christmas/ChristmasScene'
import { mergeChristmas, readTheme } from '../../../rips_scene/christmas/recipe'

export function RipsSceneElement({ element, box }: ElementProps) {
    const isScene = element.kind === 'ripsScene'
    const raw = isScene ? element.recipe : undefined
    const rawXm = isScene ? element.christmas : undefined
    const theme = readTheme(isScene ? element.theme : undefined)
    const recipe = useMemo(() => mergeRecipe(raw), [raw])
    const christmas = useMemo(() => mergeChristmas(rawXm), [rawXm])
    const { seriesPriceRanges } = useLayoutData()
    const prices = useMemo<CupPrice[]>(
        () => seriesPriceRanges.map((r) => ({ id: r.id, label: rangeLabel(r), count: r.count })),
        [seriesPriceRanges],
    )
    if (!isScene) return null
    if (theme === 'christmas') return <ChristmasScene w={box.w} h={box.h} recipe={christmas} prices={prices} />
    return <RipsScene w={box.w} h={box.h} recipe={recipe} />
}
