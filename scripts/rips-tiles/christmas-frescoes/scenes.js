// The 15 Olympus x Christmas frescoes. renderScene(n) -> full SVG string.

// All Christmas red (was terracotta / night / crimson mixed): red reads as Christmas on the board.
const PALETTE_OF = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i + 1, 'crimson']));

const hopliteShield = (emb) => L => shield(L.T(1.05, -1.55), 1.25 * L.u, emb);
const holdBall = (which = 'hN', r = 0.32) => L => snowball(L[which], r * L.u);

const SCENES = {};

// 1. Sisyphus rolls a giant snowball up toward the snow-capped temple
SCENES[1] = () => {
  let s = '';
  s += snowfall(140, [0, 0, W, G]);
  s += cloud(150, 70, 34) + cloud(780, 150, 22) + cloud(1000, 60, 20, -1);
  s += pine(50, G, 230, 120, { snow: 1 }) + cypress(135, G, 250, 50) + pine(215, G, 175, 95, { snow: 1 }) + cypress(290, G, 200, 40);
  const slope = x => x < 330 ? G : x > 860 ? 215 : G - (x - 330) * (135 / 530);
  const hill = [[300, G + 2, 1], [330, G], [600, slope(600)], [860, 215], [1000, 208], [1200, 214], [1460, 206, 1], [1460, H, 1], [300, H, 1]];
  let hinc = line([[420, 345], [700, 290], [900, 250], [1100, 262]]) + line([[650, 340], [880, 300], [1050, 290]]) + line([[1000, 235], [1300, 245], [1460, 238]]) + line([[1150, 330], [1300, 300], [1460, 310]]);
  s += render([P([sm(hill)], { inc: hinc, after: `<path d="${sm([[330, G + 1, 1], [600, slope(600) - 3], [860, 212], [1000, 205], [1200, 211], [1460, 203, 1], [1460, 210, 1], [1200, 218], [1000, 213], [860, 220], [600, slope(600) + 4]])}" fill="${PAL.snow}"/>` })]);
  s += cypress(880, 214, 110, 30) + cypress(915, 212, 80, 24);
  s += temple(1135, 212, 380, 185, { cols: 7 });
  s += cypress(1355, 208, 150, 38) + pine(1420, 206, 150, 80, { snow: 1 });
  const sx = 470;
  const sis = human({ x: sx, y: slope(sx - 40) + 4, h: 330, f: 1, lean: 40, lf: [-40, -62, 70], ln: [62, 8], af: [96, 92], an: [104, 98], dress: 'short', beard: 1, hat: 'fillet', tilt: 8 });
  const hand = sis.g(sis.L.hN);
  const rB = 112;
  const c = add(hand, dv(108, rB * 1.02));
  let ball = `<circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="${rB}" fill="${PAL.snow}" stroke="${PAL.bg}" stroke-width="3"/>`;
  let arcs = '';
  for (let i = -2; i <= 2; i++) { const a = i * 0.42; arcs += `<path d="M${pt(add(c, [Math.sin(a) * rB * 0.92 - 10, -Math.cos(a) * rB * 0.92]))}Q${pt(add(c, [Math.sin(a) * rB * 0.35 + 10, 0]))} ${pt(add(c, [Math.sin(a) * rB * 0.92 - 10, Math.cos(a) * rB * 0.92]))}"/>`; }
  ball += `<g fill="none" stroke="${PAL.fig}" stroke-width="2" stroke-linecap="round" opacity=".55">${arcs}</g>`;
  for (let i = 0; i < 14; i++) { const p = add(c, dv(rr(0, 360), rr(10, rB * 0.85))); ball += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(rr(1.5, 3))}" fill="${PAL.fig}" opacity=".35"/>`; }
  s += ball + sis.svg;
  s += groundBand({ meander: true });
  return s;
};

// 2. Hoplites in a snowball fight
SCENES[2] = () => {
  let s = snowfall(60, [0, 0, W, 200]);
  const flying = [[620, 120], [700, 95], [770, 140], [560, 175], [860, 110]];
  flying.forEach(([x, y], i) => {
    const dir = i % 2 ? -1 : 1;
    s += `<g stroke="${PAL.fig}" stroke-width="2" stroke-linecap="round">${pline([[x - dir * 22, y - 6], [x - dir * 48, y - 10]])}${pline([[x - dir * 22, y + 4], [x - dir * 40, y + 6]])}</g>`;
    s += snowball([x, y], 11);
  });
  // snow heaps
  s += `<path d="${sm([[600, G + 2, 1], [660, G - 30], [720, G - 38], [790, G - 25], [840, G + 2, 1]])}" fill="${PAL.snow}"/>`;
  const figs = [];
  // left team (facing right)
  figs.push(human({ x: 95, y: G, h: 300, f: 1, lean: -6, lf: [-28, -40], ln: [38, 4], af: [75, 95], an: [-120, -178], dress: 'short', hat: 'helmet', beard: 1, front: hopliteShield('star'), mid: holdBall('hN') }));
  figs.push(human({ x: 290, y: G, h: 290, f: 1, lean: 22, lf: [-50, -95], ln: [70, 8], af: [80, 100], an: [40, 70], dress: 'short', hat: 'helmet', beard: 1, front: L => shield(L.T(1.1, -1.4), 1.45 * L.u, 'tree') }));
  figs.push(human({ x: 470, y: G, h: 300, f: 1, lean: 4, lf: [-20, -30], ln: [30, 0], af: [70, 92], an: [-105, -168], dress: 'short', hat: 'helmet', beard: 1, front: hopliteShield('flake'), mid: holdBall('hN') }));
  // kneeling snowball-maker in the middle
  figs.push(human({ x: 690, y: G - 26, h: 270, f: 1, lean: 30, lf: [-5, -92, 95], ln: [85, 2], af: [70, 40], an: [60, 30], dress: 'short', hat: 'santa', beard: 1, front: L => snowball(add(lerp(L.hF, L.hN, 0.5), [0.2 * L.u, 0.1 * L.u]), 0.5 * L.u) }));
  // right team (facing left)
  figs.push(human({ x: 960, y: G, h: 300, f: -1, lean: -4, lf: [-25, -35], ln: [35, 2], af: [72, 95], an: [-118, -176], dress: 'short', hat: 'helmet', beard: 1, front: hopliteShield('wreath'), mid: holdBall('hN') }));
  figs.push(human({ x: 1150, y: G, h: 292, f: -1, lean: 28, lf: [-45, -90], ln: [65, 10], af: [85, 100], an: [60, 90], dress: 'short', hat: 'helmet', beard: 1, front: L => shield(L.T(1.1, -1.4), 1.45 * L.u, 'bell') }));
  figs.push(human({ x: 1345, y: G, h: 300, f: -1, lean: 2, lf: [-30, -40], ln: [25, 0], af: [75, 95], an: [-125, 178], dress: 'short', hat: 'helmet', beard: 1, front: hopliteShield('star'), mid: holdBall('hN') }));
  s += figs.map(f => f.svg).join('');
  s += groundBand({});
  return s;
};


