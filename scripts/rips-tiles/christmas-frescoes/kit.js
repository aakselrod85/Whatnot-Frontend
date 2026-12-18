// Black-figure fresco kit: procedural SVG builders for figures, animals and props.
// Everything is drawn in "silhouette + incision" style: each part is first drawn
// as a halo in the ground colour (that is what makes the incised separation lines
// between overlapping silhouettes), then filled, then incised details are stroked.

const W = 1460, H = 365, G = 350; // canvas + ground line
let PAL;
let LW = 2; // incision line width
const PALS = {
  terra: { bg: '#d8712b', mott: '#b8561d', light: '#ec9447', fig: '#1d100b', line: '#d8712b', hi: '#f2e2bf', snow: '#f4e6c8', skin: '#f2e2bf' },
  crimson: { bg: '#a3201d', mott: '#7a1413', light: '#c2392c', fig: '#170a08', line: '#c0503a', hi: '#d9a441', snow: '#f1dfb8', skin: '#f1dfb8' },
  night: { bg: '#15223f', mott: '#0b1429', light: '#22345c', fig: '#eadcba', line: '#15223f', hi: '#d9a441', snow: '#eadcba', skin: null },
};
function setPal(k) { PAL = PALS[k]; PAL.name = k; }

// ---------- rng ----------
function rng(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
let R = rng(1);
const rr = (a, b) => a + (b - a) * R();

// ---------- geometry ----------
const D2R = Math.PI / 180;
const dv = (a, l) => [Math.sin(a * D2R) * l, Math.cos(a * D2R) * l]; // 0 = down, 90 = forward(+x), 180 = up
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const mul = (p, k) => [p[0] * k, p[1] * k];
const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
const rot = (p, a) => { const c = Math.cos(a * D2R), s = Math.sin(a * D2R); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; };
const f1 = v => Math.round(v * 10) / 10;
const pt = p => f1(p[0]) + ' ' + f1(p[1]);
const circ = (c, r) => `M${f1(c[0] - r)} ${f1(c[1])}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0Z`;
const ell = (c, rx, ry, a = 0) => `<ellipse cx="${f1(c[0])}" cy="${f1(c[1])}" rx="${f1(rx)}" ry="${f1(ry)}" transform="rotate(${f1(a)} ${f1(c[0])} ${f1(c[1])})"/>`;
const mp = (list, fn) => list.map(p => { const q = fn(p[0], p[1]); return p[2] ? [q[0], q[1], 1] : q; });

// Catmull-Rom smoothing; points flagged [x,y,1] are sharp corners.
function sm(pts, closed = true) {
  const n = pts.length;
  if (n < 2) return '';
  const get = i => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  let d = `M${pt(pts[0])}`;
  const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const c1 = p1[2] ? p1 : [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = p2[2] ? p2 : [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${pt(c1)} ${pt(c2)} ${pt(p2)}`;
  }
  return d + (closed ? 'Z' : '');
}
const poly = (pts, closed = true) => 'M' + pts.map(pt).join('L') + (closed ? 'Z' : '');
const line = (pts) => `<path d="${sm(pts, false)}"/>`;
const pline = (pts) => `<path d="${poly(pts, false)}"/>`;

// tapered limb segment with optional muscle bulge on one side
function seg(p, q, w1, w2, bul = 0, side = 1, caps = true) {
  const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1;
  const n = [-dy / L, dx / L];
  const a1 = add(p, mul(n, w1 / 2)), a2 = add(q, mul(n, w2 / 2));
  const b1 = add(p, mul(n, -w1 / 2)), b2 = add(q, mul(n, -w2 / 2));
  const m = lerp(p, q, 0.45), o = (w1 + w2) / 4;
  const c1 = add(m, mul(n, o + (side > 0 ? bul : 0)));
  const c2 = add(m, mul(n, -(o + (side < 0 ? bul : 0))));
  const out = [`M${pt(a1)}Q${pt(c1)} ${pt(a2)}L${pt(b2)}Q${pt(c2)} ${pt(b1)}Z`];
  if (caps) out.push(circ(p, w1 / 2), circ(q, w2 / 2));
  return out;
}
function spiralPts(c, r, turns = 1.6, a0 = 0, dir = 1) {
  const out = [], N = Math.ceil(turns * 18);
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = (a0 + dir * t * turns * 360) * D2R, rad = r * (1 - t * 0.92);
    out.push([c[0] + Math.cos(a) * rad, c[1] + Math.sin(a) * rad]);
  }
  return out;
}

// ---------- part rendering ----------
// part: {shapes:[d], strokes:[[d,w]], inc:svg, fill, incCol, after:svg, halo:width|0}
function P(shapes, o = {}) { return Object.assign({ shapes: shapes || [] }, o); }
function render(parts) {
  return parts.filter(Boolean).map(p => {
    if (typeof p === 'string') return p;
    const fill = p.fill || PAL.fig, hw = p.halo === 0 ? 0 : (p.halo || LW * 2.2);
    const st = p.strokes || [];
    let s = '';
    if (hw) {
      s += `<g fill="${PAL.bg}" stroke="${PAL.bg}" stroke-width="${f1(hw)}" stroke-linejoin="round">${p.shapes.map(d => `<path d="${d}"/>`).join('')}</g>`;
      if (st.length) s += `<g fill="none" stroke="${PAL.bg}" stroke-linecap="round" stroke-linejoin="round">${st.map(([d, w]) => `<path d="${d}" stroke-width="${f1(w + hw)}"/>`).join('')}</g>`;
    }
    s += `<g fill="${fill}">${p.shapes.map(d => `<path d="${d}"/>`).join('')}</g>`;
    if (st.length) s += `<g fill="none" stroke="${fill}" stroke-linecap="round" stroke-linejoin="round">${st.map(([d, w]) => `<path d="${d}" stroke-width="${f1(w)}"/>`).join('')}</g>`;
    if (p.inc) {
      const ic = p.incCol || PAL.line;
      s += `<g fill="none" stroke="${ic}" color="${ic}" stroke-width="${f1(p.lw || LW)}" stroke-linecap="round" stroke-linejoin="round">${p.inc}</g>`;
    }
    if (p.after) s += p.after;
    return p.t ? `<g transform="${p.t}">${s}</g>` : s;
  }).join('');
}
const dot = (c, r, col) => `<circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="${f1(r)}" fill="${col || 'currentColor'}" stroke="none"/>`;
const fillPath = (d, col, extra = '') => `<path d="${d}" fill="${col}" ${extra}/>`;

// ---------- heads ----------
function headParts(c, Rh, o) {
  const tilt = o.tilt || 0;
  const Hm = (x, y) => add(c, rot([x * Rh, y * Rh], -tilt));
  const M = l => mp(l, Hm);
  const skin = o.skin || null;
  const parts = [];
  const icSkin = skin ? PAL.fig : PAL.line;
  // face / skull
  const face = o.fem
    ? [[-0.95, 0.15], [-1.0, -0.35], [-0.75, -0.85], [-0.25, -1.05], [0.3, -0.98], [0.68, -0.7], [0.82, -0.35], [0.86, -0.22], [1.18, 0.2, 1], [0.92, 0.3], [0.97, 0.44], [0.88, 0.54], [0.9, 0.66], [0.72, 0.92], [0.35, 0.98], [-0.2, 0.85], [-0.6, 0.6]]
    : [[-0.95, 0.15], [-1.0, -0.35], [-0.75, -0.85], [-0.25, -1.05], [0.3, -0.98], [0.7, -0.7], [0.85, -0.35], [0.9, -0.2], [1.27, 0.24, 1], [0.95, 0.31], [1.0, 0.45], [0.9, 0.55], [0.95, 0.68], [0.8, 0.95], [0.4, 1.0], [-0.2, 0.85], [-0.6, 0.6]];
  let inc = '';
  if (o.hat !== 'helmet') {
    inc += `<circle cx="${f1(Hm(0.5, -0.12)[0])}" cy="${f1(Hm(0.5, -0.12)[1])}" r="${f1(0.14 * Rh)}"/>` + dot(Hm(0.52, -0.12), 0.055 * Rh);
    inc += line(M([[0.32, -0.32], [0.55, -0.36], [0.74, -0.3]]));
    inc += line(M([[0.93, 0.5], [0.76, 0.5]]));
  }
  parts.push(P([sm(M(face))], { fill: skin || PAL.fig, inc, incCol: icSkin }));
  // hair / beard
  const hs = []; let hinc = '';
  if (o.hat !== 'helmet' && o.hat !== 'lion') {
    if (o.fem) {
      hs.push(sm(M([[0.45, -0.85], [0.0, -1.1], [-0.6, -1.0], [-1.05, -0.5], [-1.15, 0.4], [-1.05, 1.3], [-0.75, 1.75, 1], [-0.5, 1.2], [-0.45, 0.45], [-0.1, -0.15], [0.25, -0.5]])));
      hs.push(circ(Hm(-0.9, -0.85), 0.42 * Rh));
      hinc += line(M([[-0.75, -0.2], [-0.85, 0.6], [-0.78, 1.4]])) + line(M([[-0.95, -0.1], [-1.0, 0.7], [-0.92, 1.3]]));
    } else {
      hs.push(sm(M([[0.5, -0.8], [0.0, -1.08], [-0.6, -1.0], [-1.05, -0.5], [-1.15, 0.4], [-1.1, 1.2], [-0.85, 1.65, 1], [-0.55, 1.15], [-0.5, 0.55], [-0.2, 0.1], [0.05, -0.45]])));
      hinc += line(M([[-0.6, -0.3], [-0.75, 0.5], [-0.72, 1.3]])) + line(M([[-0.85, -0.2], [-0.95, 0.6], [-0.9, 1.3]]));
      hinc += line(M([[0.42, -0.86], [-0.1, -0.78], [-0.55, -0.5]]));
    }
  }
  if (o.beard) {
    hs.push(sm(M([[-0.35, 0.35], [0.1, 0.7], [0.62, 0.76], [0.95, 0.7, 1], [1.08, 1.0], [1.12, 1.55, 1], [0.6, 1.4], [0.1, 1.15], [-0.35, 0.8]])));
    hinc += line(M([[0.25, 0.85], [0.55, 1.15], [0.95, 1.35]])) + line(M([[0.5, 0.82], [0.8, 1.05], [1.0, 1.2]]));
    hinc += line(M([[0.62, 0.62], [0.78, 0.6], [0.92, 0.66]]));
  }
  if (hs.length) parts.push(P(hs, { inc: hinc }));
  // hats
  const hat = o.hat;
  if (hat === 'santa') {
    parts.push(P([sm(M([[-0.95, -0.6], [-0.4, -0.98], [0.3, -1.05], [0.8, -0.8], [0.55, -1.45], [0.0, -1.95], [-0.7, -2.25], [-1.4, -2.15], [-1.85, -1.6, 1], [-1.55, -1.75], [-1.1, -1.8], [-0.75, -1.4]]))],
      { inc: line(M([[0.3, -1.3], [-0.3, -1.8], [-1.1, -2.0]])) }));
    const band = sm(M([[-1.08, -0.2], [-1.02, -0.68], [-0.55, -1.02], [0.1, -1.15], [0.72, -0.95], [0.98, -0.62], [0.8, -0.4], [0.2, -0.62], [-0.45, -0.52], [-0.82, -0.05]]));
    parts.push(fillPath(band, PAL.hi, `stroke="${PAL.fig}" stroke-width="${LW * 0.6}"`));
    const pp = Hm(-1.82, -1.55);
    parts.push(`<circle cx="${f1(pp[0])}" cy="${f1(pp[1])}" r="${f1(0.33 * Rh)}" fill="${PAL.hi}" stroke="${PAL.fig}" stroke-width="${LW * 0.6}"/>`);
  } else if (hat === 'helmet') {
    const crest = M([[0.35, -1.15], [0.3, -1.6], [-0.2, -1.98], [-0.9, -2.0], [-1.55, -1.6], [-1.95, -0.85], [-2.05, -0.15, 1], [-1.7, -0.65], [-1.28, -1.15], [-0.6, -1.42], [0.0, -1.32]]);
    let cinc = '';
    const cl = M([[0.2, -1.42], [-0.25, -1.68], [-0.9, -1.72], [-1.42, -1.38], [-1.8, -0.7]]);
    for (let i = 0; i < cl.length - 1; i++) for (let t = 0; t < 1; t += 0.25) {
      const p = lerp(cl[i], cl[i + 1], t), d = sub(cl[i + 1], cl[i]), L = Math.hypot(d[0], d[1]);
      const nn = [-d[1] / L * 0.2 * Rh, d[0] / L * 0.2 * Rh];
      cinc += pline([add(p, nn), sub(p, nn)]);
    }
    parts.push(P([sm(crest)], { inc: cinc }));
    const helm = M([[-1.08, 0.7], [-1.15, -0.2], [-0.88, -0.88], [-0.25, -1.18], [0.45, -1.08], [0.92, -0.65], [1.08, -0.1], [1.12, 0.62, 1], [0.88, 1.0, 1], [0.45, 1.0], [0.2, 0.78], [-0.2, 0.78], [-0.45, 1.0, 1]]);
    let hinc2 = pline(M([[1.1, -0.12], [0.28, -0.14]])) + pline(M([[0.98, -0.06], [1.04, 0.5]]));
    hinc2 += line(M([[0.9, 0.98], [0.62, 0.4], [0.5, 0.0], [0.28, -0.14]]));
    hinc2 += line(M([[-0.95, -0.42], [-0.2, -0.62], [0.55, -0.55], [1.0, -0.35]]));
    hinc2 += `<circle cx="${f1(Hm(0.66, -0.28)[0])}" cy="${f1(Hm(0.66, -0.28)[1])}" r="${f1(0.11 * Rh)}"/>`;
    hinc2 += line(M([[-0.95, 0.65], [-0.55, 0.3], [-0.2, 0.5]]));
    parts.push(P([sm(helm)], { inc: hinc2 }));
  } else if (hat === 'petasos') {
    parts.push(P([sm(M([[-0.75, -0.62], [-0.6, -1.25], [0.0, -1.42], [0.55, -1.2], [0.72, -0.7]])),
      sm(M([[-1.6, -0.42], [-0.8, -0.78], [0.3, -0.86], [1.4, -0.58, 1], [0.45, -0.62], [-0.8, -0.48]]))],
      { strokes: [[sm(M([[-0.3, -1.3], [-0.6, -1.75], [-1.05, -1.9]]), false), 0.12 * Rh], [sm(M([[-0.2, -1.25], [-0.6, -1.55], [-1.15, -1.55]]), false), 0.1 * Rh]] }));
  } else if (hat === 'lion') {
    const lp = M([[-1.2, 1.3], [-1.2, -0.3], [-0.78, -1.08], [0.05, -1.25], [0.75, -1.0], [1.2, -0.62], [1.38, -0.32, 1], [1.0, -0.25], [0.88, -0.42], [0.3, -0.62], [-0.3, -0.45], [-0.55, 0.3], [-0.5, 1.3]]);
    let li = `<circle cx="${f1(Hm(0.62, -0.78)[0])}" cy="${f1(Hm(0.62, -0.78)[1])}" r="${f1(0.1 * Rh)}"/>`;
    for (let i = 0; i < 5; i++) li += pline(M([[-0.95, -0.4 + i * 0.32], [-0.72, -0.25 + i * 0.32], [-0.95, -0.1 + i * 0.32]]));
    li += line(M([[1.05, -0.45], [0.85, -0.52]]));
    parts.push(P([sm(lp), sm(M([[-0.3, -1.1], [-0.15, -1.48, 1], [0.15, -1.15]]))], { inc: li }));
  } else if (hat === 'wreath' || hat === 'fillet') {
    let lv = '';
    const arc = M([[0.65, -0.8], [0.2, -1.05], [-0.3, -1.08], [-0.75, -0.85], [-1.0, -0.4]]);
    if (hat === 'wreath') {
      for (let i = 0; i < arc.length - 1; i++) {
        const p = lerp(arc[i], arc[i + 1], 0.5), d = sub(arc[i + 1], arc[i]), a = Math.atan2(d[1], d[0]) / D2R;
        lv += ell(add(p, [0, -0.12 * Rh]), 0.24 * Rh, 0.09 * Rh, a - 30) + ell(add(p, [0, 0.1 * Rh]), 0.24 * Rh, 0.09 * Rh, a + 30);
      }
      parts.push(`<g fill="${PAL.hi}" stroke="${PAL.fig}" stroke-width="${LW * 0.5}">${lv}</g>`);
    } else {
      parts.push(`<path d="${sm(arc, false)}" fill="none" stroke="${PAL.hi}" stroke-width="${f1(0.13 * Rh)}" stroke-linecap="round"/>`);
    }
  } else if (hat === 'pilos') {
    parts.push(P([sm(M([[-0.95, -0.42], [-0.65, -1.05], [-0.1, -2.0, 1], [0.55, -1.0], [0.88, -0.5]]))], { inc: line(M([[-0.85, -0.6], [0.0, -0.78], [0.8, -0.62]])) }));
  }
  return parts;
}

// ---------- wings ----------
function wingShape(base, s, a, mirror = 1) {
  const lead = [[0.35, -0.3], [0, 0], [-0.2, -1.0], [-0.55, -2.3], [-0.95, -3.5], [-0.85, -4.4], [-0.4, -4.78, 1]];
  const NT = 7, A = [-1.45, -4.3], B = [-1.25, -0.45];
  const trail = [];
  for (let i = 0; i < NT; i++) {
    const t = i / (NT - 1), tip = lerp(A, B, t);
    trail.push([tip[0] - 0.4 * Math.sin(t * Math.PI), tip[1], 1]);
    if (i < NT - 1) { const t2 = (i + 0.5) / (NT - 1), nb = lerp(A, B, t2); trail.push([nb[0] - 0.4 * Math.sin(t2 * Math.PI) + 0.28, nb[1], 1]); }
  }
  const pts = [...lead.slice(1), [-0.9, -4.6], ...trail, [0.2, -0.2]];
  const M = l => mp(l, (x, y) => add(base, rot([x * s * mirror, y * s], a)));
  let inc = '';
  inc += line(M([[0.05, -0.4], [-0.25, -1.4], [-0.6, -2.6], [-0.85, -3.5]]));
  for (let i = 0; i < NT - 1; i++) {
    const t2 = (i + 0.5) / (NT - 1), nb = lerp(A, B, t2);
    const notch = [nb[0] - 0.4 * Math.sin(t2 * Math.PI) + 0.28, nb[1]];
    const inner = [notch[0] + 0.45, notch[1] + 0.1];
    inc += pline(M([notch, inner]));
  }
  for (let i = 0; i < 4; i++) { const p0 = lerp([-0.05, -0.6], [-0.6, -2.9], i / 4), p1 = lerp([-0.05, -0.6], [-0.6, -2.9], (i + 1) / 4); inc += `<path d="M${pt(M([p0])[0])}Q${pt(M([[(p0[0] + p1[0]) / 2 - 0.4, (p0[1] + p1[1]) / 2 + 0.1]])[0])} ${pt(M([p1])[0])}"/>`; }
  return P([sm(M(pts))], { inc });
}

// ---------- human figure ----------
// o: x, y (ground), h (height px), f (1 right / -1 left), lean, af/an (far/near arm [upper, fore] abs angles),
//    lf/ln (far/near leg [thigh, shin, footDir?]), dress: short|long|none, hat, beard, fem, skin, wings, sandals,
//    fly (y of pelvis instead of grounding), back/mid/front(L) callbacks returning local-coord svg.
function human(o) {
  const u = o.h / 8, f = o.f || 1;
  const lean = o.lean || 0;
  const up = dv(180 - lean, 1), rt = [Math.cos(lean * D2R), Math.sin(lean * D2R)];
  const T = (x, y) => [(x * rt[0] - y * up[0]) * u, (x * rt[1] - y * up[1]) * u];
  const fem = !!o.fem;
  const skin = o.skin || null;
  const sw = fem ? 0.62 : 0.85;
  const legs = [o.lf || [6, -3], o.ln || [-6, 3]].map((a, i) => {
    const h = T(i ? 0.18 : -0.18, 0);
    const k = add(h, dv(a[0], 1.95 * u)); const an = add(k, dv(a[1], 1.85 * u));
    const fd = a[2] != null ? a[2] : Math.min(90, a[1] + 90);
    const toe = add(an, dv(fd, 0.9 * u));
    return { h, k, an, toe, fd };
  });
  let oy;
  if (o.fly != null) oy = o.fly;
  else { let b = -1e9; legs.forEach(l => { b = Math.max(b, l.toe[1] + 0.06 * u, l.an[1] + 0.17 * u); }); oy = o.y - b; }
  const shF = T(-sw + 0.28, -2.3), shN = T(sw - 0.28, -2.3);
  const arms = [o.af || [-12, -5], o.an || [12, 5]].map((a, i) => {
    const s = i ? shN : shF;
    const e = add(s, dv(a[0], 1.4 * u)); const w = add(e, dv(a[1], 1.25 * u)); const hd = add(w, dv(a[1], 0.12 * u));
    return { s, e, w, hd };
  });
  const neckB = T(0.05, -2.45), headC = add(T(0.14, -3.25), [(o.hx || 0) * u, (o.hy || 0) * u]);
  const L = { u, T, legs, arms, headC, neckB, hF: arms[0].hd, hN: arms[1].hd, f };
  const g = p => [o.x + f * p[0], oy + p[1]];
  const ls = fem ? 0.85 : 1;
  const legShapes = l => [...seg(l.h, l.k, 0.78 * u * ls, 0.5 * u * ls, 0.1 * u, -1), ...seg(l.k, l.an, 0.52 * u * ls, 0.27 * u * ls, 0.17 * u * ls, 1), ...seg(add(l.an, dv(l.fd + 180, 0.12 * u)), l.toe, 0.36 * u * ls, 0.12 * u, 0, 1)];
  const armShapes = a => [...seg(a.s, a.e, 0.56 * u * ls, 0.4 * u * ls, 0.07 * u, 1), ...seg(a.e, a.w, 0.4 * u * ls, 0.26 * u * ls, 0.06 * u, 1), sm(handPts(a))];
  function handPts(a) {
    const d = sub(a.w, a.e), ang = Math.atan2(d[0], d[1]) / D2R;
    const c = add(a.w, dv(ang, 0.12 * u));
    return [add(c, dv(ang + 90, 0.16 * u)), add(c, dv(ang + 25, 0.3 * u)), add(c, dv(ang - 25, 0.3 * u)), add(c, dv(ang - 90, 0.16 * u)), add(c, dv(ang + 180, 0.14 * u))];
  }
  const legInc = l => {
    let s = line([lerp(l.k, l.an, 0.15), lerp(l.k, l.an, 0.35)]);
    if (o.sandals) { /* drawn as wings */ }
    return s;
  };
  const sandal = l => o.sandals ? wingShape(add(l.an, dv(l.fd + 180, 0.05 * u)), 0.22 * u, l.fd - 150 + 90, 1) : null;
  const torsoPts = fem
    ? [[-0.55, 0.2], [-0.45, -0.9], [-0.5, -1.7], [-sw, -2.25], [-0.45, -2.55], [-0.18, -2.62], [0.2, -2.62], [0.45, -2.55], [sw, -2.25], [0.7, -1.85], [0.55, -1.5], [0.42, -0.9], [0.55, 0.2]]
    : [[-0.62, 0.2], [-0.5, -0.9], [-0.62, -1.7], [-sw, -2.22], [-0.52, -2.55], [-0.2, -2.65], [0.2, -2.65], [0.52, -2.55], [sw, -2.22], [0.72, -1.75], [0.55, -1.5], [0.45, -0.9], [0.62, 0.2]];
  const TT = l => mp(l, T);
  let tinc = '';
  if (o.dress !== 'long' && !fem && !o.robeTop) {
    tinc += line(TT([[-0.42, -2.4], [0, -2.3], [0.42, -2.4]]));
    tinc += line(TT([[-0.55, -2.05], [-0.35, -1.68], [-0.02, -1.72]])) + line(TT([[0.05, -1.72], [0.38, -1.66], [0.6, -1.95]]));
    tinc += line(TT([[0.02, -1.55], [0.0, -1.15]])) + line(TT([[-0.32, -1.45], [-0.12, -1.25], [-0.05, -1.0]])) + line(TT([[0.36, -1.45], [0.16, -1.25], [0.08, -1.0]]));
  }
  if (o.dress === 'long' || fem || o.robeTop) {
    tinc += line(TT([[-0.45, -2.35], [0.05, -2.15], [0.48, -2.35]]));
    for (let i = 0; i < 3; i++) tinc += line(TT([[-0.25 + i * 0.25, -2.0], [-0.3 + i * 0.27, -1.1]]));
  }
  const parts = [];
  if (o.back) parts.push(o.back(L));
  if (o.wings) {
    const wa = o.wingA || 0, ws = o.wingS || 0.6;
    parts.push(wingShape(T(-0.3, -2.25), ws * u, wa + 12, 1));
    parts.push(wingShape(T(-0.55, -2.15), ws * u, wa - 8, 1));
  }
  parts.push(P(armShapes(arms[0]), { fill: skin || PAL.fig, inc: line([lerp(arms[0].e, arms[0].w, 0.0), lerp(arms[0].e, arms[0].w, 0.0)]) }));
  parts.push(sandal(legs[0]));
  parts.push(P(legShapes(legs[0]), { fill: skin || PAL.fig, inc: skin ? '' : legInc(legs[0]), incCol: skin ? PAL.fig : PAL.line }));
  const torso = [sm(TT(torsoPts)), ...seg(neckB, headC, 0.5 * u * ls, 0.45 * u * ls, 0, 1, false)];
  parts.push(P(torso, { inc: tinc }));
  if (skin) parts.push(P([...seg(neckB, headC, 0.45 * u * ls, 0.42 * u * ls, 0, 1, false)], { fill: skin, halo: 0 }));
  const dressLong = o.dress === 'long';
  if (dressLong) parts.push(P(legShapes(legs[1]), { fill: skin || PAL.fig }));
  else { parts.push(sandal(legs[1])); parts.push(P(legShapes(legs[1]), { fill: skin || PAL.fig, inc: skin ? '' : legInc(legs[1]), incCol: skin ? PAL.fig : PAL.line })); }
  // dress
  if (o.dress === 'short' || o.dress === 'long') {
    const wb = T(-0.6, -0.85), wf = T(0.55, -0.85);
    let hb, hf, hy;
    if (o.dress === 'short') {
      const tp = legs.map(l => lerp(l.h, l.k, 0.62));
      hy = Math.max(tp[0][1], tp[1][1], 0.9 * u) + 0.12 * u;
      hb = [Math.min(tp[0][0], tp[1][0], wb[0]) - 0.4 * u, hy];
      hf = [Math.max(tp[0][0], tp[1][0], wf[0]) + 0.45 * u, hy];
    } else {
      hy = Math.max(legs[0].an[1], legs[1].an[1]) + 0.05 * u;
      hb = [Math.min(legs[0].an[0], legs[1].an[0], wb[0]) - 0.35 * u, hy];
      hf = [Math.max(legs[0].an[0], legs[1].an[0], wf[0]) + 0.3 * u, hy];
    }
    // hem with archaic zig-zag folds
    const hem = [];
    const nz = o.dress === 'long' ? 9 : 7;
    for (let i = 0; i <= nz; i++) {
      const t = i / nz; const p = lerp(hf, hb, t);
      hem.push([p[0], p[1] + (i % 2 ? -0.12 * u : 0.1 * u) + Math.sin(t * Math.PI) * 0.15 * u, 1]);
    }
    const dpts = [[...wb, 1], [...wf, 1], ...hem];
    let dinc = line([lerp(wb, wf, 0), lerp(wb, wf, 1)].map((p, i) => add(p, [0, 0.2 * u])));
    const np = o.dress === 'long' ? 7 : 5;
    for (let i = 1; i < np; i++) {
      const t = i / np;
      dinc += line([add(lerp(wb, wf, t), [0, 0.25 * u]), lerp(hb, hf, t + (t - 0.5) * 0.1)].map((p, j) => j ? add(p, [0, -0.15 * u]) : p));
    }
    dinc += line([add(hb, [0.1 * u, -0.3 * u]), add(lerp(hb, hf, 0.5), [0, -0.15 * u]), add(hf, [-0.1 * u, -0.3 * u])]);
    let after = '';
    if (o.dots) {
      for (let i = 0; i < 6; i++) { const p = lerp(add(hb, [0.3 * u, -0.6 * u]), add(hf, [-0.3 * u, -0.6 * u]), i / 5); after += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(0.07 * u)}" fill="${PAL.hi}"/>`; }
    }
    parts.push(P([sm(dpts)], { inc: dinc, after }));
  }
  parts.push(...headParts(headC, 0.6 * u, { tilt: o.tilt, fem, skin, beard: o.beard, hat: o.hat }));
  if (o.mid) parts.push(o.mid(L));
  parts.push(P(armShapes(arms[1]), { fill: skin || PAL.fig, inc: skin ? '' : line([lerp(arms[1].s, arms[1].e, 0.3), lerp(arms[1].s, arms[1].e, 0.55)]), incCol: skin ? PAL.fig : PAL.line }));
  if (o.front) parts.push(o.front(L));
  const svg = `<g transform="translate(${f1(o.x)} ${f1(oy)}) scale(${f} 1)">${render(parts)}</g>`;
  return { svg, L, g, oy };
}

