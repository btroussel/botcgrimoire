// The painted scenes behind Home, drawn back to front: soft clouds at low resolution, the sky with
// brush strokes that drift over it, the light that leaks round the towers, then the painting itself,
// lit again on every frame. Colours are mixed in linear light and stored with a 2.2 gamma.
const head = `#version 300 es
precision highp float;
`
export const quad = head + `
out vec2 uv;
void main() {
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  uv = p; gl_Position = vec4(p * 2. - 1., 0, 1);
}`

const common = `
uniform sampler2D uNoise;
uniform vec2 uRes;       // the canvas, in CSS pixels
uniform vec4 uPlate;     // left, top, width, height of the painting, in CSS pixels
uniform vec4 uMoon;      // centre and radius in CSS pixels, brightness
uniform float uTime, uFlash;
uniform vec2 uCam;
uniform vec3 uBolt;      // lightning: x, y, reach in CSS pixels
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 gam(vec3 c) { return pow(max(c, 0.), vec3(1. / 2.2)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { return texture(uNoise, p / 128.).r; }
float fbm(vec2 p, int octaves) {
  float s = 0., a = .5, w = 0.;
  for (int i = 0; i < octaves; i++) { s += a * noise(p); w += a; p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; }
  return s / w;
}
`

// The sky, small and soft: the strokes laid over it bring the edges back.
export const clouds = head + common + `
uniform vec3 uSky[4];     // from the zenith to the horizon
uniform vec3 uCloud[4];   // shade, body, lit, rim
uniform vec4 uWeather;    // cover, softness, scale, wind
uniform float uCeiling;   // how far away the clouds stay near the horizon: small draws them out in rays
uniform float uHorizon;   // CSS pixels from the top
in vec2 uv; out vec4 o;
uniform vec3 uGlow;
float unit() { return min(uRes.y, sqrt(uRes.x * uRes.y) * .82); }
float field(vec2 q) {      // billows on a ceiling that runs to the horizon
  float U = unit(), e = max(uHorizon - q.y, 0.) / U + uCeiling;
  vec2 P = vec2((q.x - uMoon.x) / U / e, (.38 + uCeiling) / e) * uWeather.z;
  P.x -= uTime * uWeather.w;
  vec2 w = vec2(noise(P * .6 + uTime * .012), noise(P * .6 + 9.2 - uTime * .010)) - .5;
  P += w * 1.5;
  float s = noise(P * .55 + 3.1) * .62, a = .30;
  for (int i = 0; i < 5; i++) { s += a * (1. - abs(noise(P) * 2. - 1.)); P = mat2(1.6, 1.2, -1.2, 1.6) * P + 7.3; a *= .52; }
  return s;
}
float open_;                                         // the clouds part in front of the moon
float dens(float f, float h) { float c = uWeather.x - .06 * h + open_; return smoothstep(c, c + uWeather.y, f); }
void main() {
  vec2 q = vec2(uv.x, 1. - uv.y) * uRes;
  float h = clamp(q.y / uHorizon, 0., 1.);
  vec3 sky = h < .45 ? mix(uSky[0], uSky[1], h / .45) : h < .8 ? mix(uSky[1], uSky[2], (h - .45) / .35) : mix(uSky[2], uSky[3], (h - .8) / .2);
  vec2 m = uMoon.xy - q; float r = length(m), R = uMoon.z;
  vec2 dir = m / max(r, 1.) * smoothstep(0., R * .8, r) + vec2(0., -.25);
  open_ = .24 * smoothstep(1.35, .60, r / R) * smoothstep(-1.05, -.30, m.y / R);
  float U = unit(), f = field(q), d = dens(f, h);
  float s = U * .020, f1 = field(q + dir * s), f2 = field(q + dir * s * 2.8);
  float occ = dens(f1, h) * .5 + dens(f2, h) * .5;
  float form = clamp(.42 + (f - f1) * 3.6 + (f - f2) * 1.7, 0., 1.);   // the side of each billow that faces the moon
  float G = min(R, U * .13), g = max(r - R * .9, 0.), near = exp(-g / (G * 1.3)), wide = exp(-g / (G * 5.));
  sky += uGlow * (near * .34 + wide * .11) * uMoon.w;
  float lit = form * exp(-occ * .9);
  vec3 c = mix(uCloud[0], uCloud[1], smoothstep(.0, .62, form));
  c = mix(c, uCloud[2], smoothstep(.16, .70, lit) * (wide * .80 + .14) * uMoon.w);
  c += uCloud[3] * smoothstep(.30, .95, lit) * (near * 1.3 + wide * .16) * uMoon.w;
  c = mix(c, sky, smoothstep(.66, 1.0, h) * .85);
  float b = exp(-length((q - uBolt.xy) * vec2(1., 1.4)) / uBolt.z);
  c += (vec3(.55, .66, 1.) * (.05 + 1.5 * b)) * uFlash * (.25 + .9 * form);
  sky += vec3(.30, .38, .75) * uFlash * (.10 + .5 * b);
  o = vec4(gam(mix(sky, c, d)), d);
}`