// 3. Pegasus team pulls Zeus-as-Santa's chariot-sleigh across the starry sky (night)
SCENES[3] = () => {
  let s = '';
  for (let i = 0; i < 70; i++) { const p = [rr(0, W), rr(5, 300)]; s += R() < 0.3 ? starSvg(p, rr(5, 9), PAL.hi, 0.4) : `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(rr(1, 2.2))}" fill="${PAL.hi}"/>`; }
  s += moon([95, 85], 52, PAL.hi);
  s += cloud(110, 300, 48) + cloud(600, 322, 40, -1) + cloud(980, 320, 46) + cloud(1350, 316, 42, -1) + cloud(1290, 70, 26, -1);
  // pegasi (back to front so the lead horse overlaps)
  const peg = [[1225, 190, 175], [955, 212, 182], [690, 196, 180]];
  const heads = [];
  peg.forEach(([x, y, sz], i) => {
    const b = beast({ x, fly: y, s: sz, f: 1, pose: i % 2 ? 'fly' : 'gallop', wings: 1, neck: i % 2 ? 8 : -5, harness: 1 });
    heads.push(b);
    s += b.svg;
  });
  // traces from the sleigh to each horse
  const sx = 360, sy = 312;
  heads.forEach(b => { s += `<path d="${sm([[sx + 170, sy - 50], lerp([sx + 170, sy - 50], b.chest, 0.5).map((v, k) => k ? v + 14 : v), b.chest], false)}" fill="none" stroke="${PAL.hi}" stroke-width="2.2"/>`; });
  // Zeus standing in the sleigh
  const z = human({ x: sx + 10, y: sy - 30, h: 262, f: 1, lean: 14, lf: [-8, -6], ln: [10, 4], af: [-115, -165], an: [70, 82], dress: 'long', hat: 'santa', beard: 1, robeTop: 1,
    back: L => gift(-1.8 * L.u, 0.3 * L.u, 1.6 * L.u, 1.6 * L.u) + gift(-0.3 * L.u, 0.1 * L.u, 1.3 * L.u, 1.9 * L.u),
    front: L => `<path d="${poly([add(L.hF, [-6, 0]), add(L.hF, [12, -40]), add(L.hF, [2, -42]), add(L.hF, [18, -85]), add(L.hF, [-6, -46]), add(L.hF, [4, -44]), add(L.hF, [-10, -4])])}" fill="${PAL.hi}"/>` });
  heads.forEach(b => { s += ''; });
  s += z.svg;
  const hand = z.g(z.L.hN);
  heads.forEach(b => { s += `<path d="${sm([hand, lerp(hand, b.head, 0.5).map((v, k) => k ? v + 25 : v), b.head], false)}" fill="none" stroke="${PAL.hi}" stroke-width="1.6"/>`; });
  s += sleigh(sx + 30, sy, 300, 105, 1);
  s += snowfall(40, [0, 0, W, 340]);
  return s;
};

// 7. Reindeer herd galloping through a snowy pine forest
SCENES[7] = () => {
  let s = snowfall(160, [0, 0, W, G]);
  for (let i = 0; i < 9; i++) s += pine(30 + i * 175 + rr(-20, 20), G, rr(230, 300), rr(110, 140), { snow: 1, tiers: 5 });
  const deer = [[1290, 0], [1030, 0], [770, 0], [520, 0], [260, 0]];
  deer.forEach(([x], i) => { s += beast({ x, y: G - (i % 2 ? 6 : 0), s: 165, lift: 0.55, f: 1, deer: 1, pose: i % 2 ? 'gallop' : 'fly', neck: i % 2 ? -6 : 4 }).svg; });
  s += beast({ x: 60, y: G, s: 150, f: 1, deer: 1, pose: 'gallop', neck: 10 }).svg;
  s += pine(400, G, 120, 70, { snow: 1 }) + pine(1150, G, 110, 64, { snow: 1 });
  s += groundBand({ ph: 2 });
  return s;
};

const rotG = (svg, a, c) => `<g transform="rotate(${f1(a)} ${f1(c[0])} ${f1(c[1])})">${svg}</g>`;
const walkL = [-20, -32], walkN = [24, 3];
const giftOnHead = (w, h) => L => { const c = lerp(L.hF, L.hN, 0.5); return gift(c[0], c[1] + 0.15 * L.u, w * L.u, h * L.u); };
const giftInFront = (w, h) => L => { const c = lerp(L.hF, L.hN, 0.5); return gift(c[0], c[1] + h * 0.55 * L.u, w * L.u, h * L.u); };

