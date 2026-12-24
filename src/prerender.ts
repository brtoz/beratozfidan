// Yalnızca derlemede çalışır: vite.config.ts yazıları buradan alıp HTML'e yazar.
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import Page, { type PageId } from './Page'

export { LINKS, NAME } from './content'
export const markup = (id: string) => renderToString(createElement(Page, { id: id as PageId }))
