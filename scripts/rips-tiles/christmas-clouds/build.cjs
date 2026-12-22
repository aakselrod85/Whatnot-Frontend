// Builds the Christmas scene's travelling cloud tiles: public/images/rips_scene/christmas/bank-*.webp
// Run from the repo root: node scripts/rips-tiles/christmas-clouds/build.cjs
//
// Each tile comes in three paints (white day, warm low sun, night) that the scene cross-fades.
// - full / front: the prototype's painted banks (src/), ends softened so neighbouring tiles blend.
// - broken / few: COMPOSED from whole clouds (cloud-1..8.webp, the channel's own clouds), never cut
//   out of a bigger bank — cutting is what gave the old tiles their knife-edged, cut-out shapes.
//   Their warm and night paints use a colour map measured from the full bank's own three paints.
const sharp = require(process.cwd() + '/node_modules/sharp')
const path = require('path')
const SRC = path.join(__dirname, 'src')
const OUT = path.join(process.cwd(), 'public/images/rips_scene/christmas')
const TW = 1600, TH = 194

const raw = async (file, w, h) => {
    let s = sharp(file).ensureAlpha()
    if (w) s = s.resize(w, h, {fit: 'fill'})
    const {data, info} = await s.raw().toBuffer({resolveWithObject: true})
    return {data, w: info.width, h: info.height}
}
const lum = (d, i) => (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255
const save = (img, name) => sharp(img.data, {raw: {width: img.w, height: img.h, channels: 4}})
    .webp({quality: 90, alphaQuality: 95, effort: 6}).toFile(path.join(OUT, name))

// soft ends: tiles overlap their neighbours by ~6%, so the ends must melt, not stop
function softEnds(img, px) {
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
        const k = Math.min(1, Math.min(x, img.w - 1 - x) / px)
        const i = (y * img.w + x) * 4 + 3
        img.data[i] = Math.round(img.data[i] * k * k * (3 - 2 * k))
    }
    return img
}

// The front bank's painting is only ~75% solid through its body, so the mountain showed through it.
// Lift the body to solid; the faint underside (alpha below ~60) keeps its soft fade into the trees.
function solidBody(img) {
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = Math.max(0, Math.min(255, Math.round((img.data[i] - 20) * 1.45)))
    return img
}

// The lifted clouds trail long, thin, half-transparent streaks (they were painted along an arc). Drawn
// big in a low row these read as flat ghostly sheets over the mountain, so trim them: faint alpha is
// dropped, and a column whose solid part is thin (a tail, not a cloud body) fades out.
function trimTails(img, minThick = 34) {
    const {w, h, data} = img
    for (let i = 3; i < data.length; i += 4) {
        const a = data[i] / 255, t = Math.max(0, Math.min(1, (a - 0.18) / 0.5))
        data[i] = Math.round(255 * t * t * (3 - 2 * t))
    }
    const keep = new Float32Array(w)
    for (let x = 0; x < w; x++) {
        let thick = 0
        for (let y = 0; y < h; y++) if (data[(y * w + x) * 4 + 3] > 160) thick++
        keep[x] = Math.min(1, thick / minThick) ** 2
    }
    // spread the cut over ~60 px so a tail tapers away instead of stopping at a hard vertical edge;
    // the minimum keeps a tail out, the average softens where the body begins
    const R = 30, soft = new Float32Array(w)
    for (let x = 0; x < w; x++) {
        let sum = 0, n = 0, lo = 1
        for (let d = -R; d <= R; d++) { const v = keep[Math.max(0, Math.min(w - 1, x + d))]; sum += v; n++; if (Math.abs(d) <= 8) lo = Math.min(lo, v) }
        soft[x] = Math.min(sum / n, (lo + sum / n) / 2 + 0.25)
    }
    for (let x = 0; x < w; x++) if (soft[x] < 1) for (let y = 0; y < h; y++) data[(y * w + x) * 4 + 3] = Math.round(data[(y * w + x) * 4 + 3] * soft[x])
    return img
}

