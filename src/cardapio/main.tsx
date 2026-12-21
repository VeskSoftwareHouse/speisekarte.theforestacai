import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { LanguageProvider } from '../mesa/i18n/LanguageContext'
import '@shared/styles/base.css'
import '@shared/styles/logo-bird.css'
import '../mesa/mesa.css'
import '../mesa/vitrine.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </React.StrictMode>,
)