// Stars and the moon, before the clouds are painted over them.
export const heavens = head + common + `
uniform sampler2D uClouds;
uniform vec3 uMoonInk[3]; // body, seas, rim
uniform float uStars;
in vec2 uv; out vec4 o;
void main() {
  vec2 q = vec2(uv.x, 1. - uv.y) * uRes;
  vec4 c = texture(uClouds, uv); vec3 col = lin(c.rgb);
  vec2 g = q / 34.; vec2 id = floor(g); float n = hash(id);
  if (n > .52) {
    vec2 at = vec2(hash(id + 3.1), hash(id + 7.7)) * .7 + .15; float dd = length(fract(g) - at) * 34.;
    float size = .55 + 1.25 * pow(hash(id + 1.7), 6.), tw = .55 + .45 * sin(uTime * (.6 + 2.2 * hash(id + 5.)) + n * 80.);
    col += vec3(1., .86, .72) * uStars * tw * smoothstep(size, size * .25, dd) * (1. - smoothstep(.02, .5, c.a)) * smoothstep(.95, .3, q.y / uRes.y);
  }
  vec2 p = (q - uMoon.xy) / uMoon.z; float r = length(p);
  if (r < 1.2) {
    float edge = 1. - smoothstep(.985, 1.0 + 1.6 / uMoon.z, r + (noise(p * 9. + 4.) - .5) * .02);
    float sea = smoothstep(.46, .60, fbm(p * 2.1 + vec2(3.7, 1.2), 5) + .10 * fbm(p * 9., 3));
    float dab = noise(vec2(atan(p.y, p.x) * 14., r * 26.)) - .5;
    vec3 body = mix(uMoonInk[0], uMoonInk[1], sea * .62 + dab * .16);
    body = mix(body, uMoonInk[2], smoothstep(.62, 1., r) * .5);
    body = mix(body, uMoonInk[2] * .34, smoothstep(-.35, 1.15, dot(p, vec2(-.45, .82))) * .85);
    col = mix(col, body * uMoon.w, edge * (1. - .25 * c.a));
  }
  o = vec4(gam(col), 1);
}`

