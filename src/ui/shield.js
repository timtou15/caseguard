/**
 * Risk shield: the dashboard's signature element. The shield is cut into exactly one
 * plate per open case (a Voronoi partition), the riskiest in the centre. Low-risk
 * plates are plain metal with a coloured edge; critical ones stand out and glow.
 * Hover lifts a plate and names the case, click opens it.
 */
import { buildProgram, createStage, hexToRgb, token } from './stage.js';

const RANK = { critical: 0, high: 1, medium: 2, low: 3 };
const TOKENS = { low: '--success', medium: '--warning', high: '--orange', critical: '--danger' };
/** How much of the face takes the risk colour, and how far the plate stands out. */
const FACE = { low: 0.02, medium: 0.14, high: 0.5, critical: 1 };
const EDGE = { low: 0.3, medium: 0.7, high: 0.9, critical: 1 };
const RISE = { low: 0, medium: 0.012, high: 0.04, critical: 0.085 };

/** Convex outline, counter-clockwise: crown, straight shoulders, curved point. */
export function shieldOutline() {
  const right = [[0, 1], [0.42, 0.88], [0.82, 0.8], [0.82, 0.05]];
  for (let i = 1; i <= 10; i++) right.push([0.82 * (1 - (i / 10) ** 1.75), 0.05 - 1.14 * (i / 10)]);
  right[right.length - 1][0] = 0;
  const left = right.slice(1, -1).map(([x, y]) => [-x, y]).reverse();
  return [...right, ...left].reverse();
}

const areaAndCentre = (poly) => {
  let area = 0;
  let cx = 0;
  let cy = 0;
  poly.forEach(([x0, y0], i) => {
    const [x1, y1] = poly[(i + 1) % poly.length];
    const cross = x0 * y1 - x1 * y0;
    area += cross / 2;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  });
  return { area, centre: [cx / (6 * area), cy / (6 * area)] };
};

/** Keep the part of a convex polygon where (p − at)·n ≤ 0. */
function clip(poly, at, n) {
  const side = ([x, y]) => (x - at[0]) * n[0] + (y - at[1]) * n[1];
  const out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const [da, db] = [side(a), side(b)];
    if (da <= 0) out.push(a);
    if (da * db < 0) out.push([a[0] + ((b[0] - a[0]) * da) / (da - db), a[1] + ((b[1] - a[1]) * da) / (da - db)]);
  });
  return out;
}

/** Cut the shield into `count` plates of similar size (Voronoi + Lloyd relaxation). */
export function cutPlates(count) {
  const outline = shieldOutline();
  if (count < 1) return [];
  let seeds = Array.from({ length: count }, (_, i) => {
    const r = 0.72 * Math.sqrt((i + 0.5) / count);
    return [Math.cos(i * 2.39996) * r, 0.1 + Math.sin(i * 2.39996) * r];
  });
  let cells = [];
  for (let round = 0; round < 14; round++) {
    cells = seeds.map((s, i) => seeds.reduce((poly, other, j) => {
      if (i === j) return poly;
      const n = [other[0] - s[0], other[1] - s[1]];
      return clip(poly, [(s[0] + other[0]) / 2, (s[1] + other[1]) / 2], n);
    }, outline));
    seeds = cells.map((poly) => areaAndCentre(poly).centre);
  }
  return cells.sort((a, b) => {
    const d = (poly) => { const [x, y] = areaAndCentre(poly).centre; return Math.hypot(x, y - 0.12); };
    return d(a) - d(b);
  });
}

/** One plate per case, riskiest nearest the centre. */
export function assignPlates(cases) {
  const sorted = [...cases].sort((a, b) => RANK[a.level] - RANK[b.level]);
  return cutPlates(cases.length).map((poly, i) => ({ poly, item: sorted[i], level: sorted[i].level }));
}

const dome = (x, y) => 0.34 * (1 - (x / 1.05) ** 2) - 0.12 * (y - 0.1) ** 2;
const normalAt = (x, y) => {
  const n = [(0.68 * x) / 1.05 ** 2, 0.24 * (y - 0.1), 1];
  const l = Math.hypot(...n);
  return n.map((v) => v / l);
};

