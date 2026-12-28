import { defineConfig, runnerImport, type HtmlTagDescriptor, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

// Paylaşım görseli, canonical ve sitemap tam adres ister. Vercel üretim adresini
// derlemede verir; alan adı bağlandıktan sonraki ilk derlemede o adrese döner.
const host = process.env.SITE_URL ?? process.env.VERCEL_PROJECT_PRODUCTION_URL
type Prerender = typeof import('./src/prerender')
const site = host && new URL(host.startsWith('http') ? host : `https://${host}`).origin

// Ana dosya ya da stil dosyası yolda koparsa sayfa onu üç kez daha ister.
// HTML'in içinde durur; vercel.json'daki güvenlik kuralı bu kodu özetinden (sha256) tanır.
const RETRY = `(()=>{const n={};addEventListener('error',({target:t})=>{const k=t.src?'src':'href',u=t[k]?.split('?')[0];if(!u||t.tagName!='SCRIPT'&&t.rel!='stylesheet'||(n[u]=(n[u]||0)+1)>3)return;setTimeout(()=>{const c=document.createElement(t.tagName);for(const a of t.attributes)c.setAttribute(a.name,a.value);c[k]=u+'?'+n[u];t.replaceWith(c)},300*n[u]**2)},true)})()`
const retryHash = `'sha256-${createHash('sha256').update(RETRY).digest('base64')}'`

function homeTags({ NAME, LINKS }: Prerender): HtmlTagDescriptor[] {
  const url = site && { url: `${site}/` }
  // Google site adını WebSite, kişi bilgisini ProfilePage kaydından okur.
  const about = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', name: NAME, ...url, inLanguage: 'tr' },
      {
        '@type': 'ProfilePage',
        ...url,
        mainEntity: { '@type': 'Person', name: NAME, ...url, sameAs: LINKS.map((l) => l.url).filter((link) => link.startsWith('http')) },
      },
    ],
  }
  const tags: HtmlTagDescriptor[] = [
    { tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify(about).replaceAll('<', '\\u003c'), injectTo: 'head' },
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

/** Hosting'deki Apache için .htaccess. Güvenlik başlıkları tek yerde, vercel.json'da durur. */
function htaccess() {
  const { headers }: { headers: { source: string; headers: { key: string; value: string }[] }[] } = JSON.parse(readFileSync('vercel.json', 'utf8'))
  const security = headers.find((rule) => rule.source === '/(.*)')!.headers.map((h) => `Header always set ${h.key} "${h.value}"`)
  return readFileSync('sunucu/htaccess', 'utf8').replace('# {{guvenlik}}', () => security.join('\n  '))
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
        if (!readFileSync('vercel.json', 'utf8').includes(retryHash)) throw new Error(`vercel.json script-src içinde ${retryHash} olmalı`)
        tags.push({ tag: 'script', children: RETRY, injectTo: 'head-prepend' })
        tags.push({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${map.fileName}` }, injectTo: 'head' })
      }
      return { html: html.replace(slot, () => filled), tags }
    },
    generateBundle() {
      const robots = ['User-agent: *', 'Allow: /', ...(site ? ['', `Sitemap: ${site}/sitemap.xml`] : []), '']
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots.join('\n') })
      if (!process.env.VERCEL) this.emitFile({ type: 'asset', fileName: '.htaccess', source: htaccess() })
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
