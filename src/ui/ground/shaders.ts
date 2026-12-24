/**
 * Four small programs draw the whole ground: the sky, the crowd, solid things (stands, posts, men) and
 * flat things (turf, shadows, numbers, glow).
 */

export const SKY_V = `
out vec2 p;
void main() {
  vec2 c = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  p = c; gl_Position = vec4(c, 1.0, 1.0);
}`
/** Night, in bands: no smooth gradients in a pixel world. */
export const SKY_F = `
in vec2 p; out vec4 o;
uniform vec3 uRight, uUp, uForward; uniform vec4 uLens; uniform float uTime, uWet;
float h(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(uForward + uRight * (p.x + uLens.z) * uLens.x + uUp * (p.y + uLens.w) * uLens.y);
  float e = d.y;
  vec3 c = e < 0.16 ? vec3(.225,.055,.170) : e < 0.26 ? vec3(.165,.040,.140) : e < 0.38 ? vec3(.110,.028,.128) : e < 0.54 ? vec3(.068,.018,.108) : vec3(.038,.010,.068);
  if (uWet < .5) {
    vec2 g = vec2(atan(d.z, d.x) * 90.0, e * 110.0); vec2 q = floor(g);
    float s = h(q);
    vec2 f = abs(fract(g) - .5);
    if (s > .992 && e > .12 && max(f.x, f.y) < .16) c += vec3(.75,.68,.72) * (.55 + .45 * sin(uTime * 1.4 + s * 900.0));
  } else c = c * .7 + vec3(.012,.018,.028);
  o = vec4(c, 1.0);
}`

/**
 * One person per seat, two boxes each: a body and a head. When there's a card stunt on, he holds up his
 * card instead, and the text texture says what colour his is.
 */
export const CROWD_V = `
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aNormal;
layout(location=2) in vec4 aSeat; // metres along, row, random, stand (+4 in blue)
uniform mat4 uView; uniform vec3 uEye;
uniform float uTime, uWave, uFlash, uDim, uTorch;
uniform vec2 uHop;      // Queensland, New South Wales
uniform sampler2D uText;
uniform vec4 uStunt;    // progress 0..1, who (0 Q, 1 N, 2 all), text scale, first row
uniform vec4 uTextBox;  // width, height in texels, middle of the text in metres along, stands it's on (bits)
uniform vec3 uCard, uInk;
out vec3 vC;
float h(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  float stand = mod(aSeat.w, 4.0), blue = step(3.5, aSeat.w), r = aSeat.z, row = aSeat.y;
  float gone = step(distance(aPos, uEye), 15.0);
  float hop = mix(uHop.x, uHop.y, blue);
  float beat = abs(sin(uTime * (7.5 + r * 2.5) + r * 40.0));
  float lift = beat * hop * .42;
  // A slow night's Mexican wave, right round the ground.
  float round_ = stand * 130.0 + aSeat.x;
  float wave = uWave * pow(max(0.0, sin(uTime * 1.15 - round_ * .0121)), 24.0);
  lift += wave * .5;

  int v = gl_VertexID % 6; bool head = gl_VertexID >= 6;
  vec2 c = vec2((v == 1 || v == 2 || v == 4) ? 1.0 : 0.0, (v == 2 || v == 4 || v == 5) ? 1.0 : 0.0);
  float k = fract(r * 17.3);
  // Shirts. Most of the house is in its colours, some came straight from work.
  vec3 q = k < .46 ? vec3(.56,.10,.23) : k < .66 ? vec3(.42,.06,.17) : k < .84 ? vec3(.96,.77,.19) : k < .93 ? vec3(.91,.85,.77) : vec3(.20,.13,.18);
  vec3 n = k < .44 ? vec3(.36,.63,.88) : k < .68 ? vec3(.15,.36,.66) : k < .86 ? vec3(.62,.81,.95) : k < .93 ? vec3(.92,.94,.96) : vec3(.12,.15,.24);
  vec3 shirt = mix(q, n, blue);
  float s = fract(r * 71.7);
  vec3 skin = s < .4 ? vec3(.88,.67,.51) : s < .7 ? vec3(.78,.54,.36) : s < .88 ? vec3(.54,.35,.23) : vec3(.42,.26,.16);

  vec2 size = head ? vec2(.24, .26) : vec2(.46, .62);
  float base = head ? .66 : .02;
  // Arms up when it's on.
  if (!head && (hop * beat > .55 || wave > .5)) size = vec2(.52, .80);
  vec3 col = head ? skin : shirt;

  float light = mix(.34, .66, fract(r * 7.7)) * mix(1.0, .62, row / 92.0) * uDim;
  light += (hop * .16 + wave * .2);

  // The card stunt: it runs along the stand like everyone's been told to wait for their neighbour.
  float bit = floor(mod(uTextBox.w / exp2(stand), 2.0));
  float mine = uStunt.y > 1.5 ? 1.0 : 1.0 - abs(uStunt.y - blue);
  float tx = (aSeat.x - uTextBox.z) / .56 / uStunt.z + uTextBox.x * .5;
  float ty = (row - uStunt.w) / uStunt.z;
  float margin = 5.0 / uStunt.z, edge = 1.6 / uStunt.z;
  float inside = step(-margin, tx) * step(tx, uTextBox.x + margin) * step(-edge, ty) * step(ty, uTextBox.y + edge);
  float order = clamp(tx / uTextBox.x, 0.0, 1.0) * .62 + r * .12;
  float up = bit * mine * inside * smoothstep(order, order + .2, uStunt.x * 1.0);
  if (up > .02) {
    float ink = 0.0;
    if (tx >= 0.0 && ty >= 0.0 && tx < uTextBox.x && ty < uTextBox.y) ink = texelFetch(uText, ivec2(int(tx), int(ty)), 0).r;
    size = vec2(.56, head ? .0 : .84 * up);
    base = .12;
    col = mix(uCard, uInk, step(.5, ink));
    light = mix(.86, 1.0, r) * mix(.82, 1.12, step(.5, ink));
    lift = beat * hop * .12;
  }
  // Phones out: cameras popping, or torches up once it's won.
  float pop = step(1.0 - uFlash * .02, h(r * 311.0 + floor(uTime * 7.0)));
  float torch = uTorch * step(.62, fract(r * 23.1)) * (.75 + .25 * sin(uTime * 3.0 + r * 50.0));
  if (head && up < .02 && pop + torch > .0) { col = vec3(1.0, .97, .88); light = max(pop * 1.6, torch * 1.15); base += .22; }

  vec3 along = vec3(-aNormal.y, 0.0, aNormal.x);
  vec3 p = aPos + along * (c.x - .5) * size.x + vec3(0.0, base + c.y * size.y + lift, 0.0);
  p += vec3(aNormal.x, 0.0, aNormal.y) * (head ? .06 : 0.0);
  vC = col * light;
  gl_Position = gone > .5 ? vec4(2.0, 2.0, 2.0, 1.0) : uView * vec4(p, 1.0);
}`
export const CROWD_F = `
in vec3 vC; out vec4 o;
void main() { o = vec4(vC, 1.0); }`