// One brush stroke per instance. It reads the sky at its middle and drifts with the wind.
export const dabV = head + common + `
uniform sampler2D uClouds;
uniform float uCount;
uniform vec2 uDrift;
out vec2 vP; out vec4 vC; flat out float vSeed; out float vLen;
void main() {
  float i = float(gl_InstanceID); vec2 k = vec2(i, i * 1.37);
  float big = 1. - i / uCount;                       // the widest go first
  float r1 = hash(k + .3), r2 = hash(k + 5.1), r3 = hash(k + 9.7), r4 = hash(k + 2.9);
  float life = 17. + 12. * r3, ph = fract(uTime / life + r4), turn = floor(uTime / life + r4);
  vec2 c = vec2(hash(vec2(r1 * 91., turn * .371 + r2)), hash(vec2(r2 * 57., turn * .713 + r1))) * (uRes + 160.) - 80.;
  c += uDrift * (ph - .5) * life;
  vec2 m = c - uMoon.xy; float d = length(m) / uMoon.z;
  vec2 wind = normalize(vec2(1., .55 * (noise(c / 210. + 3.) - .5) * 2.4));
  vec2 ring = vec2(-m.y, m.x) / max(length(m), 1.); if (ring.x < 0.) ring = -ring;
  vec2 dir = normalize(mix(wind, ring, exp(-d * d / 4.) * .75 * smoothstep(.7, 1.3, d)));
  float wide = mix(4.2, 15., pow(big, 1.4)) * (.75 + .5 * r3), len = wide * mix(3.2, 2.5, big) * (.7 + .7 * r2);
  vec2 v = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vec2 p = c + dir * v.x * len + vec2(-dir.y, dir.x) * (v.y * wide + (v.x * v.x - .4) * wide * .5 * (r1 - .5));
  vec4 s = textureLod(uClouds, vec2(c.x, uRes.y - c.y) / uRes, 0.);
  float disc = 1. - smoothstep(.92, 1.06, d);
  vec3 col = lin(s.rgb) * (1. + (r4 - .5) * mix(.62, .30, big));
  float a = smoothstep(0., .22, ph) * smoothstep(1., .78, ph) * mix(.80, .62, big);
  a *= mix(1., smoothstep(.20, .85, s.a), disc);     // only the clouds cross the moon
  a *= mix(.55, 1., s.a);
  vP = v; vC = vec4(gam(col), a); vSeed = r2 * 97.; vLen = len / wide;
  if (a < .01) p = vec2(-9e3);
  gl_Position = vec4(p / uRes * vec2(2, -2) + vec2(-1, 1), 0, 1);
}`
export const dabF = head + `
uniform sampler2D uNoise;
in vec2 vP; in vec4 vC; flat in float vSeed; in float vLen; out vec4 o;
void main() {
  float track = texture(uNoise, vec2(vP.x * .012 + vSeed, vP.y * .055 + vSeed * .37)).g;
  float edge = 1. - smoothstep(.62, .98, abs(vP.y) + (track - .5) * .5);
  float tip = 1. - smoothstep(.55, .98, abs(vP.x) + (track - .5) * .95 + vP.y * vP.y * .16);
  float a = vC.a * edge * tip * (.62 + .55 * track);
  o = vec4(vC.rgb * (1. + (track - .5) * .20) * a, a);
}`

const plate = `
uniform sampler2D uLight, uShape, uWindows;
uniform vec4 uLens;       // near distance, horizon in the painting, half its width at distance one, camera height
vec2 tile(vec2 p, vec2 at) { return (clamp(p, .002, .998) + at) * .5; }
float disp(vec2 p) { return texture(uShape, tile(p, vec2(1, 0))).r; }
vec2 shift(vec2 p) {      // step through the depth, so near roofs slide over far ones
  vec2 c = uCam; float d = disp(p);
  for (int i = 0; i < 3; i++) d = mix(d, disp(p + c * (d - .35)), .7);
  return p + c * (d - .35);
}
`
// The light that leaks round the towers.
export const rays = head + common + plate + `
uniform sampler2D uSkyTex;
in vec2 uv; out vec4 o;
void main() {
  vec2 q = vec2(uv.x, 1. - uv.y) * uRes, step_ = (uMoon.xy - q) / 30.;
  float j = hash(gl_FragCoord.xy); q += step_ * j; float s = 0., w = 1., t = 0.;
  for (int i = 0; i < 28; i++) {
    vec2 p = (q - uPlate.xy) / uPlate.zw;
    float a = p.y > 0. && p.x > 0. && p.x < 1. ? texture(uShape, tile(p, vec2(0))).r : 0.;
    vec3 c = texture(uSkyTex, vec2(q.x, uRes.y - q.y) / uRes).rgb;
    float r = length(q - uMoon.xy) / uMoon.z;
    s += w * (1. - a) * pow(max(max(c.r, c.b), c.g), 3.) * exp(-r * .55); t += w; w *= .955; q += step_;
  }
  o = vec4(vec3(s / t), 1);
}`