/** Bevelled, slightly curved plates as triangles. 14 floats per vertex. */
function buildMesh(plates) {
  const data = [];
  plates.forEach(({ poly, level }, index) => {
    const { centre: [cx, cy] } = areaAndCentre(poly);
    const n = normalAt(cx, cy);
    const cz = dome(cx, cy);
    const inset = (p, by) => { const d = Math.hypot(p[0] - cx, p[1] - cy) || 1; return [p[0] - ((p[0] - cx) / d) * by, p[1] - ((p[1] - cy) / d) * by]; };
    const lift = ([x, y], h) => [x + n[0] * h, y + n[1] * h, cz - (n[0] * (x - cx) + n[1] * (y - cy)) / n[2] + n[2] * h];
    const rise = RISE[level];
    const vertex = (p, normal, edge) => data.push(...p, ...normal, ...n, RANK[level], edge, index, FACE[level], EDGE[level]);
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const out = [b[1] - a[1], a[0] - b[0], 0];
      const l = Math.hypot(...out) || 1;
      const side = out.map((v) => v / l);
      const bevel = side.map((v, k) => v * 0.72 + n[k] * 0.69);
      const [ta, tb] = [lift(inset(a, 0.031), rise), lift(inset(b, 0.031), rise)];
      const [ma, mb] = [lift(inset(a, 0.009), rise - 0.02), lift(inset(b, 0.009), rise - 0.02)];
      const [ba, bb] = [lift(inset(a, 0.009), -0.13), lift(inset(b, 0.009), -0.13)];
      vertex([cx + n[0] * rise, cy + n[1] * rise, cz + n[2] * rise], n, 0); vertex(ta, n, 0); vertex(tb, n, 0);
      for (const p of [ta, ma, mb, ta, mb, tb]) vertex(p, bevel, 1);
      for (const p of [ma, ba, bb, ma, bb, mb]) vertex(p, side, 0.35);
    });
  });
  return new Float32Array(data);
}

const VERT = `
attribute vec3 aPos, aNormal, aPlate; attribute vec3 aInfo; attribute vec2 aFace;
uniform vec2 uRot; uniform float uAspect, uTime, uHover;
varying vec3 vNormal, vPos; varying float vRank, vEdge, vFace, vHover;
vec3 turn(vec3 p) {
  float cy = cos(uRot.x), sy = sin(uRot.x), cx = cos(uRot.y), sx = sin(uRot.y);
  p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  return vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx);
}
void main() {
  vHover = abs(aInfo.z - uHover) < 0.5 ? 1.0 : 0.0;
  float beat = aInfo.x < 0.5 ? 0.012 * sin(uTime * 2.2 + aInfo.z) : 0.0;
  vec3 p = turn(aPos + aPlate * (beat + vHover * 0.06));
  vNormal = turn(aNormal); vPos = p; vRank = aInfo.x; vEdge = aInfo.y * aFace.y; vFace = aFace.x;
  float k = 4.2 / (4.2 - p.z);
  gl_Position = vec4(p.x * k * 0.84 / uAspect, p.y * k * 0.84, -p.z * 0.3, 1.0);
}`;
const FRAG = `
precision highp float;
uniform vec3 uRisk[4]; uniform vec3 uMetal, uSignal; uniform float uTime, uLight;
varying vec3 vNormal, vPos; varying float vRank, vEdge, vFace, vHover;
void main() {
  vec3 n = normalize(vNormal), v = normalize(vec3(0.0, 0.0, 4.2) - vPos);
  vec3 r = reflect(-v, n);
  vec3 risk = uRisk[0];
  if (vRank > 0.5) risk = uRisk[1];
  if (vRank > 1.5) risk = uRisk[2];
  if (vRank > 2.5) risk = uRisk[3];
  float key = max(dot(n, normalize(vec3(-0.55, 0.75, 0.75))), 0.0);
  float fill = max(dot(n, normalize(vec3(0.8, -0.2, 0.5))), 0.0);
  // Two studio softboxes reflected in brushed metal
  float box = smoothstep(0.25, 0.62, r.y) * smoothstep(1.0, 0.7, r.y) * smoothstep(-0.75, -0.1, -r.x);
  float strip = smoothstep(0.07, 0.0, abs(r.x - 0.42 + r.y * 0.35));
  float rim = pow(1.0 - max(dot(n, v), 0.0), 2.6);
  float pulse = vRank < 0.5 ? 0.86 + 0.14 * sin(uTime * 2.2) : 1.0;
  float tint = clamp(vFace + vEdge * 0.9 + vHover * 0.45, 0.0, 1.0);
  vec3 base = mix(uMetal, risk, tint * 0.92);
  vec3 c = base * (0.26 + 0.72 * key + 0.2 * fill + 0.24 * uLight * (1.0 - vFace));
  c += (box * 0.16 + strip * 0.12) * (1.0 - 0.7 * vFace) * (1.0 - 0.45 * uLight);
  c += rim * uSignal * 0.55 * (1.0 - vFace);
  c += risk * vFace * vFace * 0.2 * pulse;
  gl_FragColor = vec4(c, 1.0);
}`;

