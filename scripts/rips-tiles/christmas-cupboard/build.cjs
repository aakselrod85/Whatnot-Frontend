// Takes the price cupboard out of the Christmas scene art and cuts it into stackable pieces.
// Run from the repo root: node scripts/rips-tiles/christmas-cupboard/build.cjs
//
// Reads the ORIGINAL art (with the cupboard) from ./source and writes to public/images/rips_scene/christmas:
//   plate-day / plate-night  the scene with the cupboard erased (quilted from the same rows beside it)
//   lights                   the Christmas lights minus the cupboard garland's bulbs
//   bg-mask / mountain-mask  the hole filled the same way as the plate; scene-alpha rebuilt from the plate
// The plates and masks also get the far ridge beside the banners put back (see `mend` below).
//   cup-top-*   crest, garland and the FIRST row's pillars (capitals), plaque area cut out
//   cup-row-*   one row of plaques (the middle row of the original), repeated 1-4 times
//   cup-base-*  the LAST row's pillars (feet), the counter and the doors, plaque area cut out
//   cup-lights  the garland's bulbs, positioned like cup-top
// All pieces share one width and left edge (CUP.x), and art px = image px. Geometry: ./README in
// src/app/obs/rips_scene/christmas (CUP in assets.ts must match the numbers below).
const sharp = require(process.cwd() + '/node_modules/sharp')
const path = require('path')
const SRC = path.join(__dirname, 'source')
const OUT = path.join(process.cwd(), 'public/images/rips_scene/christmas')
const W = 1080, H = 498

// cupboard geometry, art px (measured: plaque rows repeat every 38 px; dark seams at y 271/309/347)
const X0 = 400, X1 = 684, CW = X1 - X0 // piece columns
const TOP = 148 // top piece starts here (crest top is 156)
const ROW0 = 234, PITCH = 38 // first row slot; slots are [234,272) [272,310) [310,348)
const BOTTOM = 476 // base piece ends here (cupboard foot is 471)
const IN0 = 446, IN1 = 648 // plaque area between the pillars: cut out of the top and base slots
const GARLAND = 244 // inside the plaque area the top piece keeps only what is above this (garland tips)

const raw = async (f) => {
    const {data} = await sharp(path.join(SRC, f)).resize(W, H, {fit: 'fill'}).ensureAlpha().raw().toBuffer({resolveWithObject: true})
    return data
}
// lossless, like the original art: the stream must stay sharp
const save = (buf, w, h, name) =>
    sharp(buf, {raw: {width: w, height: h, channels: 4}}).webp({lossless: true, effort: 6}).toFile(path.join(OUT, name))