export const composite = head + common + plate + `
uniform sampler2D uSkyTex, uRays;
uniform vec3 uInk[4];     // moonlight, sky light, fill, lamps
uniform vec3 uMist[2];    // in shade, towards the moon
uniform vec4 uFog;        // distance, ground, height, drift
uniform vec3 uRayInk;
uniform vec4 uDial[3];    // centre and x axis, y axis and time (hours, minutes)
uniform float uHue, uMoonlight, uExposure, uGround, uBark;
uniform vec2 uSwing;       // lanterns: how far across, and whether the scene has any
in vec2 uv; out vec4 o;
float hand(vec2 p, float a, float len, float w) {
  float s = sin(a), c = cos(a); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  float t = clamp((p.y + .16) / (len + .16), 0., 1.), k = w * (t < .72 ? mix(.55, 1., t / .72) : mix(1., 0., (t - .72) / .28));
  return (1. - smoothstep(k - .012, k + .022, abs(p.x))) * step(-.16, p.y) * step(p.y, len);
}
float awake(float ph, float t) {  // a window goes dark for a while, then someone lights it again
  if (ph > .97) return 1.;
  float c = fract(t / (46. + 70. * ph) + ph * 13.7);
  return smoothstep(.0, .012, c) * (1. - smoothstep(.80, .815, c)) + .035;
}
void main() {
  vec2 q = vec2(uv.x, 1. - uv.y) * uRes;
  vec3 sky = lin(texture(uSkyTex, uv).rgb), col = sky;
  vec2 p0 = (q - uPlate.xy) / uPlate.zw;
  float ray = texture(uRays, uv).r;
  if (p0.y > -.02) {
    vec2 p = shift(p0);
    float a = texture(uShape, tile(p, vec2(0))).r;
    float d = disp(p), dist = uLens.x / max(d, .02);
    vec2 world = vec2((p.x - .5) * 2. * uLens.z * dist, uLens.w + (uLens.y - p.y) * 2. * uLens.z * dist * uPlate.w / uPlate.z);
    if (a > .003) {
      vec4 inks;
      vec2 e = .75 / uPlate.zw;
      inks.x = texture(uLight, tile(p, vec2(0, 0))).r; inks.y = texture(uLight, tile(p, vec2(1, 0))).r;
      inks.z = texture(uLight, tile(p, vec2(0, 1))).r; inks.w = texture(uLight, tile(p, vec2(1, 1))).r;
      inks = pow(inks, vec4(2.2, 2.2, 2.2, 2.4));
      if (uSwing.y > .5) { inks.w = mix(inks.z * inks.z, inks.w, uSwing.x); inks.z = 0.; }
      vec2 half_ = clamp(p, .003, .997) * .25;
      vec3 hue = vec3(texture(uShape, half_ + vec2(.5, .5)).r, .5, texture(uShape, half_ + vec2(.75, .5)).r) * 2.;
      float glow = pow(textureLod(uLight, tile(p, vec2(1)), 3.).r, 2.2) * .5 + pow(textureLod(uLight, tile(p, vec2(1)), 4.6).r, 2.2) * .8;
      // Which window lights this spot: four samples, weighed by depth so a dark house does not dim its neighbour.
      float on = 1., fl = 1.;
      if (inks.w + glow > .002) {
        vec2 S = vec2(textureSize(uWindows, 0)), at_ = p * S - .5, fr = fract(at_); ivec2 i0 = ivec2(floor(at_));
        float ws = 0.; on = 0.; fl = 0.;
        for (int i = 0; i < 4; i++) {
          ivec2 k = clamp(i0 + ivec2(i & 1, i >> 1), ivec2(0), ivec2(S) - 1); float h = texelFetch(uWindows, k, 0).r;
          vec2 there = (vec2(k) + .5) / S;
          float w = mix(1. - fr.x, fr.x, float(i & 1)) * mix(1. - fr.y, fr.y, float(i >> 1)) * exp(-abs(disp(there) - d) * 64.) + 1e-5;
          on += w * awake(h, uTime); fl += w * (noise(vec2(uTime * 2.3 + h * 90., h * 40.)) * .30 + .82); ws += w;
        }
        on /= ws; fl /= ws;
        on = mix(mix(.5, 1., on), on, smoothstep(.02, .09, inks.w));   // a wall also has light from its other neighbours
      }
      float wet = texture(uShape, half_ + vec2(.75, .75)).r;
      vec2 cl = p - uDial[0].xy; vec2 X = uDial[0].zw, Y = uDial[1].xy; float det = X.x * Y.y - X.y * Y.x;
      vec2 dl = vec2(cl.x * Y.y - cl.y * Y.x, X.x * cl.y - X.y * cl.x) / det;
      if (dot(dl, dl) < 1.1) {
        on = 1.; fl = .93 + .07 * sin(uTime * .7); hue = vec3(1);
        float h = max(max(hand(dl, uDial[1].z, .56, .13), hand(dl, uDial[1].w, .84, .085)), 1. - smoothstep(.07, .09, length(dl)));
        inks *= 1. - .97 * h;
      }
      float ripple = 1.;
      if (wet > .3) {
        ripple = .35 + 1.9 * smoothstep(.42, .78, noise(vec2(world.x * 1.1 + uTime * .5, dist * 2.6 - uTime * .9)) * noise(vec2(world.x * .7 - uTime * .4, dist * 1.7 + uTime * .7)) * 2.1);
        inks.xw *= ripple;
      }
      vec3 c = uInk[0] * inks.x * uMoonlight + uInk[1] * inks.y + uInk[2] * inks.z;
      c *= mix(vec3(1), hue, uHue);
      c += vec3(.50, .66, 1.20) * (inks.z * 1.25 + inks.y * .10) * uFlash;
      vec3 lamp = uInk[3] * vec3(1., .82 + .28 * inks.w, .5 + .9 * inks.w * inks.w);
      c += lamp * inks.w * 1.5 * on * fl;
      float ridge = texture(uShape, tile(p + e, vec2(0, 1))).r - texture(uShape, tile(p - e, vec2(0, 1))).r;
      c *= 1. + ridge * .75;
      if (uBark > 0.) {       // the furrows of the great trunks, too fine for the painting to hold
        float along = world.y * .42 + dist * .3, across = world.x * 2.6 + 1.7 * noise(vec2(along * 1.1, dist));
        float furrow = abs(noise(vec2(across, along)) * .65 + noise(vec2(across * 2.3, along * 2.1 + 9.)) * .35 - .5) * 2.;
        c *= 1. + uBark * (smoothstep(.0, .42, furrow) - .72) * smoothstep(.2, 1.6, world.y) * smoothstep(30., 17., dist);
      }
      // mist: thicker far away and near the ground, moving through the houses
      float n = fbm(vec2(world.x * .055 - uTime * uFog.w, world.y * .13 + dist * .021), 3) + .35 * (fbm(vec2(world.x * .16 - uTime * uFog.w * 2.2, world.y * .3 + dist * .05), 2) - .5);
      float ground_ = uFog.y * exp(-max(world.y - uGround, 0.) / uFog.z) * smoothstep(.34, .72, n) * min(dist, 160.) / 60.;
      float f = 1. - exp(-pow(max(dist - uLens.x * .9, 0.) * uFog.x, 1.15) * (.65 + .7 * n) - ground_);
      vec2 m = (q - uMoon.xy) / uMoon.z; float toward = exp(-length(m * vec2(.55, .8)) * .55);
      vec3 mist = mix(uMist[0], uMist[1], clamp(toward * (.35 + .65 * uMoonlight), 0., 1.)) + vec3(.20, .28, .56) * uFlash * .30;
      mist += uInk[3] * glow * .55 * on;
      c = mix(c, mist, clamp(f, 0., .97));
      c += uInk[3] * glow * .30 * on;
      col = mix(sky, c, a);
    }
  }
  col += uRayInk * ray * uMoonlight * smoothstep(.7, 1.9, length(q - uMoon.xy) / uMoon.z) * (.8 + .4 * noise(vec2(atan(q.y - uMoon.y, q.x - uMoon.x) * 9., uTime * .16)));
  col = 1. - exp(-col * uExposure); col = mix(col, col * col * (3. - 2. * col), .45);
  col += (hash(gl_FragCoord.xy + fract(uTime)) - .5) / 170.;
  o = vec4(gam(col), 1);
}`