// ---------- quadrupeds ----------
// o: x, y ground (or fly = barrel centre y), s (body length px), f, pose: gallop|stand|trot|leap, deer, wings
function beast(o) {
  const s = o.s, f = o.f || 1, deer = !!o.deer;
  const S = (x, y) => [x * s, y * s];
  const MS = l => mp(l, S);
  const poses = {
    gallop: { fn: [100, 60], ff: [75, 20], hn: [-40, -100], hf: [-15, -60] },
    fly: { fn: [112, 78], ff: [92, 45], hn: [-58, -112], hf: [-35, -85] },
    stand: { fn: [4, 0], ff: [-6, -2], hn: [-12, 6], hf: [8, -4] },
    trot: { fn: [70, -5], ff: [-15, 0], hn: [-20, 15], hf: [25, -30] },
    leap: { fn: [140, 60], ff: [150, 80], hn: [-20, -40], hf: [-5, -25] },
  };
  const ps = Object.assign({}, poses[o.pose || 'gallop'], o.legs || {});
  const lt = deer ? 0.85 : 1;
  const leg = (base, a, front) => {
    const k = add(base, dv(a[0], (front ? 0.3 : 0.32) * s)); const an = add(k, dv(a[1], (front ? 0.3 : 0.3) * s * lt));
    const hoof = add(an, dv(a[1], 0.07 * s));
    return { base, k, an, hoof, a };
  };
  const FB = S(0.33, 0.08), HB = S(-0.38, 0.0);
  const legs = { ff: leg(add(FB, S(-0.05, 0)), ps.ff, 1), fn: leg(FB, ps.fn, 1), hf: leg(add(HB, S(0.05, 0)), ps.hf, 0), hn: leg(HB, ps.hn, 0) };
  let oy;
  if (o.fly != null) oy = o.fly;
  else { let b = -1e9; Object.values(legs).forEach(l => { b = Math.max(b, l.hoof[1] + 0.02 * s); }); oy = Math.min(o.y - b, o.y - (o.lift || 0.62) * s); }
  const legSh = (l, front) => {
    const w = deer ? 0.8 : 1;
    if (front) return [...seg(l.base, l.k, 0.16 * s * w, 0.075 * s * w, 0.02 * s, -1), ...seg(l.k, l.an, 0.065 * s * w, 0.045 * s * w), ...seg(l.an, l.hoof, 0.06 * s * w, 0.075 * s * w)];
    return [...seg(l.base, l.k, 0.17 * s * w, 0.08 * s * w, 0.03 * s, 1), ...seg(l.k, l.an, 0.07 * s * w, 0.045 * s * w), ...seg(l.an, l.hoof, 0.06 * s * w, 0.075 * s * w)];
  };
  const body = deer
    ? [[0.5, -0.02], [0.42, 0.13], [0.1, 0.17], [-0.2, 0.17], [-0.34, 0.22], [-0.48, 0.1], [-0.53, -0.08], [-0.43, -0.18], [-0.1, -0.16], [0.25, -0.2], [0.45, -0.16]]
    : [[0.52, -0.04], [0.44, 0.15], [0.1, 0.2], [-0.2, 0.2], [-0.36, 0.26], [-0.52, 0.12], [-0.56, -0.08], [-0.45, -0.2], [-0.1, -0.18], [0.25, -0.22], [0.45, -0.18]];
  const nr = o.neck || 0;
  const NR = l => mp(l, (x, y) => { const p = rot([x - 0.35, y + 0.1], -nr); return S(p[0] + 0.35, p[1] - 0.1); });
  const neck = deer
    ? [[0.2, -0.16], [0.38, -0.42], [0.52, -0.6], [0.6, -0.68], [0.68, -0.68], [0.9, -0.55], [0.95, -0.47, 1], [0.88, -0.42], [0.72, -0.44], [0.6, -0.4], [0.55, -0.18], [0.5, 0.0]]
    : [[0.2, -0.18], [0.38, -0.48], [0.55, -0.7], [0.62, -0.78], [0.7, -0.77], [0.92, -0.56], [0.98, -0.47, 1], [0.9, -0.41], [0.74, -0.46], [0.62, -0.44], [0.55, -0.2], [0.52, 0.0]];
  const parts = [];
  if (o.back) parts.push(o.back());
  if (o.wings) parts.push(wingShape(S(0.05, -0.18), 0.17 * s, -35, 1));
  parts.push(P([...legSh(legs.ff, 1)], {}));
  parts.push(P([...legSh(legs.hf, 0)], {}));
  // tail
  const tail = deer ? MS([[-0.5, -0.12], [-0.62, -0.2], [-0.66, -0.12, 1], [-0.52, -0.04]])
    : MS([[-0.5, -0.12], [-0.75, -0.1], [-0.92, 0.05], [-0.98, 0.25, 1], [-0.82, 0.08], [-0.6, -0.02]]);
  parts.push(P([sm(tail)], { inc: deer ? '' : line(MS([[-0.6, -0.08], [-0.82, 0.0], [-0.92, 0.18]])) }));
  let binc = '';
  binc += line(MS([[0.3, -0.12], [0.36, 0.08], [0.32, 0.14]])); // shoulder
  binc += line(MS([[-0.28, -0.14], [-0.36, 0.02], [-0.34, 0.1]])); // haunch
  binc += line(MS([[0.18, 0.1], [-0.15, 0.12]])); // belly
  let ninc = '';
  const eye = NR([deer ? [0.74, -0.6] : [0.76, -0.65]])[0];
  ninc += `<circle cx="${f1(eye[0])}" cy="${f1(eye[1])}" r="${f1(0.025 * s)}"/>` + dot(eye, 0.01 * s);
  let mane = null;
  if (!deer) {
    const mp2 = [[0.6, -0.8, 1]];
    for (let i = 0; i <= 8; i++) { const t = i / 8; const p = lerp([0.56, -0.76], [0.2, -0.22], t); mp2.push(i % 2 ? [p[0] - 0.07, p[1] - 0.02, 1] : [p[0] - 0.02, p[1], 1]); }
    mp2.push([0.25, -0.18, 1], [0.48, -0.5], [0.62, -0.72]);
    mane = sm(NR(mp2));
    for (let i = 1; i < 8; i++) { const t = i / 8; const p = lerp([0.55, -0.73], [0.22, -0.22], t); ninc += pline(NR([[p[0] + 0.01, p[1] + 0.01], [p[0] + 0.07, p[1] + 0.04]])); }
  }
  ninc += line(NR([deer ? [0.88, -0.45] : [0.92, -0.45], deer ? [0.8, -0.46] : [0.84, -0.47]]));
  const strokes = [];
  if (deer) {
    const ant = (dx) => {
      const b = NR([[0.66 + dx, -0.66], [0.6 + dx, -0.82], [0.5 + dx, -0.95], [0.4 + dx, -1.08], [0.4 + dx, -1.2], [0.48 + dx, -1.3]]);
      strokes.push([sm(b, false), 0.034 * s]);
      [[0.6, -0.8, 0.7, -0.84, 0.76, -0.95], [0.5, -0.95, 0.58, -1.02, 0.6, -1.13], [0.41, -1.1, 0.33, -1.16, 0.3, -1.26], [0.46, -1.27, 0.55, -1.3, 0.6, -1.38]].forEach(q => strokes.push([sm(NR([[q[0] + dx, q[1]], [q[2] + dx, q[3]], [q[4] + dx, q[5]]]), false), 0.024 * s]));
    };
    ant(-0.07); ant(0);
    // ears
    strokes.push([sm(NR([[0.63, -0.62], [0.55, -0.67]]), false), 0.04 * s]);
  } else {
    strokes.push([sm(NR([[0.62, -0.75], [0.6, -0.86]]), false), 0.035 * s]);
  }
  parts.push(P([sm(MS(body)), sm(NR(neck)), ...(mane ? [mane] : [])], { inc: binc + ninc, strokes }));
  if (o.harness) parts.push(`<path d="${sm(MS([[0.42, -0.18], [0.5, 0.0], [0.42, 0.14]]), false)}" fill="none" stroke="${PAL.hi}" stroke-width="${f1(0.03 * s)}"/>`);
  parts.push(P([...legSh(legs.fn, 1)], {}));
  parts.push(P([...legSh(legs.hn, 0)], {}));
  if (o.wings) parts.push(wingShape(S(0.12, -0.18), 0.19 * s, -15, 1));
  if (o.front) parts.push(o.front());
  const svg = `<g transform="translate(${f1(o.x)} ${f1(oy)}) scale(${f} 1)">${render(parts)}</g>`;
  const g = p => [o.x + f * p[0], oy + p[1]];
  return { svg, g, oy, chest: g(S(0.5, -0.02)), rump: g(S(-0.5, -0.05)), head: g(NR([[0.8, -0.6]])[0]) };
}