// 4. Hermes flies over the rooftops dropping presents down the chimneys
SCENES[4] = () => {
  let s = '';
  for (let i = 0; i < 40; i++) s += starSvg([rr(0, W), rr(5, 150)], rr(3, 6), PAL.fig, 0.4);
  s += moon([1390, 60], 38, PAL.fig);
  s += cloud(560, 50, 26) + cloud(1110, 70, 24, -1);
  s += snowfall(90, [0, 0, W, 250]);
  // rooftops
  const hs = [[60, 150, 140], [205, 130, 175], [350, 150, 120], [500, 140, 160], [650, 135, 130], [800, 150, 170], [950, 130, 125], [1095, 150, 165], [1245, 135, 135], [1395, 150, 175]];
  hs.forEach(([x, w, h], i) => { s += house(x, G, w, h, { chim: i % 2 ? -0.25 : 0.28, win: 2 }); });
  // falling presents
  [[330, 175, 20], [395, 120, -15], [1030, 150, 25], [460, 70, 10]].forEach(([x, y, a]) => { s += rotG(gift(x, y, 34, 30), a, [x, y]); });
  // two Erotes helpers
  s += human({ x: 230, fly: 105, h: 150, f: 1, lean: 60, lf: [-80, -110], ln: [-60, -95], af: [150, -170], an: [160, -175], dress: 'none', wings: 1, wingS: 0.75, wingA: -45, front: giftOnHead(1.5, 1.4) }).svg;
  s += human({ x: 1240, fly: 95, h: 150, f: -1, lean: 55, lf: [-75, -100], ln: [-55, -90], af: [150, -170], an: [160, -175], dress: 'none', wings: 1, wingS: 0.75, wingA: -45, front: giftOnHead(1.5, 1.4) }).svg;
  // Hermes
  const hm = human({ x: 720, fly: 135, h: 320, f: 1, lean: 68, lf: [-95, -120], ln: [-70, -92], af: [105, 120], an: [20, 5], dress: 'short', hat: 'petasos', sandals: 1, beard: 1,
    back: L => { const sk = add(L.T(-0.5, -1.6), [0, 0]); return render([P([sm([add(sk, [-10, 0]), add(sk, [-1.6 * L.u, -0.8 * L.u]), add(sk, [-2.6 * L.u, 0.5 * L.u]), add(sk, [-1.8 * L.u, 1.6 * L.u]), add(sk, [-0.4 * L.u, 1.2 * L.u])])], { inc: line([add(sk, [-1.9 * L.u, -0.3 * L.u]), add(sk, [-1.2 * L.u, 0.4 * L.u]), add(sk, [-0.6 * L.u, 0.2 * L.u])]) })]); },
    front: L => gift(L.hN[0], L.hN[1] + 0.9 * L.u, 1.2 * L.u, 1.1 * L.u) + `<path d="${poly([L.hF, add(L.hF, dv(100, 2.3 * L.u))], false)}" stroke="${PAL.fig}" stroke-width="${f1(0.16 * L.u)}" stroke-linecap="round"/>` + `<g fill="none" stroke="${PAL.fig}" stroke-width="${f1(0.1 * L.u)}">${line(spiralPts(add(L.hF, dv(100, 2.3 * L.u)), 0.4 * L.u, 1.2, 0, 1))}${line(spiralPts(add(L.hF, dv(100, 2.3 * L.u)), 0.4 * L.u, 1.2, 180, 1))}</g>` });
  s += hm.svg;
  s += rotG(gift(700, 262, 30, 28), 12, [700, 262]);
  s += groundBand({ ph: 1 });
  return s;
};

// 5. Atlas shoulders a giant Christmas bauble instead of the sky
SCENES[5] = () => {
  let s = snowfall(110, [0, 0, W, G]);
  for (let i = 0; i < 30; i++) s += starSvg([rr(0, W), rr(5, 120)], rr(3, 5.5), PAL.fig, 0.4);
  s += cloud(330, 60, 30) + cloud(1110, 55, 30, -1);
  s += pine(40, G, 250, 120, { snow: 1 }) + pine(145, G, 300, 150, { snow: 1, deco: 1, star: 1 }) + cypress(240, G, 220, 44);
  s += pine(1420, G, 250, 120, { snow: 1 }) + pine(1315, G, 300, 150, { snow: 1, deco: 1, star: 1 }) + cypress(1220, G, 220, 44);
  // helpers bringing baubles
  s += human({ x: 380, y: G, h: 270, f: 1, lean: 6, lf: walkL, ln: walkN, af: [150, -170], an: [160, -178], dress: 'short', beard: 1, hat: 'santa', front: L => bauble(add(lerp(L.hF, L.hN, 0.5), [0, -0.7 * L.u]), 0.75 * L.u) }).svg;
  s += human({ x: 1080, y: G, h: 270, f: -1, lean: 6, lf: walkL, ln: walkN, af: [40, 110], an: [30, 100], dress: 'long', fem: 1, skin: PAL.skin, dots: 1, hat: 'fillet', front: L => { const c = lerp(L.hF, L.hN, 0.5); return bauble(add(c, [0.3 * L.u, -0.2 * L.u]), 0.55 * L.u) + bauble(add(c, [-0.5 * L.u, -0.6 * L.u]), 0.45 * L.u); } }).svg;
  // Atlas kneeling
  const at = human({ x: 700, y: G, h: 262, f: 1, lean: 12, lf: [-8, -92, 95], ln: [80, 5], af: [-150, 175], an: [145, 165], dress: 'short', beard: 1, hat: 'fillet', tilt: 4 });
  const nk = at.g(at.L.T(-0.3, -2.5));
  const br = 100;
  s += bauble([nk[0], nk[1] - br + 18], br);
  s += at.svg;
  s += gift(560, G, 60, 50) + gift(850, G, 70, 60) + gift(905, G, 40, 34) + gift(500, G, 36, 30);
  s += groundBand({ ph: 3 });
  return s;
};