// Birds: two wings of two feathers each, folded in the vertex shader.
export const birdV = head + common + plate + `
layout(location = 0) in vec3 aP;                      // span, chord, joint
layout(location = 1) in vec4 aBird;                   // painting x, y, inverse distance, size in CSS pixels
layout(location = 2) in vec4 aFly;                    // heading, bank, beat, shade
out float vShade; out vec2 vAt; out float vD;
void main() {
  float s = sign(aP.x), x = abs(aP.x), a = sin(aFly.z) * .85 + .12, b = a + sin(aFly.z - 1.05) * .75 - .15;
  vec2 w = x < .46 ? vec2(cos(a), sin(a)) * x : vec2(cos(a), sin(a)) * .46 + vec2(cos(b), sin(b)) * (x - .46);
  vec3 p = vec3(s * w.x, w.y, aP.y);
  float c = cos(aFly.y), k = sin(aFly.y); p.xy = mat2(c, k, -k, c) * p.xy;
  c = cos(aFly.x); k = sin(aFly.x); p.xz = mat2(c, k, -k, c) * p.xz;
  vec2 at = aBird.xy - uCam * (aBird.z - .35);
  vec2 q = uPlate.xy + at * uPlate.zw + vec2(p.x, -p.y + p.z * .30) * aBird.w;
  vShade = aFly.w; vD = aBird.z; vAt = (q - uPlate.xy) / uPlate.zw;
  gl_Position = vec4(q / uRes * vec2(2, -2) + vec2(-1, 1), 0, 1);
}`
export const birdF = head + `
uniform sampler2D uShape; uniform vec3 uFeather;
in float vShade, vD; in vec2 vAt; out vec4 o;
void main() {
  if (vAt.y > 0. && vAt.x > 0. && vAt.x < 1.) {
    vec2 t = vAt * .5;
    if (texture(uShape, t).r > .5 && texture(uShape, t + vec2(.5, 0)).r > vD) discard;
  }
  o = vec4(uFeather, 1) * vShade;
}`