// ---------- props ----------
function star8(c, r, ri = 0.42, a0 = 0) {
  const p = [];
  for (let i = 0; i < 16; i++) { const a = (a0 + i * 22.5) * D2R, rad = i % 2 ? r * ri : r; p.push([c[0] + Math.sin(a) * rad, c[1] - Math.cos(a) * rad]); }
  return poly(p);
}
function starSvg(c, r, col, ri) { return `<path d="${star8(c, r, ri)}" fill="${col || PAL.hi}"/>`; }
function snowflake(c, r, col, w = 1.4) {
  let s = '';
  for (let i = 0; i < 3; i++) {
    const a = i * 60;
    s += pline([add(c, dv(a, r)), add(c, dv(a + 180, r))]);
    for (const sgn of [0, 180]) {
      const b = add(c, dv(a + sgn, r * 0.6));
      s += pline([add(b, dv(a + sgn + 40, r * 0.3)), b, add(b, dv(a + sgn - 40, r * 0.3))]);
    }
  }
  return `<g stroke="${col || PAL.snow}" stroke-width="${w}" fill="none" stroke-linecap="round">${s}</g>`;
}
function snowball(c, r) {
  return `<circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="${f1(r)}" fill="${PAL.snow}" stroke="${PAL.bg}" stroke-width="${LW}"/>` +
    `<path d="${sm([add(c, [-r * 0.55, -r * 0.2]), add(c, [-r * 0.3, -r * 0.5]), add(c, [0, -r * 0.6])], false)}" fill="none" stroke="#fff" stroke-width="${f1(Math.max(1, r * 0.12))}" stroke-linecap="round" opacity=".7"/>`;
}
function shield(c, r, emblem = 'star') {
  let inc = `<circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="${f1(r * 0.86)}"/><circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="${f1(r * 0.8)}"/>`;
  let after = '';
  if (emblem === 'star') after = starSvg(c, r * 0.5, PAL.hi, 0.4);
  else if (emblem === 'tree') after = `<path d="${poly([add(c, [0, -r * 0.55]), add(c, [r * 0.22, -r * 0.2]), add(c, [r * 0.12, -r * 0.2]), add(c, [r * 0.34, r * 0.18]), add(c, [r * 0.18, r * 0.18]), add(c, [r * 0.42, r * 0.5]), add(c, [-r * 0.42, r * 0.5]), add(c, [-r * 0.18, r * 0.18]), add(c, [-r * 0.34, r * 0.18]), add(c, [-r * 0.12, -r * 0.2]), add(c, [-r * 0.22, -r * 0.2])])}" fill="${PAL.hi}"/>`;
  else if (emblem === 'flake') after = snowflake(c, r * 0.5, PAL.hi, LW * 1.3);
  else if (emblem === 'wreath') { for (let i = 0; i < 12; i++) { const a = i * 30; after += `<g fill="${PAL.hi}">${ell(add(c, dv(a, r * 0.42)), r * 0.13, r * 0.06, -a)}</g>`; } }
  else if (emblem === 'bell') after = `<path d="${bellPath(add(c, [0, -r * 0.45]), r * 0.85)}" fill="${PAL.hi}"/>`;
  return render([P([circ(c, r)], { inc, after })]);
}
function bellPath(top, h) {
  const x = top[0], y = top[1], w = h * 0.5;
  return `M${f1(x)} ${f1(y)}C${f1(x + w * 0.6)} ${f1(y)} ${f1(x + w * 0.55)} ${f1(y + h * 0.6)} ${f1(x + w)} ${f1(y + h * 0.85)}L${f1(x - w)} ${f1(y + h * 0.85)}C${f1(x - w * 0.55)} ${f1(y + h * 0.6)} ${f1(x - w * 0.6)} ${f1(y)} ${f1(x)} ${f1(y)}Z` + circ([x, y + h * 0.93], h * 0.1);
}
function bell(top, h, col) { return render([P([bellPath(top, h)], { fill: col, inc: line([[top[0] - h * 0.42, top[1] + h * 0.72], [top[0] + h * 0.42, top[1] + h * 0.72]]) })]); }

