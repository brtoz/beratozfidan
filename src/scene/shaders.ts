// Çizgiler ve parçacıklar aynı arazi fonksiyonunu kullanır; parçacıklar bu yüzden
// tam çizgilerin üzerinde akar.
const terrain = /* glsl */ `
  uniform float uTime;
  uniform vec2 uView;    // görünen alanın yarısı (yükseklik = 1)
  uniform vec2 uPointer; // imleç, aynı birimde
  uniform float uLens;   // imlecin araziyi açma gücü
  uniform vec4 uQuiet;   // yazının arkasındaki sakin bölge: merkez, yarı boyut

  const float LEVELS = 15.0;
  const vec2 DRIFT = vec2(0.016, 0.007);

  vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }

  // 2B simplex gürültüsü (Ian McEwan, Ashima Arts; MIT)
  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = x0.x > x0.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod(i, 289.0);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m;
    m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 a0 = x - floor(x + 0.5);
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  // Yükseklik, çizgi birimiyle: tam sayılar çizgidir.
  float height(vec2 p) {
    return LEVELS * (0.62 * snoise(p * 0.72) + 0.24 * snoise(p * 1.7 + 11.3) + 0.075 * snoise(p * 4.1 + 37.1));
  }

  vec2 lens(vec2 p) {
    vec2 d = p - uPointer;
    return d * uLens * exp(-dot(d, d) / 0.11);
  }

  float quiet(vec2 p) {
    vec2 q = max(abs(p - uQuiet.xy) - uQuiet.zw, 0.0);
    return smoothstep(0.0, 0.3, length(q));
  }
`

export const planeVertex = /* glsl */ `
  uniform vec2 uView;
  varying vec2 vPos;
  void main() {
    vPos = position.xy * uView;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

export const planeFragment = /* glsl */ `
  ${terrain}
  uniform float uDpr;
  varying vec2 vPos;

  void main() {
    float h = height(vPos - lens(vPos) + DRIFT * uTime);
    float level = floor(h + 0.5);
    float px = abs(h - level) / max(fwidth(h), 1e-5);
    float major = 1.0 - step(0.5, mod(level, 5.0));
    float w = mix(0.4, 0.95, major) * uDpr;
    float line = 1.0 - smoothstep(w - 0.5, w + 0.7, px);
    vec3 color = mix(vec3(0.12, 0.3, 0.68), vec3(0.18, 0.48, 1.0), major);
    gl_FragColor = vec4(color * line * mix(0.1, 1.0, quiet(vPos)), 1.0);
  }
`

export const particleVertex = /* glsl */ `
  ${terrain}
  uniform float uDpr;
  attribute float aId;
  attribute float aTail; // 0 baş, 1 kuyruk ucu
  varying float vAlpha;
  varying float vHead;
  varying float vGlow;

  const int STEPS = 36;
  const float SPEED = 0.15;
  const float TAIL = 0.95;
  const float STRIDE = 8.0 * SPEED / float(STEPS); // en uzun ömür 8 sn

  float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }

  void main() {
    float life = 5.0 + 3.0 * hash(aId + 0.31);
    float clock = uTime + life * hash(aId + 7.7);
    float cycle = floor(clock / life);
    float since = clock - cycle * life;
    float age = max(since - aTail * TAIL, 0.0);

    // Doğduğu yer: ekranda rastgele bir nokta, en yakın çizgiye oturtulur.
    float key = aId * 1.618 + mod(cycle, 997.0) * 3.77;
    vec2 p = (vec2(hash(key), hash(key + 1.3)) * 2.0 - 1.0) * uView * 1.1 + DRIFT * (uTime - since);
    float level = floor(height(p) + 0.5);
    float turn = hash(aId + 3.3) < 0.5 ? -1.0 : 1.0;

    float off = 0.0;
    float flattest = 1e3;
    // Adım boyu sabit: atılmış adımlar kareden kareye değişmez, parçacık titremez.
    float left = age * SPEED;
    for (int i = 0; i < STEPS; i++) {
      float ds = min(left, STRIDE);
      left -= ds;
      float h = height(p);
      vec2 g = vec2(height(p + vec2(0.002, 0.0)) - h, height(p + vec2(0.0, 0.002)) - h) / 0.002;
      float len = max(length(g), 1e-3);
      flattest = min(flattest, len);
      vec2 n = g / len;
      off = level - h;
      p += turn * vec2(-n.y, n.x) * ds + n * clamp(off / len, -0.03, 0.03);
    }

    // Arazi yerinden ekrana: kayma ve imleç merceği.
    vec2 q = p - DRIFT * uTime;
    vec2 x = q;
    for (int i = 0; i < 6; i++) x = q + lens(x);

    float envelope = smoothstep(0.0, 0.8, since - aTail * TAIL) * (1.0 - smoothstep(life - 1.2, life, since));
    // Çizgiden kopan ya da tepe noktasında dönüp duran parçacık gizlenir.
    float onLine = (1.0 - smoothstep(0.1, 0.3, abs(off))) * smoothstep(3.0, 8.0, flattest);
    vAlpha = envelope * onLine * pow(1.0 - aTail, 1.6) * mix(0.12, 1.0, quiet(x));
    vHead = 1.0 - smoothstep(0.0, 0.25, aTail);
    gl_Position = vec4(x / uView, 0.0, 1.0);
    // Baş noktası, çevresindeki ışımaya yer açmak için büyük çizilir.
    vGlow = step(aTail, 0.001);
    gl_PointSize = mix(mix(2.2, 5.2, pow(1.0 - aTail, 2.0)), 24.0, vGlow) * uDpr;
  }
`

export const particleFragment = /* glsl */ `
  varying float vAlpha;
  varying float vHead;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (vGlow > 0.5) {
      float core = 1.0 - smoothstep(0.14, 0.26, d);
      float halo = pow(max(1.0 - d, 0.0), 2.0) * 0.6;
      gl_FragColor = vec4(mix(vec3(0.25, 0.55, 1.0), vec3(1.0), core), max(core, halo) * vAlpha);
      return;
    }
    float a = (1.0 - smoothstep(0.55, 1.0, d)) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(mix(vec3(0.36, 0.64, 1.0), vec3(1.0), vHead), a);
  }
`
