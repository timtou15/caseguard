/**
 * Minimal WebGL point-field renderer (no dependencies).
 *
 * Every point has two positions (A and B) and the field morphs between them; colour
 * comes from a small palette so it always follows the theme tokens. The canvas is
 * decorative: the same information is available as text next to it. It therefore:
 *  - draws a single still frame when the visitor prefers reduced motion;
 *  - stops when it is off-screen or the tab is hidden;
 *  - removes itself quietly when WebGL is not available.
 */
const VERT = `
attribute vec3 aFrom; attribute vec3 aTo; attribute vec2 aTone; attribute vec2 aSize; attribute float aSeed;
uniform float uMorph, uTime, uScale, uDpr, uAspect, uDrift; uniform vec2 uRot; uniform vec3 uPalette[6]; uniform float uAlpha[6];
varying vec3 vColor; varying float vAlpha;
void main() {
  float m = clamp(uMorph * 1.6 - aSeed * 0.6, 0.0, 1.0);
  m = m * m * (3.0 - 2.0 * m);
  vec3 p = mix(aFrom, aTo, m);
  float arc = sin(m * 3.14159);
  p.z += arc * (aSeed - 0.5) * 1.4;
  p.xy += arc * vec2(sin(aSeed * 40.0), cos(aSeed * 57.0)) * 0.22;
  p += uDrift * 0.012 * vec3(sin(uTime * 0.8 + aSeed * 31.0), cos(uTime * 0.7 + aSeed * 47.0), sin(uTime * 0.6 + aSeed * 23.0));
  float cy = cos(uRot.x), sy = sin(uRot.x), cx = cos(uRot.y), sx = sin(uRot.y);
  p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  p = vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx);
  float persp = 3.2 / (3.2 - p.z);
  gl_Position = vec4(p.x * persp * uScale / uAspect, p.y * persp * uScale, 0.0, 1.0);
  int tone = int((m < 0.5 ? aTone.x : aTone.y) + 0.5);
  float pulse = tone == 5 ? 1.0 + 0.35 * sin(uTime * 3.0 + aSeed * 6.0) : 1.0;
  gl_PointSize = max(1.0, mix(aSize.x, aSize.y, m) * persp * uDpr * pulse);
  for (int i = 0; i < 6; i++) if (i == tone) { vColor = uPalette[i]; vAlpha = uAlpha[i]; }
  vAlpha *= clamp(0.35 + 0.65 * (p.z + 1.0) * 0.75, 0.2, 1.0);
}`;
const FRAG = `
precision mediump float; varying vec3 vColor; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.38, d) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor * a, a);
}`;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** "#rrggbb" → [r, g, b] in 0–1. Tokens used here must be plain hex colours. */
export function hexToRgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0.5, 0.5, 0.5];
  const n = parseInt(m[1], 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * @param {{ tokens: string[], alphas: number[], scale?: number, tilt?: [number, number],
 *   swing?: number, morph?: (t: number) => number, onHover?: Function, onPick?: Function }} opts
 *   `tokens` are the CSS custom properties for palette slots 0–5 (slot 5 pulses).
 */
export function createField(opts) {
  const canvas = document.createElement('canvas');
  canvas.className = 'webgl';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
  if (!gl) return null;

  const { scale = 0.8, tilt = [0, 0], swing = 0.35, drift = 1, morph = () => 0 } = opts;
  let program, buffer, loc;
  let count = 0;
  let data = new Float32Array(0);
  let picks = [];
  let frame = 0;
  let visible = false;
  let width = 0;
  let height = 0;
  let started = performance.now();
  const target = [0, 0];
  const eased = [0, 0];
  let rot = [...tilt];
  let hovered = null;

  function init() {
    const compile = (type, src) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      return shader;
    };
    program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    [['aFrom', 3, 0], ['aTo', 3, 3], ['aTone', 2, 6], ['aSize', 2, 8], ['aSeed', 1, 10]].forEach(([name, size, offset]) => {
      const a = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, size, gl.FLOAT, false, 44, offset * 4);
    });
    loc = Object.fromEntries(['uMorph', 'uTime', 'uScale', 'uDpr', 'uAspect', 'uDrift', 'uRot', 'uPalette', 'uAlpha'].map((n) => [n, gl.getUniformLocation(program, n)]));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  }
  if (!init()) return null;

  function readTheme() {
    const css = getComputedStyle(document.documentElement);
    gl.uniform3fv(loc.uPalette, opts.tokens.flatMap((name) => hexToRgb(css.getPropertyValue(name))));
    gl.uniform1fv(loc.uAlpha, opts.alphas);
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    width = box.width;
    height = box.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(loc.uDpr, dpr);
    gl.uniform1f(loc.uAspect, width / height);
    paint();
  }

  function paint(now = performance.now()) {
    const still = reduced();
    const time = still ? 0 : (now - started) / 1000;
    eased[0] += (target[0] - eased[0]) * 0.06;
    eased[1] += (target[1] - eased[1]) * 0.06;
    rot = [tilt[0] + eased[0] * 0.5 + (still ? 0 : Math.sin(time * 0.35) * swing), tilt[1] + eased[1] * 0.3];
    gl.uniform1f(loc.uTime, time);
    gl.uniform1f(loc.uMorph, still ? 0 : morph(time));
    gl.uniform1f(loc.uScale, scale);
    gl.uniform1f(loc.uDrift, still ? 0 : drift);
    gl.uniform2f(loc.uRot, rot[0], rot[1]);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (count) gl.drawArrays(gl.POINTS, 0, count);
  }

  function loop(now) {
    frame = 0;
    if (!canvas.isConnected || !visible || document.hidden) return;
    paint(now);
    if (!reduced()) frame = requestAnimationFrame(loop);
  }
  const play = () => { if (!frame) frame = requestAnimationFrame(loop); };

  /** Same projection as the shader, for hit-testing the pickable points. */
  function project([x, y, z]) {
    const [cy, sy, cx, sx] = [Math.cos(rot[0]), Math.sin(rot[0]), Math.cos(rot[1]), Math.sin(rot[1])];
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const y2 = y * cx - z1 * sx;
    const z2 = y * sx + z1 * cx;
    const persp = 3.2 / (3.2 - z2);
    return [(x1 * persp * scale * height / width * 0.5 + 0.5) * width, (0.5 - y2 * persp * scale * 0.5) * height, z2];
  }
  function nearest(e) {
    const box = canvas.getBoundingClientRect();
    let best = null;
    for (const p of picks) {
      const [px, py] = project(p.at);
      const d = Math.hypot(px - (e.clientX - box.left), py - (e.clientY - box.top));
      if (d < 16 && (!best || d < best.d)) best = { d, item: p.item, x: px, y: py };
    }
    return best;
  }
  canvas.addEventListener('pointermove', (e) => {
    const box = canvas.getBoundingClientRect();
    target[0] = ((e.clientX - box.left) / box.width - 0.5) * 2;
    target[1] = ((e.clientY - box.top) / box.height - 0.5) * 2;
    if (!opts.onHover) return;
    const hit = nearest(e);
    if (hit?.item === hovered) return;
    hovered = hit?.item ?? null;
    canvas.style.cursor = hit ? 'pointer' : '';
    opts.onHover(hit);
  });
  canvas.addEventListener('pointerleave', () => {
    target[0] = 0;
    target[1] = 0;
    hovered = null;
    opts.onHover?.(null);
  });
  canvas.addEventListener('click', (e) => {
    const hit = opts.onPick && nearest(e);
    if (hit) opts.onPick(hit.item);
  });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(frame); frame = 0; });
  canvas.addEventListener('webglcontextrestored', () => { if (init()) { upload(); readTheme(); resize(); play(); } });

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) play(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) play(); });
  new MutationObserver(() => { readTheme(); paint(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  function upload() {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  }

  return {
    canvas,
    /** points: { from, to?, tone, toneTo?, size, sizeTo?, seed, item? }[] */
    setPoints(points) {
      count = points.length;
      data = new Float32Array(points.flatMap((p) => [...p.from, ...(p.to ?? p.from), p.tone, p.toneTo ?? p.tone, p.size, p.sizeTo ?? p.size, p.seed]));
      picks = points.filter((p) => p.item).map((p) => ({ at: p.from, item: p.item }));
      upload();
      readTheme();
      paint();
      play();
    },
  };
}
