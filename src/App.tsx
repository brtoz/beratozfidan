import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import Page, { type PageId } from './Page'

// Zayıf bağlantıda dosya yarıda kalabilir; vazgeçmeden önce iki kez daha denenir.
async function loadTerrain(waits = [1000, 3000]): ReturnType<typeof load> {
  try {
    return await load()
  } catch (error) {
    const [wait, ...rest] = waits
    if (wait === undefined) throw error
    await new Promise((done) => setTimeout(done, wait))
    return loadTerrain(rest)
  }
}
const load = () => import('./scene/Terrain')
const Terrain = lazy(() => loadTerrain())

// Arka plan açılamazsa (eski cihaz, kapalı WebGL) sayfa düz siyah zeminde çalışır.
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

// Ekran kartı olmadan (yazılımla) çizilen WebGL sayfayı kilitler; o durumda arka plan açılmaz.
function hasWebGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
}

export default function App({ page }: { page: PageId }) {
  const [webgl, setWebgl] = useState(false)
  const words = useRef<HTMLDivElement>(null)
  // İlk çizim HTML ile aynı olmalı; arka plan ondan sonra eklenir.
  useEffect(() => setWebgl(hasWebGL()), [])

  return (
    <>
      {webgl && (
        <div className="stage" aria-hidden="true">
          <SceneBoundary>
            <Suspense fallback={null}>
              <Terrain quiet={words} />
            </Suspense>
          </SceneBoundary>
        </div>
      )}
      <Page id={page} wordsRef={words} />
    </>
  )
}
