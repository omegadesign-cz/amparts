// Background of the hero: a smooth fade to the white page. Drawn in WebGL, because CSS gradients cannot be dithered and show bands.
// Same shader as _design/shaders/hero-fade.glsl. The settings are in style.css (.hero). Without WebGL the CSS gradient stays.
(() => {
  const hero = document.querySelector('.hero'), canvas = hero.querySelector('.hero-background');
  const DITHER = 1.5; // strength of the fine noise that hides the bands
  const SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_resolution;
uniform vec3 u_top;
uniform vec3 u_mid;
uniform vec3 u_blue;
uniform vec3 u_glow;
uniform vec3 u_light;
uniform float u_curve;
uniform float u_start;
uniform float u_end;
uniform vec2 u_glowPos;
uniform vec2 u_glowSize;
uniform float u_dither;

float ease(float a, float b, float x) {
  float t = clamp((x - a) / (b - a), 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}
float bell(float x, float c, float w) {
  float d = (x - c) / w;
  return exp(-d * d);
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  float x = uv.x;
  float y = 1.0 - uv.y;
  float bend = 0.040 * bell(x, 0.50, 0.26) + 0.035 * bell(x, 1.04, 0.24)
             - 0.020 * bell(x, 0.06, 0.28) - 0.020 * bell(x, 0.78, 0.20);
  float t = y + bend * u_curve * ease(0.25, 0.80, y);
  vec3 c = mix(u_top, u_mid, ease(-0.15, 0.55, t));
  c = mix(c, u_blue, ease(0.15, 0.85, t));
  vec2 g = (vec2(x, y) - u_glowPos) / u_glowSize;
  c = mix(c, u_glow, 0.48 * exp(-dot(g, g)));
  c = mix(c, u_light, 0.75 * ease(u_start - 0.06, u_end - 0.04, t));
  c = mix(c, vec3(1.0), ease(u_start, u_end, t));
  float n = hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 71.7) - 1.0;
  c += n * u_dither / 255.0;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`;
  let gl, at;

  function setup() {
    gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
    if (!gl) return false;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'], [gl.FRAGMENT_SHADER, SHADER]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // one triangle over the whole canvas
    const p = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    at = name => gl.getUniformLocation(program, name);
    return true;
  }

  function draw() {
    const style = getComputedStyle(hero), ratio = Math.min(devicePixelRatio, 2);
    const value = name => style.getPropertyValue(name).trim();
    const color = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    canvas.width = Math.round(hero.clientWidth * ratio); canvas.height = Math.round(hero.clientHeight * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at('u_resolution'), canvas.width, canvas.height);
    gl.uniform3fv(at('u_top'), color(value('--brand-950')));
    gl.uniform3fv(at('u_mid'), color(value('--brand-900')));
    gl.uniform3fv(at('u_blue'), color(value('--hero-glow')));
    gl.uniform3fv(at('u_glow'), color('#1958B1'));
    gl.uniform3fv(at('u_light'), color('#8DBBF0'));
    gl.uniform1f(at('u_curve'), parseFloat(value('--curve')));
    gl.uniform1f(at('u_start'), parseFloat(value('--fade-start')));
    gl.uniform1f(at('u_end'), parseFloat(value('--fade-end')));
    gl.uniform1f(at('u_dither'), DITHER);
    const [x, y, w, h] = value('--glow').split(',').map(Number);
    gl.uniform2f(at('u_glowPos'), x, y);
    gl.uniform2f(at('u_glowSize'), w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.hidden = false;
  }

  canvas.hidden = true;
  if (!setup()) return;
  draw();
  new ResizeObserver(draw).observe(hero);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); canvas.hidden = true; });
  canvas.addEventListener('webglcontextrestored', () => { if (setup()) draw(); });
})();
