import type { Ref } from 'react'
import { INTRO, LINKS, NAME, type LinkItem } from './content'
import { ICONS } from './icons'

const HOME: LinkItem[] = [{ icon: 'home', label: 'Ana sayfa', note: '', url: '/' }]

// Anahtarlar, HTML dosyalarındaki data-page değerleridir.
export const PAGES = {
  home: { title: NAME, intro: INTRO, links: LINKS },
  404: { title: '404', intro: 'Bu sayfa yok\nya da başka bir yere taşınmış.', links: HOME },
  403: { title: '403', intro: 'Bu sayfayı görme iznin yok.', links: HOME },
}
export type PageId = keyof typeof PAGES

/** Sayfanın yazı ve düğmeleri. Derlemede HTML'e de yazılır; site JavaScript olmadan da okunur. */
export default function Page({ id, wordsRef }: { id: PageId; wordsRef?: Ref<HTMLDivElement> }) {
  const { title, intro, links } = PAGES[id]
  return (
    <main>
      <div ref={wordsRef} className="words">
        <h1>{title}</h1>
        <p>{intro}</p>
      </div>
      <nav aria-label="Bağlantılar">
        {/* Google arama özetine bağlantı listesi yerine açıklama metnini alsın. */}
        <div data-nosnippet="">
          <ul>
            {links.map(({ icon, label, note, url }) => (
              <li key={label}>
                <a className="row" href={url} {...(url.startsWith('http') && { target: '_blank', rel: 'me noopener noreferrer' })}>
                  <span>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d={ICONS[icon]} />
                    </svg>
                    {label}
                  </span>{' '}
                  {note && <span>{note}</span>}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </main>
  )
}
