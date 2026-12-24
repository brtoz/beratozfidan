import { StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css'
import './styles.css'
import App from './App'
import type { PageId } from './Page'

const root = document.getElementById('root')!

// Yazılar HTML'de hazır gelir; React onları silmeden devralır.
hydrateRoot(
  root,
  <StrictMode>
    <App page={root.dataset.page as PageId} />
  </StrictMode>,
)