// 6. Panathenaic procession of gift-bearers
SCENES[6] = () => {
  let s = snowfall(70, [0, 0, W, 120]);
  const xs = [80, 270, 440, 640, 860, 1050, 1250, 1420];
  // reindeer led at the front
  s += beast({ x: 1225, y: G, s: 170, f: 1, deer: 1, pose: 'stand', neck: -4, harness: 1 }).svg;
  s += human({ x: xs[0], y: G, h: 290, f: 1, lean: 4, lf: walkL, ln: walkN, af: [150, -170], an: [160, -178], dress: 'long', fem: 1, skin: PAL.skin, dots: 1, front: giftOnHead(1.8, 1.5) }).svg;
  s += human({ x: xs[1], y: G, h: 300, f: 1, lean: 6, lf: walkL, ln: walkN, af: [45, 135], an: [35, 120], dress: 'short', beard: 1, hat: 'wreath', front: giftInFront(2.0, 1.8) }).svg;
  // two youths carrying a tree on a pole
  const p1 = [520, 105], p2 = [800, 105];
  s += rotG(pine(0, 0, 330, 160, { deco: 1, snow: 1, tiers: 5 }), 90, [0, 0]).replace('<g transform="rotate(90 0 0)">', `<g transform="translate(${p1[0] - 60} ${p1[1] - 22}) rotate(90)">`);
  s += human({ x: xs[2], y: G, h: 290, f: 1, lean: 0, lf: walkL, ln: walkN, af: [170, -175], an: [175, 180], dress: 'short', beard: 0, hat: 'pilos' }).svg;
  s += human({ x: 770, y: G, h: 290, f: 1, lean: 0, lf: [-15, -25], ln: [20, 0], af: [170, -175], an: [175, 180], dress: 'short', beard: 1, hat: 'pilos' }).svg;
  s += human({ x: xs[4] + 40, y: G, h: 285, f: 1, lean: 4, lf: walkL, ln: walkN, af: [20, 95], an: [40, 120], dress: 'long', fem: 1, skin: PAL.skin, dots: 1, hat: 'wreath', front: L => wreathSvg(add(L.hN, [0.2 * L.u, -0.6 * L.u]), 0.7 * L.u) }).svg;
  s += human({ x: xs[5] + 20, y: G, h: 300, f: 1, lean: 5, lf: walkL, ln: walkN, af: [150, -170], an: [160, -178], dress: 'short', beard: 1, hat: 'santa', front: L => { const c = lerp(L.hF, L.hN, 0.5); return gift(c[0], c[1] + 0.1 * L.u, 1.6 * L.u, 1.2 * L.u) + gift(c[0] + 0.1 * L.u, c[1] - 1.1 * L.u, 1.1 * L.u, 1.0 * L.u); } }).svg;
  // youth leading the reindeer
  s += human({ x: 1425, y: G, h: 290, f: 1, lean: 2, lf: walkL, ln: walkN, af: [-40, 20], an: [50, 60], dress: 'short', beard: 0, hat: 'wreath', front: L => torch(L.hN, 160, 1.6 * L.u, 0.18 * L.u) }).svg;
  s += groundBand({ ph: 4 });
  return s;
};

// 8. Dance around a decorated tree in front of a garlanded temple
SCENES[8] = () => {
  let s = snowfall(60, [0, 0, W, 60]);
  s += cloud(110, 50, 26) + cloud(1350, 50, 26, -1);
  s += temple(730, G, 1160, 292, { cols: 10, garland: 1 });
  s += pine(40, G, 230, 100, { snow: 1 }) + pine(1420, G, 230, 100, { snow: 1 });
  s += pine(730, G, 300, 240, { deco: 1, star: 1, tiers: 5 });
  s += gift(650, G, 50, 42) + gift(810, G, 56, 46) + gift(700, G, 34, 28);
  const arms = { af: [-75, -95], an: [80, 95] };
  const dancers = [[130, 1, 0], [295, 1, 1], [460, 1, 0], [1000, -1, 1], [1165, -1, 0], [1330, -1, 1]];
  dancers.forEach(([x, f, fem], i) => {
    const step = i % 2 ? { lf: [-30, -55], ln: [35, 10] } : { lf: [-12, -15], ln: [50, -20] };
    s += human(Object.assign({ x, y: G, h: 280, f, lean: 3, dress: fem ? 'long' : 'short', fem, skin: fem ? PAL.skin : null, dots: fem, beard: !fem, hat: fem ? 'fillet' : (i % 3 ? 'wreath' : 'santa'), tilt: 5 }, arms, step)).svg;
  });
  s += groundBand({ ph: 5 });
  return s;
};