function pine(x, yb, h, w, o = {}) {
  const tiers = o.tiers || 4; const shapes = []; let inc = ''; let after = '';
  shapes.push(...seg([x, yb], [x, yb - h * 0.2], w * 0.09, w * 0.08, 0, 1, false));
  const top = yb - h;
  for (let i = 0; i < tiers; i++) {
    const ty = top + i * h * 0.19, by = ty + h * (0.3 + i * 0.03), hw = w / 2 * (0.32 + 0.68 * (i + 1) / tiers);
    const pts = [[x, ty - (i ? 0 : 0), 1], [x + hw * 0.45, ty + (by - ty) * 0.55], [x + hw, by, 1]];
    const sc = 5;
    for (let k = 1; k < sc; k++) { const xx = x + hw - 2 * hw * k / sc; pts.push([xx + hw / sc, by - (by - ty) * 0.08, 0]); pts.push([xx, by, 1]); }
    pts.push([x - hw, by, 1], [x - hw * 0.45, ty + (by - ty) * 0.55]);
    shapes.push(sm(pts));
    for (let k = 1; k <= 3; k++) {
      const yy = ty + (by - ty) * k / 4;
      inc += pline([[x - hw * 0.5 * k / 3.2, yy + (by - ty) * 0.18], [x, yy], [x + hw * 0.5 * k / 3.2, yy + (by - ty) * 0.18]]);
    }
    if (o.snow) for (let k = 0; k < 4; k++) { const t = rr(-0.9, 0.9); const sx = x + hw * t, sy = by - (by - ty) * (1 - Math.abs(t)) * 0.4 - 2; after += `<ellipse cx="${f1(sx)}" cy="${f1(sy)}" rx="${f1(w * 0.05)}" ry="${f1(w * 0.025)}" fill="${PAL.snow}"/>`; }
    if (o.deco) {
      for (let k = 0; k < 3 + i; k++) { const t = (k + 0.5) / (3 + i) * 2 - 1; const sx = x + hw * 0.85 * t, sy = by - 3 - (1 - Math.abs(t)) * (by - ty) * 0.18; after += `<circle cx="${f1(sx)}" cy="${f1(sy)}" r="${f1(w * 0.035)}" fill="${PAL.hi}" stroke="${PAL.fig}" stroke-width="1"/>`; }
      after += `<path d="${sm([[x - hw * 0.7, ty + (by - ty) * 0.6], [x, ty + (by - ty) * 0.82], [x + hw * 0.75, ty + (by - ty) * 0.55]], false)}" fill="none" stroke="${PAL.hi}" stroke-width="${LW * 0.9}" stroke-dasharray="1 ${f1(LW * 2)}" stroke-linecap="round"/>`;
    }
  }
  inc += pline([[x, top + 6], [x, yb - h * 0.22]]);
  if (o.star) after += starSvg([x, top - w * 0.08], w * 0.12, PAL.hi);
  return render([P(shapes, { inc, after })]);
}
function cypress(x, yb, h, w) {
  const pts = [[x, yb - h, 1], [x + w * 0.35, yb - h * 0.7], [x + w * 0.5, yb - h * 0.3], [x + w * 0.3, yb - h * 0.05], [x + w * 0.08, yb, 1], [x - w * 0.08, yb, 1], [x - w * 0.3, yb - h * 0.05], [x - w * 0.5, yb - h * 0.3], [x - w * 0.35, yb - h * 0.7]];
  let inc = '';
  for (let i = 1; i < 6; i++) { const y = yb - h + h * i / 6.5; inc += line([[x - w * 0.25, y + h * 0.05], [x, y], [x + w * 0.2, y + h * 0.05]]); }
  return render([P([sm(pts)], { inc, after: `<ellipse cx="${f1(x)}" cy="${f1(yb - h + 6)}" rx="${f1(w * 0.12)}" ry="4" fill="${PAL.snow}"/>` })]);
}
function cloud(x, y, s, flip = 1) {
  const S = (a, b) => [x + a * s * flip, y + b * s];
  const shapes = [circ(S(0, 0), 0.42 * s), circ(S(0.55, -0.18), 0.55 * s), circ(S(1.1, 0.02), 0.4 * s), circ(S(-0.48, 0.12), 0.3 * s),
  sm([S(-1.9, 0.38), S(-0.5, 0.2), S(0.6, 0.12), S(1.6, 0.25), S(2.6, 0.42), S(1.2, 0.5), S(-0.6, 0.48)])];
  let inc = '';
  inc += line(spiralPts(S(0.55, -0.15), 0.38 * s, 1.5, flip > 0 ? 200 : -20, flip));
  inc += line(spiralPts(S(0.02, 0.05), 0.27 * s, 1.4, flip > 0 ? 160 : 20, -flip));
  inc += line(spiralPts(S(1.12, 0.05), 0.26 * s, 1.3, flip > 0 ? 220 : -40, flip));
  inc += line([S(-1.3, 0.38), S(0.4, 0.3), S(1.9, 0.38)]);
  return render([P(shapes, { inc })]);
}
function moon(c, r, col) {
  return `<path d="M${f1(c[0])} ${f1(c[1] - r)}A${f1(r)} ${f1(r)} 0 1 0 ${f1(c[0])} ${f1(c[1] + r)}A${f1(r * 0.75)} ${f1(r)} 0 1 1 ${f1(c[0])} ${f1(c[1] - r)}Z" fill="${col || PAL.hi}"/>`;
}
function temple(x, yb, w, h, o = {}) {
  const cols = o.cols || 6, shapes = [];
  let inc = '', after = '';
  const sh = h * 0.1, ch = h * 0.5, ah = h * 0.08, fh = h * 0.09, ph = h * 0.2;
  shapes.push(poly([[x - w / 2, yb], [x + w / 2, yb], [x + w / 2, yb - sh], [x - w / 2, yb - sh]]));
  for (let i = 1; i < 3; i++) inc += pline([[x - w / 2 + i * 4, yb - sh * i / 3], [x + w / 2 - i * 4, yb - sh * i / 3]]);
  const cw = w / (cols * 1.75), y0 = yb - sh, y1 = y0 - ch;
  for (let i = 0; i < cols; i++) {
    const cx = x - w / 2 + w * 0.06 + cw / 2 + i * (w * 0.88 - cw) / (cols - 1);
    shapes.push(poly([[cx - cw * 0.5, y0], [cx + cw * 0.5, y0], [cx + cw * 0.42, y1 + ch * 0.07], [cx + cw * 0.7, y1 + ch * 0.02], [cx + cw * 0.7, y1], [cx - cw * 0.7, y1], [cx - cw * 0.7, y1 + ch * 0.02], [cx - cw * 0.42, y1 + ch * 0.07]]));
    inc += pline([[cx - cw * 0.15, y0 - 3], [cx - cw * 0.12, y1 + ch * 0.1]]) + pline([[cx + cw * 0.15, y0 - 3], [cx + cw * 0.12, y1 + ch * 0.1]]);
  }
  const y2 = y1 - ah, y3 = y2 - fh;
  shapes.push(poly([[x - w * 0.47, y1], [x + w * 0.47, y1], [x + w * 0.47, y3], [x - w * 0.47, y3]]));
  inc += pline([[x - w * 0.46, y2], [x + w * 0.46, y2]]);
  for (let i = 0; i <= cols * 2; i++) { const tx = x - w * 0.44 + i * w * 0.88 / (cols * 2); inc += pline([[tx - 2, y2 - 3], [tx - 2, y3 + 3]]) + pline([[tx + 2, y2 - 3], [tx + 2, y3 + 3]]); }
  const apex = [x, y3 - ph];
  shapes.push(poly([[x - w * 0.52, y3], [x + w * 0.52, y3], apex]));
  inc += pline([[x - w * 0.42, y3 - 4], [x + w * 0.42, y3 - 4], [x, y3 - ph + 9], [x - w * 0.42, y3 - 4]]);
  if (o.wreath) after += wreathSvg([x, y3 - ph * 0.38], ph * 0.28);
  if (o.snow !== false) {
    const sn = [[x - w * 0.55, y3 + 2, 1], [x - w * 0.3, y3 - ph * 0.47], apex, [x + w * 0.3, y3 - ph * 0.47], [x + w * 0.55, y3 + 2, 1], [x + w * 0.48, y3 + 6], [x + w * 0.3, y3 - ph * 0.36], [x + w * 0.12, y3 - ph * 0.63], [x, y3 - ph * 0.82], [x - w * 0.15, y3 - ph * 0.6], [x - w * 0.32, y3 - ph * 0.34], [x - w * 0.48, y3 + 6]];
    after += `<path d="${sm(sn)}" fill="${PAL.snow}"/>`;
    after += `<path d="${sm([[x - w * 0.5, yb - sh + 1, 1], [x + w * 0.5, yb - sh + 1, 1], [x + w * 0.48, yb - sh + 4], [x + w * 0.2, yb - sh + 5], [x - w * 0.2, yb - sh + 3], [x - w * 0.48, yb - sh + 5]])}" fill="${PAL.snow}"/>`;
    for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9; const p = lerp([x - w * 0.5, y3], [x + w * 0.5, y3], t); after += `<path d="M${f1(p[0] - 3)} ${f1(p[1])}Q${f1(p[0])} ${f1(p[1] + 8 + (i % 3) * 3)} ${f1(p[0] + 3)} ${f1(p[1])}Z" fill="${PAL.snow}"/>`; }
  }
  if (o.garland) {
    for (let i = 0; i < cols - 1; i++) {
      const a = x - w / 2 + w * 0.06 + cw / 2 + i * (w * 0.88 - cw) / (cols - 1), b = a + (w * 0.88 - cw) / (cols - 1);
      after += garland([a, y1 + ch * 0.06], [b, y1 + ch * 0.06], ch * 0.16);
    }
  }
  return render([P(shapes, { inc, after })]);
}
function garland(a, b, sag) {
  const m = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + sag];
  const d = sm([a, m, b], false);
  let s = `<path d="${d}" fill="none" stroke="${PAL.fig}" stroke-width="${f1(sag * 0.38)}" stroke-linecap="round"/>`;
  s += `<path d="${d}" fill="none" stroke="${PAL.hi}" stroke-width="${f1(sag * 0.14)}" stroke-dasharray="0.1 ${f1(sag * 0.35)}" stroke-linecap="round"/>`;
  return s;
}
function wreathSvg(c, r) {
  let s = '';
  for (let i = 0; i < 18; i++) { const a = i * 20; s += ell(add(c, dv(a, r)), r * 0.3, r * 0.13, -a + (i % 2 ? 35 : -35)); }
  let b = '';
  for (let i = 0; i < 6; i++) { const a = i * 60 + 15; b += dot(add(c, dv(a, r * 1.02)), r * 0.09, PAL.hi); }
  return `<g fill="${PAL.fig}" stroke="${PAL.bg}" stroke-width="1">${s}</g>${b}`;
}
function gift(x, yb, w, h, o = {}) {
  const lidH = h * 0.2;
  const shapes = [poly([[x - w / 2, yb], [x + w / 2, yb], [x + w / 2, yb - h + lidH], [x - w / 2, yb - h + lidH]]), poly([[x - w * 0.55, yb - h + lidH], [x + w * 0.55, yb - h + lidH], [x + w * 0.55, yb - h], [x - w * 0.55, yb - h]])];
  const rib = Math.max(3, w * 0.12), col = o.col || PAL.hi;
  let inc = pline([[x - w * 0.53, yb - h + lidH], [x + w * 0.53, yb - h + lidH]]);
  let after = `<rect x="${f1(x - rib / 2)}" y="${f1(yb - h)}" width="${f1(rib)}" height="${f1(h)}" fill="${col}"/>`;
  after += `<rect x="${f1(x - w / 2)}" y="${f1(yb - h * 0.48 - rib / 2)}" width="${f1(w)}" height="${f1(rib)}" fill="${col}"/>`;
  const bt = [x, yb - h];
  after += `<path d="${sm([bt, [x - w * 0.35, yb - h - w * 0.32], [x - w * 0.42, yb - h - w * 0.08]])}" fill="${col}" stroke="${PAL.fig}" stroke-width="1.2"/>`;
  after += `<path d="${sm([bt, [x + w * 0.35, yb - h - w * 0.32], [x + w * 0.42, yb - h - w * 0.08]])}" fill="${col}" stroke="${PAL.fig}" stroke-width="1.2"/>`;
  if (o.pattern !== false) {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) after += starSvg([x + (i ? 1 : -1) * w * 0.27, yb - h * (j ? 0.22 : 0.68) + lidH * 0.4], Math.min(w, h) * 0.08, PAL.line, 0.45);
  }
  return render([P(shapes, { inc, after })]);
}
function bauble(c, r) {
  let inc = '';
  inc += line([add(c, [-r * 0.95, -r * 0.3]), add(c, [0, -r * 0.18]), add(c, [r * 0.95, -r * 0.3])]);
  inc += line([add(c, [-r * 0.95, r * 0.3]), add(c, [0, r * 0.42]), add(c, [r * 0.95, r * 0.3])]);
  let zz = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14; const xx = -r * 0.92 + t * r * 1.84; zz.push([c[0] + xx, c[1] + r * 0.06 + (i % 2 ? -r * 0.1 : r * 0.08) + r * 0.12 * (1 - Math.pow(xx / r, 2))]); }
  inc += pline(zz);
  let after = '';
  for (let i = 0; i < 7; i++) after += starSvg(add(c, [-r * 0.6 + i * r * 0.2, -r * 0.55 + Math.abs(i - 3) * r * 0.07]), r * 0.06, PAL.hi);
  after += starSvg(add(c, [0, r * 0.66]), r * 0.16, PAL.hi);
  const cap = poly([add(c, [-r * 0.2, -r * 0.92]), add(c, [r * 0.2, -r * 0.92]), add(c, [r * 0.17, -r * 1.12]), add(c, [-r * 0.17, -r * 1.12])]);
  return render([P([circ(c, r), cap], { inc, after, strokes: [[circ(add(c, [0, -r * 1.2]), r * 0.08), r * 0.04]] })]);
}
function sleigh(x, yb, w, h, f = 1) {
  const S = (a, b) => [x + a * w * f, yb - b * h];
  const body = [S(-0.5, 0.25, 1), S(-0.52, 0.9), S(-0.42, 1.05, 1), S(-0.3, 0.75), S(0.15, 0.55), S(0.38, 0.6), S(0.48, 0.8), S(0.43, 0.95), S(0.36, 0.85), S(0.4, 0.7), S(0.32, 0.4), S(0.2, 0.25, 1)].map(p => p);
  const runner = sm([S(-0.55, 0.02), S(0.3, 0.02), S(0.5, 0.12), S(0.55, 0.3), S(0.46, 0.36), S(0.42, 0.26)], false);
  let inc = line(spiralPts(S(-0.25, 0.48), h * 0.16, 1.4, 0, 1)) + line(spiralPts(S(0.02, 0.4), h * 0.12, 1.3, 180, -1));
  inc += line([S(-0.48, 0.32), S(0.0, 0.28), S(0.28, 0.32)]);
  const struts = [S(-0.4, 0.02), S(-0.4, 0.26)];
  let after = '';
  for (let i = 0; i < 9; i++) after += starSvg(S(-0.4 + i * 0.07, 0.36), h * 0.035, PAL.hi);
  return render([P([sm(body)], { inc, after, strokes: [[runner, h * 0.07], [poly(struts, false), h * 0.06], [poly([S(0.12, 0.02), S(0.12, 0.26)], false), h * 0.06]] })]);
}
function house(x, yb, w, h, o = {}) {
  const roofH = h * 0.42, wallH = h - roofH;
  const shapes = [poly([[x - w / 2, yb], [x + w / 2, yb], [x + w / 2, yb - wallH], [x - w / 2, yb - wallH]]), poly([[x - w * 0.6, yb - wallH], [x + w * 0.6, yb - wallH], [x, yb - h]])];
  const chx = x + (o.chim || 0.25) * w, chTop = yb - h + roofH * 0.15;
  shapes.push(poly([[chx - w * 0.08, yb - wallH - roofH * 0.3], [chx + w * 0.08, yb - wallH - roofH * 0.4], [chx + w * 0.08, chTop], [chx - w * 0.08, chTop]]));
  let inc = '';
  for (let i = 1; i < 4; i++) { const y = yb - wallH - roofH * i / 4; const hw = w * 0.6 * (1 - i / 4); inc += pline([[x - hw + 4, y], [x + hw - 4, y]]); }
  for (let i = 1; i < 4; i++) inc += pline([[x - w / 2 + 3, yb - wallH * i / 4], [x + w / 2 - 3, yb - wallH * i / 4]]);
  let after = '';
  const nw = o.win || 2;
  for (let i = 0; i < nw; i++) {
    const wx = x - w / 2 + w * (i + 0.5) / nw;
    after += `<path d="M${f1(wx - w * 0.07)} ${f1(yb - wallH * 0.25)}V${f1(yb - wallH * 0.6)}Q${f1(wx)} ${f1(yb - wallH * 0.78)} ${f1(wx + w * 0.07)} ${f1(yb - wallH * 0.6)}V${f1(yb - wallH * 0.25)}Z" fill="${PAL.hi}"/>`;
    after += `<path d="M${f1(wx)} ${f1(yb - wallH * 0.25)}V${f1(yb - wallH * 0.68)}" stroke="${PAL.fig}" stroke-width="2"/>`;
  }
  after += `<path d="${sm([[x - w * 0.62, yb - wallH + 1, 1], [x - w * 0.3, yb - wallH - roofH * 0.52], [x, yb - h - 3, 1], [x + w * 0.3, yb - wallH - roofH * 0.52], [x + w * 0.62, yb - wallH + 1, 1], [x + w * 0.4, yb - wallH - roofH * 0.25], [x, yb - h + roofH * 0.25], [x - w * 0.4, yb - wallH - roofH * 0.25]])}" fill="${PAL.snow}"/>`;
  after += `<ellipse cx="${f1(chx)}" cy="${f1(chTop)}" rx="${f1(w * 0.1)}" ry="${f1(w * 0.03)}" fill="${PAL.snow}"/>`;
  return render([P(shapes, { inc, after })]);
}
function lyre(c, s, col) {
  const S = (a, b) => [c[0] + a * s, c[1] + b * s];
  const box = sm([S(-0.32, 0), S(0.32, 0), S(0.28, 0.25), S(0, 0.36), S(-0.28, 0.25)]);
  const armL = sm([S(-0.22, 0.02), S(-0.42, -0.3), S(-0.3, -0.62), S(-0.4, -0.85)], false);
  const armR = sm([S(0.22, 0.02), S(0.42, -0.3), S(0.3, -0.62), S(0.4, -0.85)], false);
  let after = '';
  for (let i = 0; i < 5; i++) { const xx = -0.14 + i * 0.07; after += `<path d="M${pt(S(xx, 0.05))}L${pt(S(xx, -0.7))}" stroke="${col || PAL.fig}" stroke-width="1"/>`; }
  return render([P([box], { fill: col, inc: line([S(-0.22, 0.12), S(0, 0.2), S(0.22, 0.12)]), strokes: [[armL, s * 0.07], [armR, s * 0.07], [poly([S(-0.38, -0.72), S(0.38, -0.72)], false), s * 0.05]], after })]);
}
function candle(x, yb, h, w = 8) {
  let s = render([P([poly([[x - w / 2, yb], [x + w / 2, yb], [x + w / 2, yb - h], [x - w / 2, yb - h]]), poly([[x - w * 1.6, yb], [x + w * 1.6, yb], [x + w * 0.9, yb - w * 0.7], [x - w * 0.9, yb - w * 0.7]])], { inc: pline([[x - w * 1.2, yb - w * 0.35], [x + w * 1.2, yb - w * 0.35]]) })]);
  s += `<path d="M${f1(x)} ${f1(yb - h - w * 2.6)}Q${f1(x + w * 0.9)} ${f1(yb - h - w * 0.8)} ${f1(x)} ${f1(yb - h - 1)}Q${f1(x - w * 0.9)} ${f1(yb - h - w * 0.8)} ${f1(x)} ${f1(yb - h - w * 2.6)}Z" fill="${PAL.hi}"/>`;
  return s;
}
function anvil(x, yb, s) {
  const S = (a, b) => [x + a * s, yb - b * s];
  const sh = poly([S(-0.35, 0), S(0.35, 0), S(0.25, 0.12), S(0.12, 0.18), S(0.14, 0.42), S(0.42, 0.46), S(0.5, 0.58), S(-0.3, 0.58), S(-0.75, 0.52), S(-0.3, 0.42), S(-0.14, 0.42), S(-0.12, 0.18), S(-0.25, 0.12)]);
  return render([P([sh], { inc: pline([S(-0.28, 0.5), S(0.45, 0.5)]) })]);
}
function krater(x, yb, h) {
  const S = (a, b) => [x + a * h, yb - b * h];
  const body = sm([S(-0.18, 0, 1), S(0.18, 0, 1), S(0.12, 0.08), S(0.1, 0.16), S(0.38, 0.45), S(0.42, 0.72), S(0.48, 0.95, 1), S(-0.48, 0.95, 1), S(-0.42, 0.72), S(-0.38, 0.45), S(-0.1, 0.16), S(-0.12, 0.08)]);
  let inc = pline([S(-0.41, 0.72), S(0.41, 0.72)]) + pline([S(-0.42, 0.66), S(0.42, 0.66)]);
  let after = '';
  for (let i = 0; i < 5; i++) after += starSvg(S(-0.28 + i * 0.14, 0.82), h * 0.035, PAL.hi);
  return render([P([body], { inc, after, strokes: [[sm([S(-0.36, 0.6), S(-0.58, 0.7), S(-0.44, 0.88)], false), h * 0.05], [sm([S(0.36, 0.6), S(0.58, 0.7), S(0.44, 0.88)], false), h * 0.05]] })]);
}
function pudding(c, r) {
  const dome = sm([add(c, [-r, 0, 1]), add(c, [-r * 0.92, -r * 0.6]), add(c, [-r * 0.45, -r * 0.98]), add(c, [0, -r * 1.05]), add(c, [r * 0.45, -r * 0.98]), add(c, [r * 0.92, -r * 0.6]), add(c, [r, 0, 1])]);
  let inc = '';
  for (let i = 0; i < 9; i++) inc += dot(add(c, [rr(-0.75, 0.75) * r, -rr(0.1, 0.55) * r]), r * 0.045);
  const icing = sm([add(c, [-r * 0.72, -r * 0.7]), add(c, [-r * 0.3, -r * 1.02]), add(c, [r * 0.3, -r * 1.02]), add(c, [r * 0.72, -r * 0.7]), add(c, [r * 0.55, -r * 0.45]), add(c, [r * 0.42, -r * 0.62]), add(c, [r * 0.22, -r * 0.4]), add(c, [0, -r * 0.62]), add(c, [-r * 0.25, -r * 0.42]), add(c, [-r * 0.45, -r * 0.6]), add(c, [-r * 0.6, -r * 0.45])]);
  const plate = sm([add(c, [-r * 1.35, 0]), add(c, [r * 1.35, 0]), add(c, [r * 1.1, r * 0.18]), add(c, [-r * 1.1, r * 0.18])]);
  let after = `<path d="${icing}" fill="${PAL.snow}"/>` + holly(add(c, [0, -r * 1.05]), r * 0.45);
  return render([P([dome, plate], { inc, after })]);
}
function holly(c, s) {
  let out = '';
  const leaf = (a) => {
    const pts = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(add(c, rot([t * s, (i % 2 ? -0.22 : -0.12) * s * Math.sin(t * Math.PI) - 0.02 * s], a))); }
    for (let i = 6; i >= 0; i--) { const t = i / 6; pts.push(add(c, rot([t * s, (i % 2 ? 0.22 : 0.12) * s * Math.sin(t * Math.PI) + 0.02 * s], a))); }
    return poly(pts);
  };
  out += `<path d="${leaf(-160)}" fill="${PAL.fig}" stroke="${PAL.bg}" stroke-width="1"/><path d="${leaf(-20)}" fill="${PAL.fig}" stroke="${PAL.bg}" stroke-width="1"/>`;
  out += dot(add(c, [-s * 0.12, -s * 0.06]), s * 0.13, PAL.hi) + dot(add(c, [s * 0.12, -s * 0.08]), s * 0.13, PAL.hi) + dot(add(c, [0, -s * 0.22]), s * 0.13, PAL.hi);
  return out;
}
function kline(x, yb, w, h) {
  const S = (a, b) => [x + a * w, yb - b * h];
  const shapes = [poly([S(-0.5, 0.55), S(0.5, 0.55), S(0.5, 0.72), S(-0.5, 0.72)]), sm([S(-0.5, 0.7), S(-0.5, 1.15), S(-0.42, 1.25), S(-0.38, 1.1), S(-0.4, 0.7)]),
  poly([S(-0.46, 0), S(-0.4, 0), S(-0.38, 0.56), S(-0.47, 0.56)]), poly([S(0.4, 0), S(0.46, 0), S(0.47, 0.56), S(0.38, 0.56)])];
  let inc = pline([S(-0.48, 0.64), S(0.48, 0.64)]) + line(spiralPts(S(-0.43, 0.42), h * 0.08, 1.2, 0, 1)) + line(spiralPts(S(0.43, 0.42), h * 0.08, 1.2, 180, -1));
  let after = '';
  for (let i = 0; i < 10; i++) after += `<rect x="${f1(S(-0.46 + i * 0.095, 0)[0])}" y="${f1(S(0, 0.7)[1])}" width="${f1(w * 0.04)}" height="${f1(h * 0.1)}" fill="${PAL.hi}" opacity=".9"/>`;
  return render([P(shapes, { inc, after })]);
}
function table(x, yb, w, h) {
  return render([P([poly([[x - w / 2, yb - h], [x + w / 2, yb - h], [x + w / 2, yb - h + 6], [x - w / 2, yb - h + 6]])], { strokes: [[poly([[x - w * 0.4, yb - h], [x - w * 0.45, yb]], false), 5], [poly([[x + w * 0.4, yb - h], [x + w * 0.45, yb]], false), 5]] })]);
}
function drum(x, yb, w, h) {
  let zz = [];
  for (let i = 0; i <= 8; i++) zz.push([x - w / 2 + w * i / 8, yb - (i % 2 ? h * 0.85 : h * 0.15)]);
  return render([P([poly([[x - w / 2, yb], [x + w / 2, yb], [x + w / 2, yb - h], [x - w / 2, yb - h]]), `M${f1(x - w / 2)} ${f1(yb - h)}A${f1(w / 2)} ${f1(h * 0.18)} 0 0 1 ${f1(x + w / 2)} ${f1(yb - h)}A${f1(w / 2)} ${f1(h * 0.18)} 0 0 1 ${f1(x - w / 2)} ${f1(yb - h)}Z`], { inc: pline(zz) + pline([[x - w / 2, yb - h], [x + w / 2, yb - h]]) })]);
}
function torch(p, a, len, w = 6) {
  const q = add(p, dv(a, len));
  const fl = add(q, dv(a, len * 0.35));
  return render([P([...seg(p, q, w, w * 1.3)], {})]) + `<path d="${sm([add(q, dv(a + 90, w)), fl, add(q, dv(a - 90, w)), add(q, dv(a + 180, w * 0.5))])}" fill="${PAL.hi}"/>`;
}
function snowfall(n, region, avoidY = 999) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = rr(region[0], region[2]), y = rr(region[1], region[3]);
    if (R() < 0.12) s += snowflake([x, y], rr(4, 7), PAL.snow, 1.3);
    else s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr(1.2, 2.8))}" fill="${PAL.snow}"/>`;
  }
  return s;
}
function groundBand(o = {}) {
  let s = `<path d="M0 ${G}H${W}V${H}H0Z" fill="${PAL.fig}"/>`;
  s += `<path d="M0 ${G + 4}H${W}" stroke="${PAL.line}" stroke-width="1.6"/>`;
  // snow drift along the ground line
  const pts = [[0, G + 2, 1]];
  for (let x = 0; x <= W; x += 30) pts.push([x, G - 2 - 3 * Math.abs(Math.sin(x * 0.013 + (o.ph || 0)))]);
  pts.push([W, G + 2, 1]);
  s += `<path d="${sm(pts)}" fill="${PAL.snow}"/>`;
  // meander band
  if (o.meander !== false) {
    let m = '';
    const y0 = G + 7, hh = 7, st = 14;
    for (let x = 0; x < W; x += st) m += `M${x} ${y0 + hh}V${y0}H${x + st * 0.8}V${y0 + hh * 0.7}H${x + st * 0.35}V${y0 + hh * 0.35}`;
    s += `<path d="${m}" fill="none" stroke="${PAL.line}" stroke-width="1.4"/>`;
  }
  return s;
}

