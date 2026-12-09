import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import './styles.css'
import { askPersistentStorage } from './lib/backup.js'
import { applySavedTheme } from './lib/theme.js'

applySavedTheme()

// Ask the browser, on every start, never to clear the herd book's storage.
askPersistentStorage().catch(() => {})

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)

// The picture store: keeps copies of game pictures only (see public/img-sw.js).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/img-sw.js').catch(() => {}))
}