// 9. Hephaestus' forge as a toy workshop
SCENES[9] = () => {
  let s = '';
  // furnace
  const fx = 110;
  s += render([P([sm([[fx - 110, G, 1], [fx - 100, 150], [fx - 40, 70], [fx + 40, 70], [fx + 100, 150], [fx + 110, G, 1]]), poly([[fx - 22, 70], [fx + 22, 70], [fx + 18, 10], [fx - 18, 10]])], { inc: pline([[fx - 100, 200], [fx + 100, 200]]) + pline([[fx - 105, 260], [fx + 105, 260]]), after: `<path d="M${fx - 45} ${G}V250Q${fx} 205 ${fx + 45} 250V${G}Z" fill="${PAL.hi}"/>` + `<path d="${sm([[fx - 30, G], [fx - 20, 270], [fx - 5, 290], [fx, 240], [fx + 10, 285], [fx + 25, 262], [fx + 30, G]])}" fill="${PAL.fig}"/>` })]);
  // smoke curls
  s += cloud(fx + 40, 20, 20);
  // shelf with toys
  for (let i = 0; i < 7; i++) s += garland([230 + i * 175, 6], [230 + (i + 1) * 175, 6], 22);
  [[440, 60, 'bell'], [705, 75, 'star'], [975, 60, 'bell'], [1230, 70, 'star']].forEach(([x, y, k]) => { s += `<path d="M${x} 8V${y - (k === 'bell' ? 0 : 22)}" stroke="${PAL.fig}" stroke-width="2"/>`; s += k === 'bell' ? bell([x, y], 46) : starSvg([x, y], 22, PAL.fig, 0.42) + `<circle cx="${x}" cy="${y}" r="5" fill="${PAL.hi}"/>`; });
  const sparks = (c) => { let o = ''; for (let i = 0; i < 14; i++) { const a = rr(-80, 260), d = rr(10, 50); const p = add(c, dv(a + 90, d)); o += `<path d="${poly([add(p, dv(a + 90, 4)), add(p, dv(a + 90, -4))], false)}" stroke="${PAL.hi}" stroke-width="2.4" stroke-linecap="round"/>`; } return o; };
  const smith = (x, f, beard, toy, hat, h = 290) => {
    const fig = human({ x, y: G, h, f, lean: 18, lf: [-20, -30], ln: [30, 5], af: [60, 95], an: [-120, 150], dress: 'short', beard, hat, tilt: -5,
      front: L => { const hd = L.hN; const head = add(hd, dv(170, 1.0 * L.u)); return render([P([...seg(add(hd, dv(-10, 0.4 * L.u)), head, 0.16 * L.u, 0.16 * L.u, 0, 1, false), poly([add(head, [-0.55 * L.u, -0.25 * L.u]), add(head, [0.45 * L.u, -0.25 * L.u]), add(head, [0.45 * L.u, 0.3 * L.u]), add(head, [-0.55 * L.u, 0.3 * L.u])])], {})]); } });
    const ax = x + f * 0.42 * h * 0.5 + f * 40;
    return { svg: anvil(ax, G, 110) + toy(ax, G - 64) + fig.svg + sparks([ax, G - 75]), ax };
  };
  const toys = [(x, y) => drum(x, y, 44, 34), (x, y) => gift(x, y, 46, 38), (x, y) => beast({ x, y, s: 60, f: 1, pose: 'stand' }).svg, (x, y) => bell([x, y - 52], 52)];
  [[300, 1, 1, 0, 'santa'], [570, 1, 0, 1, 'santa'], [840, 1, 1, 2, 'pilos'], [1110, -1, 1, 3, 'santa']].forEach(([x, f, b, t, hat]) => { s += smith(x, f, b, toys[t], hat).svg; });
  // Hephaestus seated? standing elder inspecting
  s += human({ x: 1360, y: G, h: 300, f: -1, lean: 4, lf: walkL, ln: walkN, af: [-20, 10], an: [60, 130], dress: 'long', beard: 1, hat: 'pilos', robeTop: 1, front: L => gift(L.hN[0] + 0.2 * L.u, L.hN[1] - 0.1 * L.u, 1.3 * L.u, 1.1 * L.u) }).svg;
  s += groundBand({ meander: true, ph: 6 });
  return s;
};

// 10. Muses caroling under a great star (crimson)
SCENES[10] = () => {
  let s = '';
  const sc = [730, 70];
  for (let i = 0; i < 24; i++) { const a = i * 15; s += `<path d="${poly([add(sc, dv(a, 60)), add(sc, dv(a, i % 2 ? 120 : 200))], false)}" stroke="${PAL.hi}" stroke-width="${i % 2 ? 1.5 : 2.4}" opacity=".85"/>`; }
  s += starSvg(sc, 62, PAL.hi, 0.38) + `<circle cx="${sc[0]}" cy="${sc[1]}" r="12" fill="${PAL.bg}"/>`;
  for (let i = 0; i < 40; i++) s += starSvg([rr(0, W), rr(5, 160)], rr(2.5, 5), PAL.hi, 0.4);
  const muse = (x, f, prop, h = 290, lean = 3, tilt = 12) => human({ x, y: G, h, f, lean, lf: [-6, -4], ln: [12, 2], dress: 'long', fem: 1, skin: PAL.skin, dots: 1, hat: 'wreath', tilt, ...prop });
  const lyreArms = { af: [40, 125], an: [55, 100], front: L => lyre(add(L.hF, [0.3 * L.u, -0.2 * L.u]), 2.2 * L.u, PAL.fig) };
  const auloi = { af: [55, 120], an: [45, 115], front: L => { const m = add(L.headC, [0.75 * L.u, 0.35 * L.u]); return render([P([], { strokes: [[poly([m, add(m, dv(115, 2.6 * L.u))], false), 0.12 * L.u], [poly([m, add(m, dv(135, 2.4 * L.u))], false), 0.12 * L.u]] })]); } };
  const scroll = { af: [30, 110], an: [40, 105], front: L => render([P([poly([add(L.hF, [-0.1 * L.u, -0.6 * L.u]), add(L.hN, [0.2 * L.u, -0.6 * L.u]), add(L.hN, [0.2 * L.u, 0.6 * L.u]), add(L.hF, [-0.1 * L.u, 0.6 * L.u])])], { fill: PAL.skin, incCol: PAL.fig, inc: [0, 1, 2, 3].map(i => pline([add(L.hF, [0.1 * L.u, (-0.35 + i * 0.22) * L.u]), add(L.hN, [0, (-0.35 + i * 0.22) * L.u])])).join('') })]) };
  const candleH = { af: [20, 100], an: [30, 140], front: L => candle(L.hN[0], L.hN[1] + 0.2 * L.u, 1.2 * L.u, 0.22 * L.u) };
  const arr = [[70, 1, scroll], [250, 1, lyreArms], [430, 1, auloi], [600, 1, candleH], [870, -1, candleH], [1040, -1, auloi], [1215, -1, lyreArms], [1395, -1, scroll]];
  arr.forEach(([x, f, pr], i) => { s += muse(x, f, pr, i % 2 ? 285 : 295).svg; });
  s += snowfall(40, [0, 150, W, G]);
  s += groundBand({ ph: 7 });
  return s;
};