function owl(c, sz, o = {}) {
  const O = (x, y) => [c[0] + x * sz, c[1] + y * sz];
  const body = sm([O(0, -1.3), O(0.32, -1.42, 1), O(0.52, -1.08), O(0.66, -0.7), O(0.72, -0.1), O(0.62, 0.5), O(0.42, 0.88), O(0.2, 1.25, 1), O(-0.2, 1.25, 1), O(-0.42, 0.88), O(-0.62, 0.5), O(-0.72, -0.1), O(-0.66, -0.7), O(-0.52, -1.08), O(-0.32, -1.42, 1)]);
  let inc = '';
  // chest chevrons
  for (let r = 0; r < 6; r++) for (let k = -2; k <= 2; k++) {
    const cx = k * 0.16 + (r % 2) * 0.08, cy = -0.15 + r * 0.17;
    if (Math.abs(cx) > 0.5 - r * 0.02) continue;
    inc += pline([O(cx - 0.06, cy - 0.04), O(cx, cy + 0.03), O(cx + 0.06, cy - 0.04)]);
  }
  // facial disc
  inc += line([O(-0.6, -0.42), O(-0.3, -0.3), O(0, -0.42), O(0.3, -0.3), O(0.6, -0.42)]);
  // folded wings on both sides
  const wing = sg => sm([O(sg * 0.5, -0.45), O(sg * 0.78, 0.0), O(sg * 0.74, 0.55), O(sg * 0.45, 1.1), O(sg * 0.3, 1.35, 1), O(sg * 0.36, 0.7), O(sg * 0.38, 0.0)]);
  let winc = '';
  [-1, 1].forEach(sg => {
    for (let i = 0; i < 4; i++) winc += line([O(sg * 0.42, 0.2 + i * 0.22), O(sg * 0.6, 0.12 + i * 0.22), O(sg * 0.72, 0.0 + i * 0.25)]);
    for (let i = 0; i < 3; i++) winc += `<path d="M${pt(O(sg * (0.45 + i * 0.09), -0.3 + i * 0.1))}Q${pt(O(sg * (0.55 + i * 0.09), -0.15 + i * 0.1))} ${pt(O(sg * (0.5 + i * 0.09), 0.02 + i * 0.1))}"/>`;
  });
  let after = '';
  [-1, 1].forEach(sg => {
    const e = O(sg * 0.27, -0.72), er = sz * 0.22;
    after += `<circle cx="${f1(e[0])}" cy="${f1(e[1])}" r="${f1(er)}" fill="${PAL.bg}"/><circle cx="${f1(e[0])}" cy="${f1(e[1])}" r="${f1(er * 0.74)}" fill="${PAL.hi}"/><circle cx="${f1(e[0])}" cy="${f1(e[1])}" r="${f1(er * 0.36)}" fill="${PAL.bg}"/>`;
    after += `<path d="${sm([O(sg * 0.02, -0.98), O(sg * 0.25, -1.02), O(sg * 0.55, -0.9)], false)}" fill="none" stroke="${PAL.bg}" stroke-width="${f1(Math.max(1.5, sz * 0.035))}" stroke-linecap="round"/>`;
  });
  after += `<path d="${poly([O(-0.07, -0.62), O(0.07, -0.62), O(0, -0.4)])}" fill="${PAL.hi}"/>`;
  for (let k = -1; k <= 1; k += 2) for (let j = 0; j < 3; j++) after += `<path d="${sm([O(k * 0.2 + (j - 1) * 0.08, 1.18), O(k * 0.2 + (j - 1) * 0.1, 1.3), O(k * 0.2 + (j - 1) * 0.1 + 0.03, 1.36)], false)}" stroke="${PAL.fig}" stroke-width="${f1(sz * 0.045)}" fill="none" stroke-linecap="round"/>`;
  return render([P([body], { inc, after: '' }), P([wing(-1), wing(1)], { inc: winc, after })]);
}
function olive(a, b, n = 7) {
  let s = `<path d="${sm([a, lerp(a, b, 0.5).map((v, i) => i ? v - 8 : v), b], false)}" stroke="${PAL.hi}" stroke-width="2.2" fill="none"/>`;
  for (let i = 1; i <= n; i++) { const p = lerp(a, b, i / (n + 1)), d = sub(b, a), ang = Math.atan2(d[1], d[0]) / D2R; s += `<g fill="${PAL.hi}">${ell(add(p, [0, -7]), 12, 4, ang - 35)}${ell(add(p, [0, 7]), 12, 4, ang + 35)}</g>`; }
  return s;
}

// ---------- page ----------
function frame(content, seed) {
  const tex = `<filter id="mott" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.012" numOctaves="3" seed="${seed}"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.6 -0.55"/></filter>`
    + `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="1" seed="${seed + 3}"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.05"/></filter>`
    + `<filter id="lite" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.009" numOctaves="2" seed="${seed + 7}"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.8 -0.8"/></filter>`;
  const g1 = `<rect width="${W}" height="${H}" fill="${PAL.mott}" filter="url(#mott)" opacity=".22"/><rect width="${W}" height="${H}" fill="${PAL.light}" filter="url(#lite)" opacity=".2"/>`;
  const grain = `<rect width="${W}" height="${H}" fill="${PAL.mott}" filter="url(#grain)" opacity=".22"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${tex}</defs><rect width="${W}" height="${H}" fill="${PAL.bg}"/>${content}${g1}${grain}</svg>`;
}
