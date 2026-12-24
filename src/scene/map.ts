import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Camera,
  LinearSRGBColorSpace,
  MathUtils,
  Mesh,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector4,
  WebGLRenderer,
} from 'three'
import { particleFragment, particleVertex, planeFragment, planeVertex } from './shaders'

const TAIL_POINTS = 28
const MAX_PIXELS = 5e6

function particles(count: number) {
  const n = count * TAIL_POINTS
  const id = new Float32Array(n)
  const tail = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    id[i] = Math.floor(i / TAIL_POINTS)
    tail[i] = (i % TAIL_POINTS) / (TAIL_POINTS - 1)
  }
  const g = new BufferGeometry()
  // Konumu gölgelendirici hesaplar; three nokta sayısını bu diziden okur.
  g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3))
  g.setAttribute('aId', new BufferAttribute(id, 1))
  g.setAttribute('aTail', new BufferAttribute(tail, 1))
  return g
}

/**
 * Canlı eş yükselti haritasını ve çizgilerinde akan parçacıkları `stage` içine kurar.
 * `words` haritanın sakin kalacağı yazı bölgesidir. Dönen işlev haritayı kaldırır.
 */
export default function startMap(stage: HTMLElement, words: HTMLElement) {
  const canvas = document.createElement('canvas')
  canvas.className = 'map'
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
  renderer.outputColorSpace = LinearSRGBColorSpace
  stage.append(canvas)

  const uniforms = {
    uTime: { value: 40 },
    uDpr: { value: 1 },
    uView: { value: new Vector2(1, 1) },
    uPointer: { value: new Vector2(9, 9) },
    uLens: { value: 0 },
    uQuiet: { value: new Vector4(0, 0, 0, 0) },
  }
  const shared = { uniforms, depthTest: false, depthWrite: false }
  const lines = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ ...shared, vertexShader: planeVertex, fragmentShader: planeFragment }))
  const dots = new Points(
    new BufferGeometry(),
    new ShaderMaterial({ ...shared, vertexShader: particleVertex, fragmentShader: particleFragment, transparent: true, blending: AdditiveBlending }),
  )
  lines.frustumCulled = dots.frustumCulled = false
  dots.renderOrder = 1
  const scene = new Scene()
  scene.add(lines, dots)
  const camera = new Camera()

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const life = new AbortController()
  const { signal } = life
  const size = { width: 1, height: 1 }
  const goal = { x: 0, y: 0, lens: 0 }
  let ready = false
  let count = 0
  let last = 0

  const draw = () => renderer.render(scene, camera)
  /** Hareketsiz modda yalnızca bir şey değişince çizilir; diğerinde sıradaki kare zaten çizer. */
  const refresh = () => void (ready && reducedMotion.matches && draw())

  // Yazının ekrandaki yeri değişince arkasındaki sakin bölge de taşınır.
  const place = () => {
    const r = words.getBoundingClientRect()
    const k = 2 / size.height
    uniforms.uQuiet.value.set((r.left + r.width / 2 - size.width / 2) * k, (size.height / 2 - r.top - r.height / 2) * k, (r.width / 2) * k, (r.height / 2) * k)
    refresh()
  }

  const resize = () => {
    size.width = stage.clientWidth || 1
    size.height = stage.clientHeight || 1
    // 4K ekranda çizilen piksel sayısı sınırlanır.
    const dpr = Math.min(window.devicePixelRatio, 2, Math.sqrt(MAX_PIXELS / (screen.width * screen.height)))
    renderer.setPixelRatio(dpr)
    renderer.setSize(size.width, size.height, false)
    uniforms.uDpr.value = dpr
    uniforms.uView.value.set(size.width / size.height, 1)
    const wanted = Math.round(MathUtils.clamp((size.width * size.height) / 3600, 110, 370))
    if (wanted !== count) {
      count = wanted
      dots.geometry.dispose()
      dots.geometry = particles(count)
    }
    place()
    // Boyut değişince tuval silinir; boş kare görünmesin diye hemen çizilir.
    if (ready) draw()
  }

  // Pencere başka monitöre taşınınca ya da yakınlaştırınca çözünürlük yeniden hesaplanır.
  const watchRatio = () => {
    const query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    const changed = () => {
      resize()
      watchRatio()
    }
    query.addEventListener('change', changed, { once: true, signal })
  }

  const tick = (now: number) => {
    const step = Math.min((now - last) / 1000, 0.05) // sekme arkadan dönünce sıçramasın
    last = now
    uniforms.uTime.value += step
    const { uLens, uPointer } = uniforms
    // Mercek kapalıyken imleç yeni yere atlar, açıkken kayarak gelir.
    if (uLens.value < 0.01) uPointer.value.set(goal.x, goal.y)
    uPointer.value.x = MathUtils.damp(uPointer.value.x, goal.x, 7, step)
    uPointer.value.y = MathUtils.damp(uPointer.value.y, goal.y, 7, step)
    uLens.value = MathUtils.damp(uLens.value, goal.lens, 3.5, step)
    draw()
  }

  const run = () => {
    last = performance.now()
    renderer.setAnimationLoop(reducedMotion.matches ? null : tick)
    draw()
  }

  const move = (e: PointerEvent) => {
    const k = 2 / size.height
    goal.x = (e.clientX - size.width / 2) * k
    goal.y = (size.height / 2 - e.clientY) * k
    goal.lens = 0.62
  }
  const leave = () => void (goal.lens = 0)
  const up = (e: PointerEvent) => void (e.pointerType !== 'mouse' && leave())
  window.addEventListener('pointermove', move, { passive: true, signal })
  window.addEventListener('pointerdown', move, { passive: true, signal })
  window.addEventListener('pointerup', up, { signal })
  window.addEventListener('pointercancel', leave, { signal })
  document.documentElement.addEventListener('pointerleave', leave, { signal })
  window.addEventListener('scroll', place, { passive: true, signal })
  reducedMotion.addEventListener('change', () => ready && run(), { signal })
  // Tarayıcı ekran kartı bağlamını geri verince hareketsiz modda da yeniden çizilir.
  canvas.addEventListener('webglcontextrestored', refresh, { signal })

  resize()
  watchRatio()
  const stageSeen = new ResizeObserver(resize)
  const wordsSeen = new ResizeObserver(place)
  stageSeen.observe(stage)
  wordsSeen.observe(words)

  // Gölgelendiriciler arka planda derlenir; ilk kare hazır olunca çizilir, sayfa beklemez.
  const show = () => {
    if (signal.aborted) return
    ready = true
    run()
    canvas.classList.add('ready')
  }
  renderer.compileAsync(scene, camera).then(show, show)

  return () => {
    life.abort()
    renderer.setAnimationLoop(null)
    stageSeen.disconnect()
    wordsSeen.disconnect()
    for (const part of [lines, dots]) {
      part.geometry.dispose()
      part.material.dispose()
    }
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
}