;(async () => {
    const mask = await raw('cabinet-mask.webp')
    const m = new Float32Array(W * H)
    for (let i = 0; i < W * H; i++) m[i] = (mask[i * 4] / 255) * (mask[i * 4 + 3] / 255)
    // cutting matte: the cupboard grown a little with a soft edge (the garland and outline sit just outside the mask)
    const grow = (r, k) => {
        const g = new Float32Array(W * H)
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            let v = 0
            for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
                const yy = y + dy, xx = x + dx
                if (yy < 0 || yy >= H || xx < 0 || xx >= W) continue
                v = Math.max(v, m[yy * W + xx] * (1 - Math.hypot(dx, dy) / k))
            }
            g[y * W + x] = Math.min(1, v * 1.4)
        }
        return g
    }
    const hole = grow(6, 8) // for erasing: a little wider, so no outline is left behind
    // The old mask is a loose box: lake, mountain and snow show round the cupboard inside it. Key them
    // out of the pieces: flood in from outside the mask through BACKGROUND-coloured pixels (bluish, or
    // the blue-white snow); wood, gold, plaques, garland and bow are not blue, so the fill stops at the
    // cupboard's real edge. From the day paint (the night paint is the same pixels, re-coloured).
    const day0 = await raw('plate-day.webp')
    const isBg = (i) => {
        const r = day0[i * 4], g = day0[i * 4 + 1], b = day0[i * 4 + 2]
        return b - r > 14 || (b >= r && b >= g - 4 && r > 175) // blue sky/lake/mountain, or blue-white snow
    }
    const bg = new Uint8Array(W * H), stack = []
    const grown = grow(3, 4.5)
    for (let i = 0; i < W * H; i++) if (grown[i] <= 0) { bg[i] = 1; stack.push(i) }
    while (stack.length) {
        const i = stack.pop(), x = i % W
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
            if (j < 0 || j >= W * H || bg[j] || !isBg(j)) continue
            bg[j] = 1; stack.push(j)
        }
    }
    // matte = inside the grown mask and not background, without stray specks of snow or stone (pieces
    // under 60 px), softened by one px
    const hard = new Float32Array(W * H), seen = new Uint8Array(W * H)
    const keep = []
    for (let s0 = 0; s0 < W * H; s0++) {
        if (bg[s0] || seen[s0]) continue
        const comp = [s0]; seen[s0] = 1
        for (let k = 0; k < comp.length; k++) {
            const i = comp[k], x = i % W
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const xx = x + dx, j = i + dy * W + dx
                if ((!dx && !dy) || xx < 0 || xx >= W || j < 0 || j >= W * H || bg[j] || seen[j]) continue
                seen[j] = 1; comp.push(j)
            }
        }
        if (comp.length >= 60) keep.push(comp) // the body, and the finials that the garland cuts off it
    }
    for (const comp of keep) for (const i of comp) {
        const x = i % W, y = (i - x) / W
        // a lump of trampled snow against the left foot: grey/white there is snow, not wood
        if (y >= 440 && (x < 410 || x > 676 || (x < 426 && day0[i * 4] - day0[i * 4 + 2] < 18))) continue
        hard[i] = 1
    }
    const cut = new Float32Array(W * H)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let v = 0, n = 0
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const yy = y + dy, xx = x + dx
            if (yy < 0 || yy >= H || xx < 0 || xx >= W) continue
            v += hard[yy * W + xx] * (dx || dy ? 1 : 2); n += dx || dy ? 1 : 2
        }
        cut[y * W + x] = hard[y * W + x] ? Math.min(1, (v / n) * 1.3) : (v / n) * 0.6
    }

    // ---- erase the cupboard from an RGBA image (plates, masks). The background behind it is horizontal
    // bands (mountain, forest, shore, lake, snow), so the hole is quilted from random blocks taken from
    // the SAME rows beside the cupboard, randomly flipped and blended softly where they overlap. Source
    // ranges miss the little houses, the village, the banner, the campfire steam, the logs and the
    // mailbox. The mountain (only the crest reaches it) is cloned from the slopes beside it. Seeded:
    // every run, and the plates and masks, get the same blocks.
    const HX0 = 396, HX1 = 692, MTN = 205 // hole columns; mountain above MTN
    const SOURCES = (y) => // allowed source column ranges [x0, x1) for row y
        y < 258 ? [[356, 400]] // forest, between the little houses and the cupboard
        : y < 282 ? [[300, 400], [692, 780]] // shore
        : y < 352 ? [[348, 400], [692, 714]] // lake, clear of the steam and the mailbox
        : y < 404 ? [[346, 398], [692, 714]] // lake edge and snow mounds, above the logs
        : [[692, 748]] // front snow: under the mailbox, left of its pole (the left side has the logs and fire rocks)
    // front snow blocks may come from a few rows higher or lower, so footprints don't line up in rows
    const JIT = (y) => (y >= 404 ? 10 : 0)
    const FRONT_Y0 = 422, FRONT_Y1 = 478 // rows of that patch: below the mailbox's red base
    const BS = 24, ST = 16 // block size and step (8 px overlap)
    let seed = 7
    const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296)
    const blocks = []
    for (let by = MTN - 8; by < H; by += ST) for (let bx = HX0 - 8; bx < HX1; bx += ST) {
        const ranges = SOURCES(Math.min(H - 1, by + BS / 2)).filter(([x0, x1]) => x1 - x0 >= BS)
        const [x0, x1] = ranges[Math.floor(rnd() * ranges.length)]
        const j = JIT(by + BS / 2), dy = j ? Math.round((rnd() * 2 - 1) * j) : 0
        blocks.push({bx, by, sx: x0 + Math.floor(rnd() * (x1 - x0 - BS + 1)), sy: j ? Math.max(FRONT_Y0, Math.min(FRONT_Y1 - BS, by + dy)) : by, flip: rnd() < 0.5})
    }
    const tent = (t) => Math.min(1, (t + 0.5) / 8, (BS - t - 0.5) / 8)
    const erase = (img) => {
        const acc = new Float32Array(W * H * 4), wsum = new Float32Array(W * H)
        for (const {bx, by, sx, sy, flip} of blocks) for (let dy = 0; dy < BS; dy++) for (let dx = 0; dx < BS; dx++) {
            const x = bx + dx, y = by + dy
            if (y < 0 || y >= H || x < 0 || x >= W) continue
            const yy = Math.max(0, Math.min(H - 1, sy + dy))
            const w = tent(dx) * tent(dy), j = (yy * W + sx + (flip ? BS - 1 - dx : dx)) * 4
            for (let c = 0; c < 4; c++) acc[(y * W + x) * 4 + c] += img[j + c] * w
            wsum[y * W + x] += w
        }
        const out = Buffer.from(img)
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const a = hole[y * W + x]
            if (a <= 0) continue
            const i = (y * W + x) * 4, src = [0, 0, 0, 0]
            // mountain: the same row from the slopes beside it; fades into the quilt over 10 rows
            const k = Math.min(1, Math.max(0, (y - (MTN - 2)) / 10))
            const j = (y * W + (x < 542 ? x - 140 : x + 140)) * 4
            for (let c = 0; c < 4; c++) {
                const q = wsum[y * W + x] > 0 ? acc[i + c] / wsum[y * W + x] : img[j + c]
                src[c] = img[j + c] * (1 - k) + q * k
            }
            for (let c = 0; c < 4; c++) out[i + c] = Math.round(img[i + c] * (1 - a) + src[c] * a)
        }
        return out
    }

    // ---- a piece: rows [y0,y1) of the art, cut by the matte, plaque area removed below `inFrom`
    const piece = (img, y0, y1, inFrom, inTo) => {
        const h = y1 - y0, out = Buffer.alloc(CW * h * 4)
        for (let y = y0; y < y1; y++) for (let x = X0; x < X1; x++) {
            const i = (y * W + x) * 4, o = ((y - y0) * CW + (x - X0)) * 4
            let a = cut[y * W + x]
            if (x >= IN0 && x < IN1 && y >= inFrom && y < inTo) a = 0
            for (let c = 0; c < 3; c++) out[o + c] = img[i + c]
            out[o + 3] = Math.round(img[i + 3] * a)
        }
        return {buf: out, h}
    }


    // ---- mend the sky matte beside the banners. The far ridge used to run on from the mountain's foot
    // behind both banners to the posts, but the sky cut-out took a box out of it on either side of each
    // banner: the mountain ended in a straight vertical edge and only torn streaks of the ridge's crest
    // were left, with the sky (and at night the clouds) showing through under them. Put the slope back:
    // take the crest the streaks still trace (gaps bridged, stray specks ignored) and fill everything
    // under it with mountain from the SAME rows a little further in. One map of (pixel <- pixel) made
    // from the day paint, used for both plates and for the two masks, so they all agree.
    const MEND_Y0 = 160, MEND_Y1 = 214 // below this the art is solid forest
    const MEND_FROM = 228, MEND_SLOPE = 0.5 // solid mountain starts here on the left; the ridge's own fall, px per px
    // [first col, last col] of each gap. `near`: the side the ridge comes from ('hi' = its last col, 'lo'
    // = its first); `foot`: that side is the mountain's cut edge, so the ridge starts at its height.
    const POCKETS = [
        {x0: 84, x1: 112, near: 'hi'}, {x0: 194, x1: 226, near: 'hi', foot: true},
        {x0: 854, x1: 885, near: 'lo', foot: true}, {x0: 968, x1: 996, near: 'lo'},
    ]
    const mendMap = [] // [target index, source index, alpha]
    const mendCols = [] // [x, crest y]: the mended ridge's columns, for the masks
    for (const P of POCKETS) {
        const n = P.x1 - P.x0 + 1, solid = (x, y) => day0[(y * W + x) * 4 + 3] >= 128
        const topOf = (x) => { let y = MEND_Y0; while (y < MEND_Y1 && !solid(x, y)) y++; return y }
        let crest = Array.from({length: n}, (_, k) => topOf(P.x0 + k))
        const run = (a, r, f) => a.map((_, k) => f(...a.slice(Math.max(0, k - r), k + r + 1)))
        crest = run(run(crest, 4, Math.min), 4, Math.max) // bridge the gaps between the streaks
        crest = run(run(crest, 4, Math.max), 4, Math.min) // drop specks narrower than the window
        // no cliffs: from any point the ridge falls away at most at its own slope, both ways, and at
        // the mountain's cut edge it carries on from the mountain's height
        const hi = P.near === 'hi'
        let prev = P.foot ? topOf(hi ? P.x1 + 1 : P.x0 - 1) : MEND_Y1
        for (let s = 0; s < n; s++) { const k = hi ? n - 1 - s : s; prev = crest[k] = Math.min(crest[k], prev + MEND_SLOPE) }
        prev = MEND_Y1
        for (let s = 0; s < n; s++) { const k = hi ? s : n - 1 - s; prev = crest[k] = Math.min(crest[k], prev + MEND_SLOPE) }
        for (let k = 0; k < n; k++) mendCols.push([P.x0 + k, Math.round(crest[k])])
        // the masks fade out over a few columns at the mountain's old cut edge: cover that seam too
        if (P.foot) for (let g = 1; g <= 16; g++) { const x = hi ? P.x1 + g : P.x0 - g; mendCols.push([x, topOf(x)]) }
        for (let k = 0; k < n; k++) for (let y = Math.round(crest[k]); y < MEND_Y1; y++) {
            const x = P.x0 + k, i = y * W + x
            if (day0[i * 4 + 3] === 255) continue
            // the same rows of the mountain's left foot, as far in as this pixel is from the near side
            // (the right side's own foot is under the village's chimney smoke)
            let sx = MEND_FROM + (hi ? P.x1 - x : x - P.x0)
            for (let g = 0; g < 80 && day0[(y * W + sx) * 4 + 3] < 255; g++) sx++
            if (day0[(y * W + sx) * 4 + 3] < 255) continue
            mendMap.push([i, y * W + sx, y === Math.round(crest[k]) ? 150 : 255])
        }
    }
    const mend = (img) => {
        const out = Buffer.from(img)
        for (const [i, s, a] of mendMap) {
            for (let c = 0; c < 3; c++) out[i * 4 + c] = img[s * 4 + c]
            out[i * 4 + 3] = Math.max(img[i * 4 + 3], a)
        }
        return out
    }
    // the masks ("this is mountain", "clouds may pass here") stopped at the same cut edge: under the
    // mended crest they take the value the mask has on the same row well inside the mountain, so its
    // fade-out at the bottom carries straight across
    const MASK_REF_X = 300
    const mendMask = (img) => {
        const out = Buffer.from(img)
        for (const [x, y0] of mendCols) for (let y = y0; y < MEND_Y1 + 14 && y < H; y++)
            for (let c = 0; c < 4; c++) out[(y * W + x) * 4 + c] = img[(y * W + MASK_REF_X) * 4 + c]
        return out
    }

    for (const paint of ['day', 'night']) {
        const img = await raw(`plate-${paint}.webp`)
        const top = piece(img, TOP, ROW0 + PITCH, GARLAND, ROW0 + PITCH)
        const row = piece(img, ROW0 + PITCH, ROW0 + 2 * PITCH, 0, 0)
        const base = piece(img, ROW0 + 2 * PITCH, BOTTOM, 0, ROW0 + 3 * PITCH)
        await save(top.buf, CW, top.h, `cup-top-${paint}.webp`)
        await save(row.buf, CW, row.h, `cup-row-${paint}.webp`)
        await save(base.buf, CW, base.h, `cup-base-${paint}.webp`)
        const clean = mend(erase(img))
        await save(clean, W, H, `plate-${paint}.webp`)
        if (paint === 'day') {
            // "is the sun behind the scene?" matte, same size as before
            const meta = await sharp(path.join(SRC, 'scene-alpha.png')).metadata()
            await sharp(clean, {raw: {width: W, height: H, channels: 4}}).resize(meta.width, meta.height).png().toFile(path.join(OUT, 'scene-alpha.png'))
        }
    }

    // ---- the garland's bulbs move with the cupboard: cut them out of lights.webp into cup-lights
    const lights = await raw('lights.webp')
    const LY0 = TOP, LY1 = ROW0 + PITCH, L = Buffer.alloc(CW * (LY1 - LY0) * 4), rest = Buffer.from(lights)
    for (let y = LY0; y < LY1; y++) for (let x = X0; x < X1; x++) {
        const i = (y * W + x) * 4, o = ((y - LY0) * CW + (x - X0)) * 4
        for (let c = 0; c < 4; c++) { L[o + c] = lights[i + c]; rest[i + c] = 0 }
    }
    await save(L, CW, LY1 - LY0, 'cup-lights.webp')
    await save(rest, W, H, 'lights.webp')

    for (const f of ['bg-mask.webp', 'mountain-mask.webp']) await save(mendMask(erase(await raw(f))), W, H, f)

    // ---- ready-made cupboards: 1-4 rows at the painted row height (cup-<n>-day/night/lights.webp).
    // Same stacking as composeCupboard (src/app/obs/rips_scene/christmas/cupboard.ts): the scene uses
    // these files as they are at 100% row height, and they work as plain images anywhere else.
    const LAP = ROW0 - TOP // the top's own height above its row slot
    const over = (dst, dh, src, sh, y, fade) => { // src (CW wide) over dst at row y; `fade`: alpha per src row
        for (let sy = 0; sy < sh; sy++) {
            const dy = y + sy
            if (dy < 0 || dy >= dh) continue
            const f = fade ? fade(sy) : 1
            for (let x = 0; x < CW; x++) {
                const s = (sy * CW + x) * 4, d = (dy * CW + x) * 4
                const sa = (src[s + 3] / 255) * f, da = dst[d + 3] / 255, oa = sa + da * (1 - sa)
                if (oa <= 0) continue
                for (let c = 0; c < 3; c++) dst[d + c] = Math.round((src[s + c] * sa + dst[d + c] * da * (1 - sa)) / oa)
                dst[d + 3] = Math.round(oa * 255)
            }
        }
    }
    const rawPiece = async (f) => (await sharp(path.join(OUT, f)).ensureAlpha().raw().toBuffer({resolveWithObject: true})).data
    const TOPH = ROW0 + PITCH - TOP, BASEH = BOTTOM - ROW0 - 2 * PITCH
    // one row: the top's capitals would sit on the base's feet, so it fades out just under the garland
    const oneRowFade = (sy) => Math.max(0, Math.min(1, (TOPH * 0.839 - sy) / (TOPH * (0.839 - 0.806))))
    const lightsPiece = await rawPiece('cup-lights.webp')
    for (let n = 1; n <= 4; n++) {
        const h = LAP + n * PITCH + BASEH - PITCH
        const fade = n === 1 ? oneRowFade : null
        for (const paint of ['day', 'night']) {
            const out = Buffer.alloc(CW * h * 4)
            const rowP = await rawPiece(`cup-row-${paint}.webp`)
            for (let k = 0; k < n; k++) over(out, h, rowP, PITCH, LAP + k * PITCH)
            over(out, h, await rawPiece(`cup-base-${paint}.webp`), BASEH, LAP + (n - 1) * PITCH)
            over(out, h, await rawPiece(`cup-top-${paint}.webp`), TOPH, 0, fade)
            await save(out, CW, h, `cup-${n}-${paint}.webp`)
        }
        const lo = Buffer.alloc(CW * h * 4)
        over(lo, h, lightsPiece, TOPH, 0, fade)
        await save(lo, CW, h, `cup-${n}-lights.webp`)
        console.log(`cup-${n}: ${CW} x ${h}`)
    }
    console.log('cupboard pieces: width', CW, 'top', ROW0 + PITCH - TOP, 'row', PITCH, 'base', BOTTOM - ROW0 - 2 * PITCH)
})()
