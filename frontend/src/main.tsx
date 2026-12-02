import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Agentation feedback toolbar, dev only. import.meta.env.DEV is replaced at
// build time, so production bundles (the Vercel site) never include it.
// Manual copy/paste mode: no endpoint, so annotations stay in this browser.
const Agentation = import.meta.env.DEV
  ? lazy(() => import('agentation').then((m) => ({ default: m.Agentation })))
  : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {Agentation ? (
      <Suspense fallback={null}>
        <Agentation />
      </Suspense>
    ) : null}
  </StrictMode>,
)