// Smoke, leaves, sparks: a soft dab anywhere in the painting, hidden by what stands in front of it.
export const puffV = head + common + plate + `
layout(location = 0) in vec4 aAt;                     // painting x, y, inverse distance, turn
layout(location = 1) in vec4 aSize;                   // half length and half width in CSS pixels, seed, kind
layout(location = 2) in vec4 aInk;                    // straight alpha
out vec2 vP, vAt; out vec4 vC; flat out vec3 vS;
void main() {
  vec2 v = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float c = cos(aAt.w), s = sin(aAt.w);
  vec2 q = uPlate.xy + (aAt.xy - uCam * (aAt.z - .35)) * uPlate.zw + mat2(c, s, -s, c) * (v * aSize.xy);
  vP = v; vC = aInk; vS = vec3(aSize.zw, aAt.z); vAt = (q - uPlate.xy) / uPlate.zw;
  gl_Position = vec4(q / uRes * vec2(2, -2) + vec2(-1, 1), 0, 1);
}`
export const puffF = head + `
uniform sampler2D uNoise, uShape;
in vec2 vP, vAt; in vec4 vC; flat in vec3 vS; out vec4 o;
void main() {
  float a;
  if (vS.y < .5) {                                    // a dab of smoke
    float n = texture(uNoise, vP * .045 + vS.x).r * .65 + texture(uNoise, vP * .11 - vS.x).g * .35;
    a = smoothstep(1., .1, length(vP) + (n - .5) * 1.05);
  } else if (vS.y < 1.5) {                            // a glowing point
    float r = length(vP); a = exp(-r * r * 26.) * 1.5 + pow(max(0., 1. - r), 2.6) * .55;
  } else if (vS.y > 2.5) {                            // a solid dot: the cat's tail is a row of them
    a = 1. - smoothstep(.82, 1., length(vP));
  } else {                                            // a leaf
    float w = (1. - vP.x * vP.x) * .82; a = 1. - smoothstep(w - .14, w, abs(vP.y + .12 * sin(vP.x * 2.)));
    a *= .72 + .28 * smoothstep(.0, .12, abs(vP.y));
  }
  if (vAt.y > 0. && vAt.x > 0. && vAt.x < 1. && vS.z > 0.) {
    vec2 t = vAt * .5; a *= 1. - texture(uShape, t).r * smoothstep(-.012, .012, texture(uShape, t + vec2(.5, 0)).r - vS.z);
  }
  a *= vC.a; if (a < .003) discard;
  o = vec4(vC.rgb * a, vS.y > .5 && vS.y < 1.5 ? 0. : a);
}`

