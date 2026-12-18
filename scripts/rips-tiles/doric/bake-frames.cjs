// Bakes tile frame art into what the board draws as-is, once, at build time. No layout maths at runtime.
// Run from the repo root:  node scripts/rips-tiles/doric/bake-frames.cjs <dir> <frame.png>=<l,t,r,b> ...
//   e.g. node scripts/rips-tiles/doric/bake-frames.cjs public/images/rips_tiles/doric \
//          gold-frame.png=8,8,1246,1238 silver-frame.png=12,16,1242,1220 bronze-frame.png=5,4,1248,1242
//
// 1. Frame: the art's outer edge (l,t,r,b, measured on the source) is stretched onto 1.5%..98.5% of a
//    600 px square, the cell's octagon. Every tier then lines up as a plain full-cell <img>, like the
//    old CellFrame*.png. Already-baked files (600 px) are left alone, so the command can be re-run.
// 2. gold-frame.png also gets gold-gleam-mask.png: the pixels that are gold metal (saturated, red
//    well above blue, green well up, so snow, holly and red berries are left out). The tile's CSS
//    gleam is masked by it (RipsFlatCell.css, .rfb-doric-gleam), in place of a WebGL pass.
const sharp = require(process.cwd() + '/node_modules/sharp')
const path = require('path')
const SIZE = 600, INSET = 9, SPAN = SIZE - 2 * INSET // 1.5% of 600 = 9
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const [dir, ...specs] = process.argv.slice(2)
;(async () => {
    for (const spec of specs) {
        const [name, box] = spec.split('=')
        const file = path.join(dir, name)
        const meta = await sharp(file).metadata()
        if (meta.width !== SIZE) {
            const [l, t, r, b] = box.split(',').map(Number)
            const art = await sharp(file).extract({left: l, top: t, width: r - l, height: b - t})
                .resize(SPAN, SPAN, {fit: 'fill', kernel: 'lanczos3'}).png().toBuffer()
            const out = await sharp({create: {width: SIZE, height: SIZE, channels: 4, background: {r: 0, g: 0, b: 0, alpha: 0}}})
                .composite([{input: art, left: INSET, top: INSET}]).png({compressionLevel: 9}).toBuffer()
            await sharp(out).toFile(file)
            console.log('baked', file)
        }
        if (!name.startsWith('gold')) continue
        const {data, info} = await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject: true})
        const mask = Buffer.alloc(info.width * info.height * 4, 255)
        for (let i = 0; i < info.width * info.height; i++) {
            const r = data[i * 4] / 255, g = data[i * 4 + 1] / 255, b = data[i * 4 + 2] / 255, a = data[i * 4 + 3] / 255
            const mx = Math.max(r, g, b), sat = (mx - Math.min(r, g, b)) / Math.max(0.01, mx)
            mask[i * 4 + 3] = Math.round(ss(0.25, 0.52, sat) * ss(0.09, 0.28, r - b) * ss(0.38, 0.55, g / Math.max(0.01, r)) * a * 255)
        }
        await sharp(mask, {raw: {width: info.width, height: info.height, channels: 4}}).png({compressionLevel: 9}).toFile(path.join(dir, 'gold-gleam-mask.png'))
        console.log('mask', path.join(dir, 'gold-gleam-mask.png'))
    }
})()
