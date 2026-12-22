/**
 * A WebGL canvas that behaves well inside a product page (no dependencies). It is
 * decorative, so the same information must exist as text beside it. The stage:
 *  - draws a single still frame when the visitor prefers reduced motion;
 *  - stops off-screen and in background tabs;
 *  - follows theme changes, resizes and lost contexts;
 *  - returns null when WebGL is missing, so the page can leave the figure out.
 */
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** "#rrggbb" → [r, g, b] in 0–1. Tokens used in shaders must be plain hex colours. */
export function hexToRgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0.5, 0.5, 0.5];
  const n = parseInt(m[1], 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function buildProgram(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const cache = {};
  return { program, at: (name) => (cache[name] ??= gl.getUniformLocation(program, name)) };
}

/**
 * @param {{ init: (gl) => void, draw: (gl, view) => void, theme?: (gl) => void,
 *   hit?: (x, y, view) => any, onHover?: Function, onPick?: Function }} scene
 *   `view` = { time, still, pointer: [x, y] eased in −1…1, width, height, dpr, hover }.
 */
export function createStage(scene) {
  const canvas = document.createElement('canvas');
  canvas.className = 'webgl';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;

  const view = { time: 0, still: false, pointer: [0, 0], width: 0, height: 0, dpr: 1, hover: null };
  const target = [0, 0];
  const started = performance.now();
  let frame = 0;
  let visible = false;

  const boot = () => {
    scene.init(gl);
    scene.theme?.(gl);
  };
  boot();

  function paint(now = performance.now()) {
    if (!view.width || gl.isContextLost()) return;
    view.still = reduced();
    view.time = view.still ? 0 : (now - started) / 1000;
    for (const i of [0, 1]) view.pointer[i] += ((view.still ? 0 : target[i]) - view.pointer[i]) * 0.07;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    scene.draw(gl, view);
  }
  function loop(now) {
    frame = 0;
    if (!canvas.isConnected || !visible || document.hidden) return;
    paint(now);
    if (!reduced()) frame = requestAnimationFrame(loop);
  }
  const play = () => { if (!frame) frame = requestAnimationFrame(loop); };

  const pointAt = (e) => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  canvas.addEventListener('pointermove', (e) => {
    const [x, y] = pointAt(e);
    target[0] = (x / view.width - 0.5) * 2;
    target[1] = (y / view.height - 0.5) * 2;
    const found = scene.hit?.(x, y, view) ?? null;
    canvas.style.cursor = found == null ? '' : 'pointer';
    if (found === view.hover) return;
    view.hover = found;
    scene.onHover?.(found, x, y);
    play();
  });
  canvas.addEventListener('pointerleave', () => {
    target[0] = 0;
    target[1] = 0;
    view.hover = null;
    scene.onHover?.(null);
  });
  canvas.addEventListener('click', (e) => {
    const found = scene.hit?.(...pointAt(e), view) ?? null;
    if (found != null) scene.onPick?.(found);
  });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(frame); frame = 0; });
  canvas.addEventListener('webglcontextrestored', () => { boot(); play(); });

  new ResizeObserver(() => {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    view.dpr = Math.min(2, devicePixelRatio || 1);
    view.width = box.width;
    view.height = box.height;
    canvas.width = Math.round(box.width * view.dpr);
    canvas.height = Math.round(box.height * view.dpr);
    paint();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) play(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) play(); });
  new MutationObserver(() => { scene.theme?.(gl); paint(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  return { canvas, gl, view, play, paint };
}