export const rain = head + common + `
uniform float uRain;
in vec2 uv; out vec4 o;
void main() {
  vec2 q = vec2(uv.x, 1. - uv.y) * uRes; float s = 0.;
  for (int i = 0; i < 4; i++) {
    float k = float(i), z = 2.1 - k * .42; vec2 p = vec2(q.x + q.y * (.16 + .02 * k), q.y) / vec2(13. * z, 150. * z);
    p.x += uTime * .4 + k * 37.; p.y -= uTime * (6.4 - k * .5); float col = floor(p.x); p.y += hash(vec2(col, k)) * 17.;
    vec2 id = vec2(col, floor(p.y)); float h = hash(id + k * 9.), len = .30 + .35 * hash(id + 3.3); vec2 f = fract(p); f.y = (f.y - h * (1. - len)) / len;
    if (hash(id + 1.9) > .66 && f.y > 0. && f.y < 1.) s += smoothstep(1.15, .25, abs(f.x - .5) * 13. * z) * f.y * smoothstep(1., .94, f.y) * (.30 + .22 * z);
  }
  // gusts: sheets of rain cross the picture
  s *= .35 + 1.1 * smoothstep(.30, .72, noise(vec2(q.x * .006 + q.y * .002 - uTime * .55, uTime * .16)));
  float a = s * uRain * (1. + uFlash * 1.6);
  o = vec4(vec3(.62, .74, 1.) * a, 0.);
}`

export const boltV = head + common + `
layout(location = 0) in vec4 aB;                      // x, y, offset across, brightness
out float vX, vB; out vec2 vAt;
void main() { vX = aB.z; vB = aB.w; vAt = (aB.xy - uPlate.xy) / uPlate.zw; gl_Position = vec4(aB.xy / uRes * vec2(2, -2) + vec2(-1, 1), 0, 1); }`
export const boltF = head + `
uniform sampler2D uShape;
uniform float uFlash; in float vX, vB; in vec2 vAt; out vec4 o;
void main() {
  float x = abs(vX), a = (smoothstep(.15, .05, x) * 1.5 + pow(1. - x, 3.) * .22) * vB * min(uFlash * 1.5, 1.3);
  if (vAt.y > 0. && vAt.x > 0. && vAt.x < 1.) a *= 1. - texture(uShape, vAt * .5).r;   // it strikes behind the town
  o = vec4(vec3(.78, .86, 1.) * a, 0);
}`

// A painted thing that hangs and swings: a lantern, a bell, the cord it hangs from.
export const hangV = head + common + plate + `
uniform vec4 uHook;                                   // painting x, y, inverse distance, angle
uniform vec4 uPart;                                   // left, top, width, height below the hook, CSS pixels
out vec2 vP, vAt;
void main() {
  vec2 v = vec2(gl_VertexID & 1, gl_VertexID >> 1), l = uPart.xy + v * uPart.zw; float c = cos(uHook.w), s = sin(uHook.w);
  vec2 q = uPlate.xy + (uHook.xy - uCam * (uHook.z - .35)) * uPlate.zw + vec2(l.x * c + l.y * s, l.y * c - l.x * s);
  vP = v; vAt = (q - uPlate.xy) / uPlate.zw; gl_Position = vec4(q / uRes * vec2(2, -2) + vec2(-1, 1), 0, 1);
}`
export const hangF = head + `
uniform sampler2D uProps, uShape; uniform vec4 uHook; uniform vec4 uTile; uniform vec3 uTint; uniform float uOver;
in vec2 vP, vAt; out vec4 o;
void main() {
  vec4 c = uTile.z > 0. ? texture(uProps, uTile.xy + vP * uTile.zw) : vec4(.05, .04, .04, 1);
  if (vAt.y > 0. && vAt.x > 0. && vAt.x < 1.) {
    vec2 t = vAt * .5; c.a *= 1. - texture(uShape, t).r * smoothstep(-.004, .004, texture(uShape, t + vec2(.5, 0)).r - uHook.z - .004 - uOver);
  }
  o = vec4(c.rgb * uTint * c.a, c.a);
}`