// 11. Winter games: skaters, sledders and a judge with a wreath
SCENES[11] = () => {
  let s = snowfall(90, [0, 0, W, G]);
  s += cloud(260, 50, 26) + cloud(1050, 45, 24, -1);
  s += pine(30, G, 220, 100, { snow: 1 }) + cypress(1435, G, 200, 40);
  // ice band
  s += `<path d="M0 ${G - 6}H${W}" stroke="${PAL.snow}" stroke-width="4"/>`;
  const skate = L => L.legs.map(l => `<path d="${sm([add(l.an, [-0.3 * L.u, 0.35 * L.u]), add(l.toe, [0.1 * L.u, 0.3 * L.u]), add(l.toe, [0.35 * L.u, -0.05 * L.u])], false)}" fill="none" stroke="${PAL.fig}" stroke-width="${f1(0.12 * L.u)}" stroke-linecap="round"/>`).join('');
  s += human({ x: 170, y: G - 8, h: 290, f: 1, lean: 35, lf: [-75, -88, 80], ln: [25, -5], af: [-60, -80], an: [100, 110], dress: 'short', beard: 1, hat: 'santa', front: skate }).svg;
  s += human({ x: 420, y: G - 8, h: 285, f: 1, lean: 30, lf: [10, -10], ln: [-70, -85, 80], af: [-90, -110], an: [120, 140], dress: 'long', fem: 1, skin: PAL.skin, dots: 1, hat: 'fillet', front: skate }).svg;
  // judge on a podium
  s += render([P([poly([[640, G], [800, G], [790, G - 50], [650, G - 50]])], { inc: pline([[655, G - 40], [785, G - 40]]) })]);
  s += human({ x: 720, y: G - 50, h: 270, f: -1, lean: 0, lf: [-4, -2], ln: [6, 2], af: [10, 20], an: [100, 150], dress: 'long', beard: 1, hat: 'wreath', robeTop: 1, front: L => wreathSvg(add(L.hN, [0.4 * L.u, -0.5 * L.u]), 0.55 * L.u) + render([P([], { strokes: [[poly([add(L.hF, [0, -2.5 * L.u]), add(L.hF, [0, 3.2 * L.u])], false), 0.15 * L.u]] })]) }).svg;
  // prize tripod
  const tx = 560;
  s += render([P([sm([[tx - 50, G - 150], [tx + 50, G - 150], [tx + 40, G - 110], [tx, G - 98], [tx - 40, G - 110]])], { inc: pline([[tx - 46, G - 140], [tx + 46, G - 140]]), strokes: [[poly([[tx - 40, G - 120], [tx - 60, G]], false), 6], [poly([[tx + 40, G - 120], [tx + 60, G]], false), 6], [poly([[tx, G - 100], [tx, G]], false), 6], [circ([tx - 42, G - 165], 12), 5], [circ([tx + 42, G - 165], 12), 5]] })]);
  s += wreathSvg([tx, G - 172], 18);
  // sled with rider and pusher
  const sx = 1060;
  s += render([P([], { strokes: [[sm([[sx + 130, G - 6], [sx - 90, G - 6], [sx - 125, G - 24], [sx - 115, G - 40]], false), 6], [poly([[sx - 120, G - 36], [sx + 90, G - 36]], false), 9], [poly([[sx - 90, G - 6], [sx - 90, G - 36]], false), 5], [poly([[sx + 50, G - 6], [sx + 50, G - 36]], false), 5]] })]);
  s += human({ x: sx + 10, h: 230, f: -1, lean: -14, lf: [84, 92, 100], ln: [78, 88, 100], af: [165, 178], an: [140, 165], dress: 'short', beard: 0, hat: 'santa', fly: G - 44 }).svg;
  s += human({ x: sx + 200, y: G, h: 290, f: -1, lean: 40, lf: [-55, -85, 70], ln: [30, 0], af: [95, 100], an: [100, 110], dress: 'short', beard: 1, hat: 'pilos' }).svg;
  s += groundBand({ ph: 8 });
  return s;
};

