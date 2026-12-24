import { useEffect, useRef } from 'react'
import Page, { type PageId } from './Page'

const load = () => import('./scene/map')

// Zayıf bağlantıda dosya yarıda kalabilir; vazgeçmeden önce üç kez daha denenir.
async function loadMap(waits = [300, 1000, 3000]): ReturnType<typeof load> {
  try {
    return await load()
  } catch (error) {
    const [wait, ...rest] = waits
    if (wait === undefined) throw error
    await new Promise((done) => setTimeout(done, wait))
    return loadMap(rest)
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
  const stage = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!hasWebGL()) return
    let gone = false
    let stop: (() => void) | undefined
    loadMap()
      .then(({ default: startMap }) => {
        if (!gone && stage.current && words.current) stop = startMap(stage.current, words.current)
      })
      // Arka plan açılamazsa sayfa düz siyah zeminde çalışır.
      .catch((error) => console.warn('Arka plan açılamadı', error))
    return () => {
      gone = true
      stop?.()
    }
  }, [])

  return (
    <>
      <div ref={stage} className="stage" aria-hidden="true" />
      <Page id={page} wordsRef={words} />
    </>
  )
}
