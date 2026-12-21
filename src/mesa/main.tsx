import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { LanguageProvider } from './i18n/LanguageContext'
import '@shared/styles/base.css'
import '@shared/styles/logo-bird.css'
import './mesa.css'
import './vitrine.css'
import { applyTotemMode, showDiagnostics } from './totem'
import { announceTotem } from '@shared/totemPresence'

// Antes do primeiro render, para o layout já nascer na largura certa.
applyTotemMode()
announceTotem()
showDiagnostics()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </React.StrictMode>,
)

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      /* instalabilidade é best-effort neste protótipo */
    })
  })
}