// 12. Heracles hauls an enormous pine, villagers cheer
SCENES[12] = () => {
  let s = snowfall(80, [0, 0, W, G]);
  s += cloud(90, 50, 24) + cloud(1380, 40, 22, -1);
  const hx = 700;
  const he = human({ x: hx, y: G, h: 318, f: 1, lean: 16, lf: [-32, -55, 70], ln: [42, 5], af: [130, 175], an: [70, 150], dress: 'short', beard: 1, hat: 'lion' });
  const tree = pine(0, 0, 640, 150, { snow: 1, tiers: 6 });
  s += `<g transform="translate(${f1(hx - 300)} 262) rotate(64)">${tree}</g>`;
  s += he.svg;
  // villagers
  const cheer = { af: [165, 175], an: [150, 170] };
  s += human(Object.assign({ x: 80, y: G, h: 280, f: 1, lean: -4, lf: [-10, -10], ln: [15, 0], dress: 'long', fem: 1, skin: PAL.skin, dots: 1, hat: 'fillet' }, cheer)).svg;
  s += human(Object.assign({ x: 230, y: G, h: 230, f: 1, lean: -2, lf: [-25, -40], ln: [40, 0], dress: 'short', hat: 'santa' }, { af: [160, -170], an: [120, 160] })).svg;
  s += human(Object.assign({ x: 1100, y: G, h: 290, f: -1, lean: -6, lf: [-10, -8], ln: [12, 2], dress: 'short', beard: 1, hat: 'wreath' }, cheer)).svg;
  s += human(Object.assign({ x: 1250, y: G, h: 270, f: -1, lean: -3, lf: [-15, -20], ln: [25, 0], dress: 'long', fem: 1, skin: PAL.skin, dots: 1, hat: 'fillet' }, { af: [120, 160], an: [170, -170], front: L => wreathSvg(add(L.hN, [0, -0.5 * L.u]), 0.5 * L.u) })).svg;
  s += human(Object.assign({ x: 1395, y: G, h: 240, f: -1, lean: -2, lf: [-25, -40], ln: [30, 0], dress: 'short', hat: 'santa' }, cheer)).svg;
  s += cypress(1010, G, 160, 34) + cypress(355, G, 150, 32);
  s += human({ x: 905, y: G, h: 200, f: -1, lean: -4, lf: [-20, -30], ln: [30, 0], af: [165, 175], an: [150, 170], dress: 'short', hat: 'santa' }).svg + gift(980, G, 44, 38);
  s += groundBand({ ph: 9 });
  return s;
};

// 13. Athena's owl on a snowy pine branch (night, decorative)
SCENES[13] = () => {
  let s = '';
  for (let i = 0; i < 26; i++) s += snowflake([rr(0, W), rr(10, 330)], rr(6, 14), PAL.fig, 1.6);
  for (let i = 0; i < 50; i++) s += starSvg([rr(0, W), rr(5, 340)], rr(2, 4.5), PAL.hi, 0.4);
  s += moon([1020, 110], 62, PAL.hi);
  // big branch
  const br = [[-20, 300], [300, 280], [700, 262], [1100, 270], [1480, 250]];
  let needles = '';
  for (let i = 0; i < 150; i++) {
    const t = i / 150, x = -10 + t * 1490, y = 300 - t * 45 + Math.sin(t * 9) * 6;
    const up = R() < 0.5;
    needles += pline([[x, y], add([x, y], dv(up ? rr(120, 160) : rr(20, 60), rr(25, 48)))]);
  }
  s += render([P([], { strokes: [[sm(br, false), 22], [sm([[350, 278], [470, 220], [560, 200]], false), 10], [sm([[980, 268], [1080, 315], [1200, 335]], false), 10]] })]);
  s += `<g stroke="${PAL.fig}" stroke-width="3.2" stroke-linecap="round" fill="none">${needles}</g>`;
  s += `<path d="${sm([[-20, 290], [300, 270], [700, 252], [1100, 260], [1480, 240], [1480, 250], [1100, 266], [700, 258], [300, 278], [-20, 296]])}" fill="${PAL.hi}" opacity=".0"/>`;
  // snow on branch
  for (let i = 0; i < 22; i++) { const x = i * 70 + rr(0, 30), y = 300 - x / 1490 * 45 - 14; s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rr(14, 26))}" ry="5" fill="${PAL.snow}" stroke="${PAL.bg}" stroke-width="1.5"/>`; }
  // pine cones
  [[430, 300], [880, 292], [1320, 285]].forEach(([x, y]) => { s += render([P([sm([[x - 12, y], [x + 12, y], [x + 9, y + 34], [x, y + 42], [x - 9, y + 34]])], { inc: [0, 1, 2, 3].map(i => pline([[x - 10, y + 6 + i * 8], [x, y + 11 + i * 8], [x + 10, y + 6 + i * 8]])).join('') })]); });
  // owl
  s += owl([720, 168], 104);
  s += olive([800, 60], [960, 30], 6) + olive([640, 60], [480, 30], 6);
  // holly corners and a wreath of stars
  s += holly([90, 300], 60) + holly([1370, 300], 60) + holly([980, 255], 45) + holly([450, 262], 45);
  // side owls and a hanging bough with baubles
  s += render([P([], { strokes: [[sm([[200, 330], [300, 250], [350, 205]], false), 7]] })]);
  s += owl([350, 168], 30) + owl([540, 228], 26) + owl([1180, 222], 28);
  s += render([P([], { strokes: [[sm([[1480, 12], [1380, 22], [1250, 14], [1120, 30]], false), 9]] })]);
  for (let i = 0; i < 40; i++) { const x = 1120 + i * 9 + rr(-3, 3), y = 24 - Math.sin(i * 0.4) * 6; s += `<path d="${poly([[x, y], add([x, y], dv(rr(-20, 20), rr(18, 32)))], false)}" stroke="${PAL.fig}" stroke-width="2.6" stroke-linecap="round"/>`; }
  s += `<path d="M1180 30V70M1320 22V90M1420 20V60" stroke="${PAL.fig}" stroke-width="1.6"/>` + bauble([1180, 86], 16) + bauble([1320, 108], 18) + bell([1420, 60], 30);
  return s;
};

