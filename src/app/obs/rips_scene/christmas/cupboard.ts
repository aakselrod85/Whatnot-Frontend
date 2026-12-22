// Builds the price cupboard picture from its pieces (XM_CUP) at a given row count and row height.
//
// Each row of plaques can be taller or shorter than painted: only the plain middle band of the
// plaques stretches (between the rivets), so the gold frames, rivets, pillars and seams keep their
// shape, and the whole cupboard grows or shrinks to fit. Stacking, top to bottom: the top (its last
// rowH px lay the first row's pillar capitals over the first row), the rows, then the base (its first
// rowH px lay the last row's pillar feet over the BOTTOM of the last row).
//
// Runs in the browser (canvas), once per change of rows or row height; the scene draws the result
// like any other image (at the cupboard's size) and uses it as the mask for its own light layers.

import {XM_CUP} from './assets'

// the stretchable band of a row, in row px: plain plaque between the top and bottom rivets
const BAND0 = 13, BAND1 = 27
export const CUP_ROWH_MIN = 0.7 // 27 px: the band keeps 3 of its 14 px
export const CUP_ROWH_MAX = 1.8
export const CUP_ROWS_MAX = 12

// Where the plaques sit inside a row, in row/art px (measured on cup-row-day.webp, 284 x 38): the
// big cream plaque, the small one, and how far below the row's middle the plaques' centre is. The
// shift holds when a row is stretched, since only the middle band stretches.
export const CUP_PLAQUE = {label: {x0: 53, x1: 192}, count: {x0: 203, x1: 233}, centreShift: 2.5}

export type CupImages = {
    top: {day: CanvasImageSource; night: CanvasImageSource}
    row: {day: CanvasImageSource; night: CanvasImageSource}
    base: {day: CanvasImageSource; night: CanvasImageSource}
    lights: CanvasImageSource
}
export type CupPicture = {day: string; night: string; lights: string; w: number; h: number; rows: number; rowH: number} // data URLs, art px; rowH = one row's height in this picture

/** The whole cupboard at `rows` rows, each `rowH` times its painted height, as PNG data URLs. */
export function composeCupboard(im: CupImages, rows: number, rowH: number): CupPicture {
    const C = XM_CUP, w = C.w
    const RH = Math.round(C.rowH * Math.max(CUP_ROWH_MIN, Math.min(CUP_ROWH_MAX, rowH)))
    const band = BAND1 - BAND0 + (RH - C.rowH) // the band's new height
    const lap = C.topH - C.rowH // the top's own height above its row slot
    const h = lap + rows * RH + C.baseH - C.rowH
    const baseY = lap + rows * RH - C.rowH
    const canvas = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
    const row = (g: CanvasRenderingContext2D, img: CanvasImageSource, y: number) => {
        g.drawImage(img, 0, 0, w, BAND0, 0, y, w, BAND0)
        g.drawImage(img, 0, BAND0, w, BAND1 - BAND0, 0, y + BAND0, w, band)
        g.drawImage(img, 0, BAND1, w, C.rowH - BAND1, 0, y + BAND0 + band, w, C.rowH - BAND1)
    }
    // the top goes over the first row; with ONE row its capitals would sit on the base's feet, so
    // it fades out just under the garland
    const top = (g: CanvasRenderingContext2D, img: CanvasImageSource) => {
        if (rows > 1) { g.drawImage(img, 0, 0); return }
        const t = document.createElement('canvas'); t.width = w; t.height = C.topH
        const tg = t.getContext('2d')!
        tg.drawImage(img, 0, 0)
        const fade = tg.createLinearGradient(0, 0, 0, C.topH)
        fade.addColorStop(0, '#000'); fade.addColorStop(0.806, '#000'); fade.addColorStop(0.839, 'rgba(0,0,0,0)')
        tg.globalCompositeOperation = 'destination-in'
        tg.fillStyle = fade
        tg.fillRect(0, 0, w, C.topH)
        g.drawImage(t, 0, 0)
    }
    const paint = (p: 'day' | 'night') => {
        const c = canvas(), g = c.getContext('2d')!
        for (let k = 0; k < rows; k++) row(g, im.row[p], lap + k * RH)
        g.drawImage(im.base[p], 0, baseY)
        top(g, im.top[p])
        return c.toDataURL('image/png')
    }
    const lc = canvas()
    top(lc.getContext('2d')!, im.lights)
    return {day: paint('day'), night: paint('night'), lights: lc.toDataURL('image/png'), w, h, rows, rowH: RH}
}
