import { defineConfig, runnerImport, type HtmlTagDescriptor, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Paylaşım görseli, canonical ve sitemap tam adres ister. Vercel üretim adresini
// derlemede verir; alan adı bağlandıktan sonraki ilk derlemede o adrese döner.
const host = process.env.SITE_URL ?? process.env.VERCEL_PROJECT_PRODUCTION_URL
type Prerender = typeof import('./src/prerender')
const site = host && new URL(host.startsWith('http') ? host : `https://${host}`).origin

function homeTags({ NAME, LINKS }: Prerender): HtmlTagDescriptor[] {
  const person = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    mainEntity: {
      '@type': 'Person',
      name: NAME,
      ...(site && { url: `${site}/` }),
      sameAs: LINKS.map((l) => l.url).filter((url) => url.startsWith('http')),
    },
  }
  const tags: HtmlTagDescriptor[] = [
    { tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify(person).replaceAll('<', '\\u003c'), injectTo: 'head' },
  ]
  if (site)
    tags.push(
      { tag: 'link', attrs: { rel: 'canonical', href: `${site}/` }, injectTo: 'head' },
      { tag: 'meta', attrs: { property: 'og:url', content: `${site}/` }, injectTo: 'head' },
      { tag: 'meta', attrs: { property: 'og:image', content: `${site}/og.jpg` }, injectTo: 'head' },
      { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' }, injectTo: 'head' },
      { tag: 'meta', attrs: { property: 'og:image:height', content: '630' }, injectTo: 'head' },
      { tag: 'meta', attrs: { property: 'og:image:alt', content: `${NAME} bağlantı sayfası` }, injectTo: 'head' },
    )
  return tags
}

/** Yazıları HTML'e, adres isteyen etiketleri ana sayfaya, robots.txt ve sitemap.xml'i çıktıya yazar. */
function publish(): Plugin {
  return {
    name: 'publish',
    async transformIndexHtml(html, { bundle }) {
      const { module } = await runnerImport<Prerender>('/src/prerender.ts')
      const [slot, id] = html.match(/<div id="root" data-page="(\w+)"><\/div>/) ?? []
      if (!slot) throw new Error('HTML dosyasında data-page taşıyan #root bulunamadı')
      const filled = slot.replace('></', `>${module.markup(id)}</`)
      const tags = id === 'home' ? homeTags(module) : []
      if (bundle) {
        // Arka plan dosyası ana dosyayı beklemeden, sayfayla birlikte inmeye başlar.
        const map = Object.values(bundle).find((f) => f.type === 'chunk' && f.facadeModuleId?.endsWith('/src/scene/map.ts'))
        if (!map) throw new Error('Arka plan dosyası derleme çıktısında bulunamadı')
        tags.push({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${map.fileName}` }, injectTo: 'head' })
      }
      return { html: html.replace(slot, () => filled), tags }
    },
    generateBundle() {
      const robots = ['User-agent: *', 'Allow: /', ...(site ? ['', `Sitemap: ${site}/sitemap.xml`] : []), '']
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots.join('\n') })
      if (!site) {
        this.warn('Site adresi bilinmiyor: canonical, paylaşım görseli etiketi ve sitemap.xml yazılmadı. SITE_URL ver.')
        return
      }
      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${site}/</loc></url>
</urlset>
`
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap })
    },
  }
}

export default defineConfig({
  appType: 'mpa', // bilinmeyen adresler ana sayfayı değil 404 döndürür
  plugins: [react(), publish()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1000,
    rollupOptions: { input: ['index.html', '404.html', '403.html'] },
  },
})