// 14. Symposium feast with pudding, candles and lyre (crimson)
SCENES[14] = () => {
  let s = '';
  // garland along the top
  for (let i = 0; i < 8; i++) s += garland([i * 190, 10], [(i + 1) * 190, 10], 24);
  for (let i = 0; i <= 8; i++) s += bell([i * 190, 8], 26, PAL.hi);
  const recl = (x, f, prop) => {
    const k = kline(x, G, 300, 120);
    const fig = human(Object.assign({ x: x - f * 60, fly: G - 102, h: 250, f, lean: -12, lf: [75, 95, 90], ln: [85, 100, 95], dress: 'long', beard: 1, hat: 'wreath', robeTop: 1, tilt: 4 }, prop));
    return k + fig.svg;
  };
  const cup = L => render([P([sm([add(L.hN, [-0.6 * L.u, -0.25 * L.u]), add(L.hN, [0.6 * L.u, -0.25 * L.u]), add(L.hN, [0.3 * L.u, 0.1 * L.u]), add(L.hN, [-0.3 * L.u, 0.1 * L.u])])], {})]);
  s += recl(200, 1, { af: [-30, 10], an: [120, 160], front: cup });
  s += recl(1260, -1, { af: [-30, 10], an: [110, 170], front: cup });
  s += table(470, G, 160, 70) + pudding([470, G - 70], 50) + candle(400, G - 70, 40, 8) + candle(540, G - 70, 40, 8);
  s += table(990, G, 160, 70) + krater(990, G - 70, 110) ;
  // central krater and server
  s += krater(730, G, 190);
  s += human({ x: 640, y: G, h: 290, f: 1, lean: 10, lf: walkL, ln: walkN, af: [60, 100], an: [80, 30], dress: 'short', beard: 0, hat: 'wreath', front: L => render([P([], { strokes: [[poly([L.hN, add(L.hN, dv(20, 1.6 * L.u))], false), 0.12 * L.u]] })]) }).svg;
  s += human({ x: 860, y: G, h: 290, f: -1, lean: 3, lf: [-6, -4], ln: [12, 2], af: [40, 125], an: [55, 100], dress: 'long', fem: 1, skin: PAL.skin, dots: 1, hat: 'wreath', tilt: 10, front: L => lyre(add(L.hF, [0.3 * L.u, -0.2 * L.u]), 2.2 * L.u, PAL.fig) }).svg;
  s += candle(1090, G - 70, 40, 8) + holly([890, G - 70], 30);
  s += groundBand({ ph: 10 });
  return s;
};

// 15. Nike places the star on top of a tall tree (crimson)
SCENES[15] = () => {
  let s = '';
  for (let i = 0; i < 40; i++) s += starSvg([rr(0, W), rr(5, 180)], rr(2.5, 5), PAL.hi, 0.4);
  s += pine(730, G, 330, 300, { deco: 1, tiers: 6 });
  // Nike
  const nk = human({ x: 900, fly: 135, h: 250, f: -1, lean: 30, lf: [-40, -70], ln: [-15, -40], af: [130, 140], an: [120, 150], dress: 'long', fem: 1, skin: PAL.skin, dots: 1, wings: 1, wingS: 0.8, wingA: -10, hat: 'fillet', tilt: 15,
    front: L => starSvg(add(lerp(L.hF, L.hN, 0.5), [0.5 * L.u, -0.2 * L.u]), 1.05 * L.u, PAL.hi, 0.4) });
  s += nk.svg;
  const st = nk.g(add(lerp(nk.L.hF, nk.L.hN, 0.5), [0.5 * nk.L.u, -0.2 * nk.L.u]));
  for (let i = 0; i < 16; i++) { const a = i * 22.5; s += `<path d="${poly([add(st, dv(a, 34)), add(st, dv(a, i % 2 ? 46 : 60))], false)}" stroke="${PAL.hi}" stroke-width="2"/>`; }
  // offering bearers
  s += human({ x: 90, y: G, h: 290, f: 1, lean: 4, lf: walkL, ln: walkN, af: [150, -170], an: [160, -178], dress: 'short', beard: 1, hat: 'wreath', front: giftOnHead(1.8, 1.5) }).svg;
  s += human({ x: 270, y: G, h: 285, f: 1, lean: 3, lf: walkL, ln: walkN, af: [20, 95], an: [40, 120], dress: 'long', fem: 1, skin: PAL.skin, dots: 1, hat: 'fillet', front: L => wreathSvg(add(L.hN, [0.2 * L.u, -0.6 * L.u]), 0.7 * L.u) }).svg;
  s += human({ x: 450, y: G, h: 290, f: 1, lean: -6, lf: [-8, -6], ln: [10, 2], af: [160, 175], an: [150, 165], dress: 'short', beard: 0, hat: 'santa', tilt: 15 }).svg;
  s += krater(560, G, 100) + gift(620, G, 50, 44) + gift(850, G, 60, 50) + gift(905, G, 36, 30);
  s += human({ x: 1040, y: G, h: 290, f: -1, lean: -5, lf: [-8, -6], ln: [10, 2], af: [150, 170], an: [130, 160], dress: 'long', beard: 1, hat: 'wreath', robeTop: 1, tilt: 15 }).svg;
  s += human({ x: 1220, y: G, h: 285, f: -1, lean: 4, lf: walkL, ln: walkN, af: [45, 135], an: [35, 120], dress: 'long', fem: 1, skin: PAL.skin, dots: 1, hat: 'wreath', front: giftInFront(1.8, 1.6) }).svg;
  s += human({ x: 1395, y: G, h: 295, f: -1, lean: 4, lf: walkL, ln: walkN, af: [-20, 10], an: [60, 130], dress: 'short', beard: 1, hat: 'santa', front: L => candle(L.hN[0], L.hN[1] + 0.2 * L.u, 1.0 * L.u, 0.22 * L.u) }).svg;
  s += groundBand({ ph: 11 });
  return s;
};

function renderScene(n) {
  setPal(PALETTE_OF[n] || 'terra');
  R = rng(n * 7919 + 13);
  const content = SCENES[n] ? SCENES[n]() : '';
  return frame(content, n);
}
