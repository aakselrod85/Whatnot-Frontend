// Builds the price cupboard picture from its pieces (XM_CUP) at a given row count and width.
//
// Height comes only from the rows. Width only ever goes where the art can take it, so nothing
// carved gets squashed: the plain middle of the big plaque STRETCHES (row), the garland either side
// of the crest REPEATS (top, so the bow stays centred and more Christmas lights come with it), and a
// plain strip of wood between each pillar and its door REPEATS like extra planks (base). Pillars,
// crest, bow, knobs and small plaques keep their shape. Every piece gets the same extra width, so
// the pillars line up.
//
// Runs in the browser (canvas), once per change of rows or width; the scene draws the result like
// any other image, and uses it as the mask for the cupboard's own light layers.

import {XM_CUP} from './assets'

// zones in piece px (all pieces are XM_CUP.w wide); `share` = how much of the extra width each takes
type Zone = {x0: number; x1: number; share: number; mode: 'stretch' | 'repeat'}
const ZONES: Record<'top' | 'row' | 'base', Zone[]> = {
    top: [{x0: 46, x1: 84, share: 0.5, mode: 'repeat'}, {x0: 204, x1: 240, share: 0.5, mode: 'repeat'}],
    row: [{x0: 70, x1: 176, share: 1, mode: 'stretch'}],
    base: [{x0: 46, x1: 56, share: 0.5, mode: 'repeat'}, {x0: 232, x1: 242, share: 0.5, mode: 'repeat'}],
}
// narrowest the zones allow: the base's two plank strips are 20 px together
export const CUP_WIDTH_MIN = 0.93
export const CUP_WIDTH_MAX = 1.8

/** Draws piece `img` (h px tall) into ctx at (ox, oy), `extra` px wider than the art. */
function drawWide(ctx: CanvasRenderingContext2D, img: CanvasImageSource, zones: Zone[], extra: number, ox: number, oy: number, h: number) {
    let src = 0, out = ox
    const copy = (sx: number, w: number, dx: number, flip: boolean) => {
        if (w <= 0) return
        if (!flip) { ctx.drawImage(img, sx, 0, w, h, dx, oy, w, h); return }
        ctx.save()
        ctx.translate(dx + w, oy)
        ctx.scale(-1, 1)
        ctx.drawImage(img, sx, 0, w, h, 0, 0, w, h)
        ctx.restore()
    }
    let given = 0 // extra px handed out so far: the last zone takes the rest, so every piece is exactly as wide
    zones.forEach((z, i) => {
        copy(src, z.x0 - src, out, false)
        out += z.x0 - src
        const add = i === zones.length - 1 ? extra - given : Math.round(extra * z.share)
        given += add
        const zw = z.x1 - z.x0, want = Math.max(0, zw + add)
        if (z.mode === 'stretch') {
            if (want > 0) ctx.drawImage(img, z.x0, 0, zw, h, out, oy, want, h)
        } else {
            // repeat the strip, every other copy mirrored so the joins are seamless; cropped to fit
            for (let done = 0, k = 0; done < want; k++) {
                const w = Math.min(zw, want - done), flip = k % 2 === 1
                copy(flip ? z.x1 - w : z.x0, w, out + done, flip)
                done += w
            }
        }
        out += want
        src = z.x1
    })
    copy(src, XM_CUP.w - src, out, false)
}

export type CupImages = {
    top: {day: CanvasImageSource; night: CanvasImageSource}
    row: {day: CanvasImageSource; night: CanvasImageSource}
    base: {day: CanvasImageSource; night: CanvasImageSource}
    lights: CanvasImageSource
}
export type CupPicture = {day: string; night: string; lights: string; w: number; h: number} // data URLs, art px

/** The whole cupboard at `rows` rows and `width` (share of the painted width), as PNG data URLs. */
export function composeCupboard(im: CupImages, rows: number, width: number): CupPicture {
    const C = XM_CUP
    const extra = Math.round(C.w * (Math.max(CUP_WIDTH_MIN, Math.min(CUP_WIDTH_MAX, width)) - 1))
    const w = C.w + extra
    const lap = C.topH - C.rowH // the top's own height above its row slot
    const h = lap + rows * C.rowH + C.baseH - C.rowH // the base's first rowH px is the last row's slot
    const slot0 = lap, baseY = lap + (rows - 1) * C.rowH
    const canvas = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
    const paint = (p: 'day' | 'night') => {
        const c = canvas(), g = c.getContext('2d')!
        for (let k = 0; k < rows; k++) drawWide(g, im.row[p], ZONES.row, extra, 0, slot0 + k * C.rowH, C.rowH)
        drawWide(g, im.base[p], ZONES.base, extra, 0, baseY, C.baseH)
        drawTop(g, im.top[p])
        return c.toDataURL('image/png')
    }
    // the top goes over the first row; with ONE row its capitals would sit on the base's feet, so
    // it fades out just under the garland
    const drawTop = (g: CanvasRenderingContext2D, img: CanvasImageSource) => {
        if (rows > 1) { drawWide(g, img, ZONES.top, extra, 0, 0, C.topH); return }
        const t = document.createElement('canvas'); t.width = w; t.height = C.topH
        const tg = t.getContext('2d')!
        drawWide(tg, img, ZONES.top, extra, 0, 0, C.topH)
        const fade = tg.createLinearGradient(0, 0, 0, C.topH)
        fade.addColorStop(0, '#000'); fade.addColorStop(0.806, '#000'); fade.addColorStop(0.839, 'rgba(0,0,0,0)')
        tg.globalCompositeOperation = 'destination-in'
        tg.fillStyle = fade
        tg.fillRect(0, 0, w, C.topH)
        g.drawImage(t, 0, 0)
    }
    const lc = canvas(), lg = lc.getContext('2d')!
    drawTop(lg, im.lights)
    return {day: paint('day'), night: paint('night'), lights: lc.toDataURL('image/png'), w, h}
}
