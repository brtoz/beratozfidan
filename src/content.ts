import type { ICONS } from './icons'

// Sitede değiştirmek isteyeceğin her şey bu dosyada.

export const NAME = 'Berat Özfidan'

// \n satırı böler.
export const INTRO = 'Yazılımla uğraşıyorum:\nweb, mobil, oyun ve gömülü sistemler.'

// `note` satırın sağında görünen kısa metin (kullanıcı adı, adres).
// `icon` src/icons.ts içindeki logolardan biri.
export type LinkItem = { icon: keyof typeof ICONS; label: string; note: string; url: string }
export const LINKS: LinkItem[] = [
  { icon: 'github', label: 'GitHub', note: 'brtoz', url: 'https://github.com/brtoz' },
  { icon: 'linkedin', label: 'LinkedIn', note: 'brtoz', url: 'https://www.linkedin.com/in/brtoz' },
  { icon: 'steam', label: 'Steam', note: 'brtoz', url: 'https://steamcommunity.com/id/brtoz' },
  { icon: 'mail', label: 'E-posta', note: 'contact@beratozfidan.com', url: 'mailto:contact@beratozfidan.com' },
]