/** Boxes. Each instance is three rows of a matrix and a colour; alpha over 1 means it makes its own light. */
export const BOX_V = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 r0; layout(location=3) in vec4 r1; layout(location=4) in vec4 r2; layout(location=5) in vec4 aCol;
uniform mat4 uView;
out vec3 vC;
void main() {
  vec4 p = vec4(aPos, 1.0);
  vec3 w = vec3(dot(r0, p), dot(r1, p), dot(r2, p));
  vec3 n = normalize(vec3(dot(r0.xyz, aNormal), dot(r1.xyz, aNormal), dot(r2.xyz, aNormal)));
  float lit = .50 + .34 * max(0.0, n.y) + .30 * max(0.0, dot(n, normalize(vec3(-.45, .35, .8)))) + .10 * max(0.0, dot(n, normalize(vec3(.8, .3, -.4))));
  vC = aCol.a > 1.0 ? aCol.rgb * (aCol.a - 1.0) : aCol.rgb * lit;
  gl_Position = uView * vec4(w, 1.0);
}`
export const BOX_F = CROWD_F

/** The concrete, the roof and the ribbon of lights round the front of each deck. */
export const SHELL_V = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aCol; layout(location=2) in vec2 aGlow; // kind, metres round
uniform mat4 uView;
out vec3 vC, vW; out vec2 vG;
void main() { vC = aCol; vG = aGlow; vW = aPos; gl_Position = uView * vec4(aPos, 1.0); }`
export const SHELL_F = `
in vec3 vC, vW; in vec2 vG; out vec4 o;
uniform vec3 uEye, uRibbon, uRibbon2; uniform float uTime, uExcite, uDim;
void main() {
  if (distance(vW, uEye) < 17.0) discard;
  vec3 c = vC * uDim;
  if (vG.x > 1.5) c = vC * (1.0 + .25 * uExcite);
  else if (vG.x > .5) {
    // Chunky blocks of light, chasing each other round when something's happened.
    float cell = floor(vG.y / 1.4);
    float run = step(.5, fract(cell * .125 - uTime * (.25 + uExcite * 2.2)));
    c = mix(uRibbon, uRibbon2, run) * (.55 + .6 * uExcite) * step(.12, fract(vG.y / 1.4));
  }
  o = vec4(c, 1.0);
}`

export const FLAT_V = `
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUv; layout(location=2) in vec4 aCol;
uniform mat4 uView;
out vec2 vU; out vec4 vC;
void main() { vU = aUv; vC = aCol; gl_Position = uView * vec4(aPos, 1.0); }`
export const FLAT_F = `
in vec2 vU; in vec4 vC; out vec4 o;
uniform sampler2D uTex;
void main() { vec4 t = texture(uTex, vU) * vC; if (t.a < .01) discard; o = t; }`

/** Grass under lights: brightest in the middle, blades you can just about see, and a shine when it's wet. */
export const TURF_V = `
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUv;
uniform mat4 uView;
out vec2 vU; out vec3 vW;
void main() { vU = aUv; vW = aPos; gl_Position = uView * vec4(aPos, 1.0); }`
export const TURF_F = `
in vec2 vU; in vec3 vW; out vec4 o;
uniform sampler2D uTex; uniform vec3 uEye; uniform float uWet, uDim, uTime;
float h(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 c = texture(uTex, vU).rgb;
  float near = 1.0 - smoothstep(20.0, 95.0, distance(vW, uEye));
  c *= 1.0 + (h(floor(vW.xz * 5.0)) - .5) * .13 * near + (h(floor(vW.xz * .8)) - .5) * .05;
  c *= mix(1.12, .74, smoothstep(10.0, 78.0, length(vW.xz * vec2(.8, 1.1))));
  if (uWet > .5) {
    vec3 v = normalize(uEye - vW);
    float puddle = step(.80, h(floor(vW.xz * vec2(.55, .9)) + 3.0));
    float shine = pow(1.0 - v.y, 3.0);
    c = c * .82 + vec3(.50, .47, .52) * shine * (.16 + .34 * puddle);
    vec2 g = vW.xz * 1.5; float s = h(floor(g)); float t = fract(uTime * 1.3 + s);
    float ring = abs(length(fract(g) - .5) - t * .45);
    if (s > .72 && ring < .05) c += vec3(.16) * (1.0 - t) * near;
  }
  o = vec4(c * uDim, 1.0);
}`
