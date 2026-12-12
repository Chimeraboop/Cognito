import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/opsz.css'
import './index.css'
import App from './App.tsx'

// App de bureau : les liens externes s'ouvrent dans le navigateur du système, pas dans la fenêtre de l'app.
if ('__TAURI_INTERNALS__' in window) {
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('a')
    if (a?.target !== '_blank' || !a.href.startsWith('http')) return
    e.preventDefault()
    import('@tauri-apps/plugin-opener').then((o) => o.openUrl(a.href))
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
