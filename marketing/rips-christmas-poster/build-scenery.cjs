// Builds the Christmas poster's background layers from the RIPS North Pole scene art.
// Layout is in poster pixels (780x1170); K multiplies the output size (2 = 1560x2340).
// Usage (from the repo root): node marketing/rips-christmas-poster/build-scenery.cjs <outDir> [K]
const path = require('path');
const sharp = require('sharp');
const P = path.join(__dirname, '../../public/images/rips_scene/christmas') + '/';
const OUT = process.argv[2] || __dirname;
const K = Number(process.argv[3] || 2);
const W = 1080, H = 498, S = 1.13;
const k = (v) => Math.round(v * K);
// upscale cleanly: Lanczos, then a light sharpen so the art doesn't look soft at 2x
const up = (img, w, h) => (K > 1 ? img.resize(w, h, { kernel: 'lanczos3' }).sharpen({ sigma: 0.8, m1: 0.6, m2: 1.4 }) : img.resize(w, h));
(async () => {
  // plate with the Christmas lights on
  const plate = await sharp(P + 'plate-night.webp').composite([{ input: P + 'lights.webp', blend: 'screen' }]).ensureAlpha().raw().toBuffer();
  const mask = await sharp(P + 'cabinet-mask.webp').resize(W, H).ensureAlpha().raw().toBuffer();
  // 1. erase the cupboard: clone the same row from 270 px away (left half from the right, right half from the left)
  const m = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) m[i] = (mask[i * 4] / 255) * (mask[i * 4 + 3] / 255);
  const dil = new Float32Array(W * H); // grow the mask 5 px so the garland and edges go too
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 0;
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      const yy = y + dy, xx = x + dx; if (yy < 0 || yy >= H || xx < 0 || xx >= W) continue;
      v = Math.max(v, m[yy * W + xx] * (1 - Math.hypot(dx, dy) / 7));
    }
    dil[y * W + x] = Math.min(1, v * 1.4);
  }
  const out = Buffer.from(plate);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = dil[y * W + x]; if (a <= 0) continue;
    const i = (y * W + x) * 4;
    let src;
    if (y < 282) { // mountain, forest, lake: clone the same row from beside the cupboard
      const sx = x < 542 ? x + 272 : x - 272, j = (y * W + sx) * 4;
      src = [0, 1, 2, 3].map((c) => plate[j + c]);
    } else { // shore and snow: blend the clean snow either side of it, with a little grain
      const t = (x - 402) / (684 - 402), jl = (y * W + 402) * 4, jr = (y * W + 684) * 4, n = ((x * 73 + y * 151) % 17 - 8) * 0.8;
      src = [0, 1, 2, 3].map((c) => c === 3 ? 255 : Math.max(0, Math.min(255, plate[jl + c] * (1 - t) + plate[jr + c] * t + n)));
    }
    for (let c = 0; c < 4; c++) out[i + c] = Math.round(plate[i + c] * (1 - a) + src[c] * a);
  }
  // soften the snow fill so it reads as smooth snow and ice, not streaks
  const blurred = await sharp(Buffer.from(out), { raw: { width: W, height: H, channels: 4 } }).blur(7).raw().toBuffer();
  for (let y = 270; y < H; y++) for (let x = 0; x < W; x++) {
    const a = dil[y * W + x]; if (a <= 0) continue;
    const i = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round(out[i + c] * (1 - a) + blurred[i + c] * a);
  }
  const clean = sharp(out, { raw: { width: W, height: H, channels: 4 } });
  const cleanPng = await clean.png().toBuffer();

  // 2. centre scenery between the posts, scaled up so the peak reaches the ribbon
  const sc = await up(sharp(cleanPng).extract({ left: 195, top: 0, width: 690, height: H }), k(780), k(H * S)).png().toBuffer();
  // 3. posts: top part (pine, lantern, banner) and a trunk slice repeated down the sides
  const fadeRight = async (buf, w, h, from) => { // alpha fade on the inner edge
    const r = await sharp(buf).ensureAlpha().raw().toBuffer();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = x < from ? 1 : Math.max(0, 1 - (x - from) / (w - from)); r[(y * w + x) * 4 + 3] = Math.round(r[(y * w + x) * 4 + 3] * t); }
    return sharp(r, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  };
  const fadeTop = async (buf, w, h, n) => {
    const r = await sharp(buf).ensureAlpha().raw().toBuffer();
    for (let y = 0; y < Math.min(n, h); y++) for (let x = 0; x < w; x++) r[(y * w + x) * 4 + 3] = Math.round(r[(y * w + x) * 4 + 3] * (y / n));
    return sharp(r, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  };
  // posts without their red banners (they blend badly on the poster): clear the banner and its rod
  const noBanner = Buffer.from(out);
  const erase = (x0, x1, y0, y1, f) => {
    for (let y = y0 - f; y < y1 + f; y++) for (let x = x0 - f; x < x1 + f; x++) {
      if (x < 0 || x >= W || y < 0 || y >= H) continue;
      const dx = Math.max(x0 - x, x - x1, 0), dy = Math.max(y0 - y, y - y1, 0), t = Math.min(1, Math.hypot(dx, dy) / f);
      const i = (y * W + x) * 4 + 3; noBanner[i] = Math.round(noBanner[i] * t);
    }
  };
  erase(98, 206, 136, 282, 5); erase(874, 986, 136, 282, 5);
  const postSrc = await sharp(noBanner, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  const PW = k(215 * S), PH = k(300 * S);
  const postL0 = await up(sharp(postSrc).extract({ left: 0, top: 0, width: 215, height: 300 }), PW, PH).png().toBuffer();
  const postR0 = await up(sharp(postSrc).extract({ left: 865, top: 0, width: 215, height: 300 }), PW, PH).flop().png().toBuffer();
  const postL = await fadeTop(await fadeRight(postL0, PW, PH, k(150 * S)), PW, PH, k(26));
  const postR = await fadeTop(await sharp(await fadeRight(postR0, PW, PH, k(150 * S))).flop().png().toBuffer(), PW, PH, k(26));
  const TW = k(100 * S), TH = k(115 * S);
  const trunkL = await fadeRight(await up(sharp(cleanPng).extract({ left: 0, top: 175, width: 100, height: 115 }), TW, TH).png().toBuffer(), TW, TH, k(80 * S));
  const trunkR = await sharp(await fadeRight(await up(sharp(cleanPng).extract({ left: 980, top: 175, width: 100, height: 115 }), TW, TH).flop().png().toBuffer(), TW, TH, k(80 * S))).flop().png().toBuffer();
  const trunkLf = await fadeTop(trunkL, TW, TH, k(30)), trunkRf = await fadeTop(trunkR, TW, TH, k(30));

  const top0 = k(283), postTop = k(285);
  const layers = [{ input: sc, left: 0, top: top0 }];
  for (let y = postTop + PH - k(30); y + TH < k(905); y += TH - k(30)) {
    layers.push({ input: trunkLf, left: 0, top: y }, { input: trunkRf, left: k(780) - TW, top: y });
  }
  layers.push({ input: postL, left: 0, top: postTop }, { input: postR, left: k(780) - PW, top: postTop });
  await sharp({ create: { width: k(780), height: k(1170), channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(layers).png().toFile(path.join(OUT, 'scenery.png'));
  // 4. snowy cloud bank for the bottom of the photo (in front of it)
  await up(sharp(P + 'cloud-bank.webp').extract({ left: 0, top: 0, width: 1600, height: 170 }), k(1100), k(117)).png().toFile(path.join(OUT, 'clouds.png'));
  console.log('ok');
})();
