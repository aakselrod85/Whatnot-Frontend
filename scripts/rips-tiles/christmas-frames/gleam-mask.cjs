// Bakes the tier-1 Christmas frame's "which pixels are gold metal" into a mask, once, at build time:
// public/images/rips_tiles/christmas/gold-gleam-mask.png  (same canvas and padding as gold-frame.png)
// Run from the repo root: node scripts/rips-tiles/christmas-frames/gleam-mask.cjs
//
// The Olympus set finds those pixels at runtime in a WebGL shader over the whole board. The Christmas
// set instead gives each gold tile a plain CSS gleam masked by this file (RipsDoricFront.css,
// .rfb-xmas-gleam): same rule (saturated, red well above blue, green well up = gold; snow, holly and
// berries are not), no GPU context, no sold-state bookkeeping, and the gleam flips with the tile.
const sharp = require(process.cwd() + '/node_modules/sharp')
const path = require('path')
const DIR = path.join(process.cwd(), 'public/images/rips_tiles/christmas')
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
;(async () => {
    const {data, info} = await sharp(path.join(DIR, 'gold-frame.png')).ensureAlpha().raw().toBuffer({resolveWithObject: true})
    const out = Buffer.alloc(info.width * info.height * 4)
    for (let i = 0; i < info.width * info.height; i++) {
        const r = data[i * 4] / 255, g = data[i * 4 + 1] / 255, b = data[i * 4 + 2] / 255, a = data[i * 4 + 3] / 255
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
        const sat = (mx - mn) / Math.max(0.01, mx)
        // gold, not red: the holly berries are just as saturated, but gold keeps its green well up
        const metal = ss(0.25, 0.52, sat) * ss(0.09, 0.28, r - b) * ss(0.38, 0.55, g / Math.max(0.01, r)) * a
        out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = 255
        out[i * 4 + 3] = Math.round(metal * 255)
    }
    await sharp(out, {raw: {width: info.width, height: info.height, channels: 4}})
        .resize(627, 627).png({compressionLevel: 9}).toFile(path.join(DIR, 'gold-gleam-mask.png'))
    console.log('gold-gleam-mask.png')
})()