let stage;
let plates = [];
let handlers = {};
let upload = () => {};
let vertices = 0;
let program;
const angles = (view) => [-0.42 + (view.still ? 0 : Math.sin(view.time * 0.4) * 0.16) + view.pointer[0] * 0.4, 0.1 + view.pointer[1] * 0.22];

/** The same camera as the shader, for finding the plate under the pointer. */
function project([x, y, z], view) {
  const [ry, rx] = angles(view);
  const [x1, z1] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  const [y2, z2] = [y * Math.cos(rx) - z1 * Math.sin(rx), y * Math.sin(rx) + z1 * Math.cos(rx)];
  const k = (4.2 / (4.2 - z2)) * 0.84 * view.height * 0.5;
  return [view.width / 2 + x1 * k, view.height / 2 - y2 * k];
}
const inside = (px, py, poly) => poly.reduce((odd, [x0, y0], i) => {
  const [x1, y1] = poly[(i + 1) % poly.length];
  return (y0 > py) !== (y1 > py) && px < ((x1 - x0) * (py - y0)) / (y1 - y0) + x0 ? !odd : odd;
}, false);

const scene = {
  init(gl) {
    program = buildProgram(gl, VERT, FRAG);
    gl.useProgram(program.program);
    gl.enable(gl.DEPTH_TEST);
    const buffer = gl.createBuffer();
    upload = () => {
      const mesh = buildMesh(plates);
      vertices = mesh.length / 14;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
      [['aPos', 3, 0], ['aNormal', 3, 3], ['aPlate', 3, 6], ['aInfo', 3, 9], ['aFace', 2, 12]].forEach(([name, size, offset]) => {
        const at = gl.getAttribLocation(program.program, name);
        if (at < 0) return;
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size, gl.FLOAT, false, 56, offset * 4);
      });
    };
    upload();
  },
  theme(gl) {
    gl.uniform3fv(program.at('uRisk[0]'), ['critical', 'high', 'medium', 'low'].flatMap((level) => hexToRgb(token(TOKENS[level]))));
    gl.uniform3fv(program.at('uMetal'), hexToRgb(token('--shield-metal')));
    gl.uniform3fv(program.at('uSignal'), hexToRgb(token('--accent')));
    gl.uniform1f(program.at('uLight'), document.documentElement.dataset.theme === 'light' ? 1 : 0);
  },
  draw(gl, view) {
    gl.uniform2fv(program.at('uRot'), angles(view));
    gl.uniform1f(program.at('uAspect'), view.width / view.height);
    gl.uniform1f(program.at('uTime'), view.time);
    gl.uniform1f(program.at('uHover'), view.hover ?? -1);
    if (vertices) gl.drawArrays(gl.TRIANGLES, 0, vertices);
  },
  hit(x, y, view) {
    const found = plates.findIndex(({ poly }) => inside(x, y, poly.map(([px, py]) => project([px, py, dome(px, py)], view))));
    return found < 0 ? null : found;
  },
  onHover: (index, x, y) => handlers.onHover(index == null ? null : { item: plates[index].item, x, y }),
  onPick: (index) => handlers.onPick(plates[index].item),
};

/** One canvas for the whole session: views re-render often, a WebGL context should not. */
export function riskShield(cases, { onHover, onPick }) {
  handlers = { onHover, onPick };
  const key = cases.map((c) => c.id + c.level).join();
  const changed = key !== riskShield.key;
  if (changed) plates = assignPlates(cases);
  riskShield.key = key;
  if (stage === undefined) stage = createStage(scene);
  else if (changed && stage) upload();
  return stage?.canvas ?? null;
}