async function main() {
    // 1. colour maps white-luminance -> warm / night colour (and alpha ratio), from the full bank
    const W = await raw(path.join(SRC, 'bank-full-white.webp'))
    const maps = {}
    for (const paint of ['warm', 'night']) {
        const P = await raw(path.join(SRC, `bank-full-${paint}.webp`))
        const acc = Array.from({length: 32}, () => [0, 0, 0, 0, 0])
        for (let i = 0; i < W.data.length; i += 4) {
            if (W.data[i + 3] < 200) continue
            const b = Math.min(31, Math.floor(lum(W.data, i) * 32)), a = acc[b]
            a[0] += P.data[i]; a[1] += P.data[i + 1]; a[2] += P.data[i + 2]; a[3] += P.data[i + 3] / W.data[i + 3]; a[4]++
        }
        let last = null
        maps[paint] = acc.map((a) => (a[4] ? (last = [a[0] / a[4], a[1] / a[4], a[2] / a[4], a[3] / a[4]]) : null))
        for (let b = 0; b < 32; b++) if (!maps[paint][b]) maps[paint][b] = maps[paint].slice(b).find(Boolean) || last
    }
    const repaint = (img, paint) => {
        const out = Buffer.from(img.data)
        for (let i = 0; i < out.length; i += 4) {
            const t = lum(img.data, i) * 32, b0 = Math.min(31, Math.floor(t)), b1 = Math.min(31, b0 + 1), f = t - b0
            const m0 = maps[paint][b0], m1 = maps[paint][b1]
            for (let c = 0; c < 3; c++) out[i + c] = Math.round(m0[c] + (m1[c] - m0[c]) * f)
            out[i + 3] = Math.min(255, Math.round(img.data[i + 3] * (m0[3] + (m1[3] - m0[3]) * f)))
        }
        return {data: out, w: img.w, h: img.h}
    }

    // 2. full and front: the painted banks, ends softened
    for (const paint of ['white', 'warm', 'night']) {
        await save(softEnds(await raw(path.join(SRC, `bank-full-${paint}.webp`)), 130), `bank-full-${paint}.webp`)
        await save(softEnds(solidBody(await raw(path.join(SRC, `front-${paint}.webp`))), 90), `front-${paint}.webp`)
    }

    // 3. broken / few: whole clouds laid out on the tile. [cloud, centre x, bottom y, width]
    const LAYOUTS = {
        brokenA: [[1, 320, 150, 560], [6, 720, 188, 420], [2, 1080, 140, 400], [4, 1400, 186, 380]],
        brokenB: [[3, 200, 186, 400], [0, 560, 128, 380], [7, 930, 182, 430], [1, 1290, 150, 540]],
        fewA: [[5, 480, 184, 430], [0, 1180, 140, 340]],
        fewB: [[2, 760, 176, 470]],
    }
    const puffs = []
    for (let k = 1; k <= 8; k++) puffs.push(path.join(OUT, `cloud-${k}.webp`))
    for (const [name, items] of Object.entries(LAYOUTS)) {
        const comp = []
        for (const [ci, cx, by, wd] of items) {
            const m = await sharp(puffs[ci]).metadata()
            const hh = Math.round((m.height * wd) / m.width)
            const buf = await sharp(puffs[ci]).resize(wd, hh).png().toBuffer()
            comp.push({input: buf, left: Math.round(cx - wd / 2), top: Math.max(0, Math.min(TH - hh, by - hh))})
        }
        const {data, info} = await sharp({create: {width: TW, height: TH, channels: 4, background: {r: 0, g: 0, b: 0, alpha: 0}}})
            .composite(comp).raw().toBuffer({resolveWithObject: true})
        const white = softEnds(trimTails({data, w: info.width, h: info.height}), 40)
        await save(white, `bank-${name}-white.webp`)
        await save(repaint(white, 'warm'), `bank-${name}-warm.webp`)
        await save(repaint(white, 'night'), `bank-${name}-night.webp`)
    }
    console.log('ok')
}
main().catch((e) => { console.error(e); process.exit(1) })
