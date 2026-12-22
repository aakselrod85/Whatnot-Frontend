// Builds christmas_auto's ice board from the RIPS board art, once, at build time:
// public/images/rips_board/BoardSeparate.png -> BoardSeparateIce.png (same size, cracks and gold frame).
// Run from the repo root: node scripts/rips-tiles/christmas-frames/ice-board.cjs
// The blue field is re-coloured along a glacier ramp (deep blue -> pale ice), the cyan cracks become
// frosted white, and a light rime frosts the edges. Kept mid-blue on purpose: the silver tier's frost
// tiles are near-white and must still stand out.
const sharp = require(process.cwd() + '/node_modules/sharp')
const SRC = 'public/images/rips_board/BoardSeparate.png', OUT = 'public/images/rips_board/BoardSeparateIce.png'
const stops = [[0, [16, 54, 92]], [0.3, [38, 98, 148]], [0.55, [96, 165, 212]], [0.8, [205, 236, 252]], [1, [250, 254, 255]]]
const ramp = (t) => {
    for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) {
        const [a, ca] = stops[i - 1], [b, cb] = stops[i], k = (t - a) / (b - a)
        return ca.map((v, j) => v + (cb[j] - v) * k)
    }
    return stops[stops.length - 1][1]
}
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
;(async () => {
    const {data, info} = await sharp(SRC).ensureAlpha().raw().toBuffer({resolveWithObject: true})
    const W = info.width, H = info.height, out = Buffer.from(data)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2]
        if (r > b + 20 || r > 90) continue // the gold frame stays
        const crack = ss(0.15, 0.45, (g - r) / 255) * ss(0.5, 0.8, g / Math.max(1, b))
        const L = Math.min(1, Math.max(g, b) / 255 * 1.25 + crack * 0.55)
        const rime = (1 - ss(0, 0.22, Math.min(x, W - 1 - x, y, H - 1 - y) / H)) * 0.3
        const c = ramp(L).map((v) => v + (238 - v) * rime)
        out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]
    }
    await sharp(out, {raw: info}).png({compressionLevel: 9}).toFile(OUT)
    console.log(OUT)
})()
