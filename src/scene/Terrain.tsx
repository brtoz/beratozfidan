import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, MathUtils, ShaderMaterial, Vector2, Vector4 } from 'three'
import { particleFragment, particleVertex, planeFragment, planeVertex } from './shaders'

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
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

function Map({ quiet, still, onReady }: { quiet: RefObject<HTMLElement | null>; still: boolean; onReady: () => void }) {
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const invalidate = useThree((s) => s.invalidate)
  const canvas = useThree((s) => s.gl.domElement)
  const target = useRef({ x: 0, y: 0, lens: 0 })
  const time = useRef(40)
  const geometry = useMemo(() => particles(Math.round(MathUtils.clamp((size.width * size.height) / 3600, 110, 370))), [size.width, size.height])
  const uniforms = useMemo(
    () => ({
      uTime: { value: 40 },
      uDpr: { value: 1 },
      uView: { value: new Vector2(1, 1) },
      uPointer: { value: new Vector2(9, 9) },
      uLens: { value: 0 },
      uQuiet: { value: new Vector4(0, 0, 0, 0) },
    }),
    [],
  )

  // Malzemeler elle kurulur: R3F, `uniforms` özelliğini kopyaladığı için zaman güncellenmezdi.
  const [lines, dots] = useMemo(() => {
    const shared = { uniforms, depthTest: false, depthWrite: false }
    return [
      new ShaderMaterial({ ...shared, vertexShader: planeVertex, fragmentShader: planeFragment }),
      new ShaderMaterial({ ...shared, vertexShader: particleVertex, fragmentShader: particleFragment, transparent: true, blending: AdditiveBlending }),
    ]
  }, [uniforms])

  useEffect(() => () => geometry.dispose(), [geometry])

  // Gölgelendiriciler arka planda derlenir; ilk kare hazır olunca çizilir, sayfa beklemez.
  const get = useThree((s) => s.get)
  useEffect(() => {
    let mounted = true
    const { gl, scene, camera } = get()
    const done = () => void (mounted && onReady())
    gl.compileAsync(scene, camera).then(done, done)
    return () => void (mounted = false)
  }, [get, onReady])

  // Yazının ekrandaki yeri değişince arkasındaki sakin bölge de taşınır.
  useEffect(() => {
    const place = () => {
      const el = quiet.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const k = 2 / size.height
      uniforms.uQuiet.value.set((r.left + r.width / 2 - size.width / 2) * k, (size.height / 2 - r.top - r.height / 2) * k, (r.width / 2) * k, (r.height / 2) * k)
      uniforms.uView.value.set(size.width / size.height, 1)
      uniforms.uDpr.value = dpr
      invalidate()
    }
    place()
    const seen = new ResizeObserver(place)
    if (quiet.current) seen.observe(quiet.current)
    window.addEventListener('scroll', place, { passive: true })
    return () => {
      seen.disconnect()
      window.removeEventListener('scroll', place)
    }
  }, [quiet, size, dpr, uniforms, invalidate])

  // Tarayıcı ekran kartı bağlamını geri verince hareketsiz modda da yeniden çizilir.
  useEffect(() => {
    const redraw = () => invalidate()
    canvas.addEventListener('webglcontextrestored', redraw)
    return () => canvas.removeEventListener('webglcontextrestored', redraw)
  }, [canvas, invalidate])

  useEffect(() => {
    if (still) return
    const move = (e: PointerEvent) => {
      const k = 2 / size.height
      target.current = { x: (e.clientX - size.width / 2) * k, y: (size.height / 2 - e.clientY) * k, lens: 0.62 }
    }
    const leave = () => void (target.current.lens = 0)
    const up = (e: PointerEvent) => void (e.pointerType !== 'mouse' && leave())
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', move, { passive: true })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', leave)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', leave)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [size, still])

  useFrame((_, delta) => {
    if (still) return
    const step = Math.min(delta, 0.05) // sekme arkadan dönünce sıçramasın
    time.current += step
    uniforms.uTime.value = time.current
    const { uLens, uPointer } = uniforms
    const goal = target.current
    // Mercek kapalıyken imleç yeni yere atlar, açıkken kayarak gelir.
    if (uLens.value < 0.01) uPointer.value.set(goal.x, goal.y)
    uPointer.value.x = MathUtils.damp(uPointer.value.x, goal.x, 7, step)
    uPointer.value.y = MathUtils.damp(uPointer.value.y, goal.y, 7, step)
    uLens.value = MathUtils.damp(uLens.value, goal.lens, 3.5, step)
  })

  return (
    <>
      <mesh material={lines} frustumCulled={false}>
        <planeGeometry args={[2, 2]} />
      </mesh>
      <points geometry={geometry} material={dots} frustumCulled={false} renderOrder={1} />
    </>
  )
}

/** Canlı eş yükselti haritası ve çizgilerinde akan parçacıklar. */
export default function Terrain({ quiet }: { quiet: RefObject<HTMLElement | null> }) {
  const [still, setStill] = useState(reducedMotion.matches)
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])
  useEffect(() => {
    const sync = () => setStill(reducedMotion.matches)
    reducedMotion.addEventListener('change', sync)
    return () => reducedMotion.removeEventListener('change', sync)
  }, [])
  // Pencere başka monitöre taşınınca ya da yakınlaştırınca çözünürlük yeniden hesaplanır.
  const [ratio, setRatio] = useState(window.devicePixelRatio)
  useEffect(() => {
    const query = window.matchMedia(`(resolution: ${ratio}dppx)`)
    const sync = () => setRatio(window.devicePixelRatio)
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [ratio])
  // 4K ekranda çizilen piksel sayısı sınırlanır.
  const dpr = Math.min(ratio, 2, Math.sqrt(MAX_PIXELS / (screen.width * screen.height)))
  return (
    <Canvas flat linear dpr={dpr} className={ready ? 'map ready' : 'map'} frameloop={!ready ? 'never' : still ? 'demand' : 'always'} gl={{ antialias: false, alpha: false }}>
      <Map quiet={quiet} still={still} onReady={onReady} />
    </Canvas>
  )
}
