// Yalnızca derlemede çalışır: vite.config.ts yazıları buradan alıp HTML'e yazar.
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import App from './App'
import type { PageId } from './Page'

export { LINKS, NAME } from './content'
export const markup = (page: string) => renderToString(createElement(App, { page: page as PageId }))
