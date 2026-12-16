import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, X } from 'lucide-react'
import { instalarApp, jaInstalado, passosManuais } from '../instalacao'

/** Link discreto para instalar o painel; some quando já está rodando como app. */
export default function InstallApp({ className }: { className: string }) {
  const [ajuda, setAjuda] = useState(false)
  if (jaInstalado()) return null

  return (
    <>
      <button
        type="button"
        className={className}
        title="Baixar o app"
        aria-label="Baixar o app"
        onClick={async () => {
          if (!(await instalarApp())) setAjuda(true)
        }}
      >
        <i className="install-icon" aria-hidden>
          <Download size={16} strokeWidth={2.25} />
        </i>
        <span className="install-text">
          <strong>Baixar o app</strong>
          <small>Instalar neste aparelho</small>
        </span>
      </button>
      {/* no <body>: dentro do menu ou do cabeçalho a janela ficaria por baixo de outras camadas */}
      {ajuda && createPortal(
        <div className="admin-modal-overlay" onClick={() => setAjuda(false)}>
          <div className="admin-modal admin-modal--sm" role="dialog" aria-label="Baixar o app" onClick={(e) => e.stopPropagation()}>
            <header className="admin-modal__header">
              <h2>Baixar o app</h2>
              <button type="button" className="admin-modal__close" onClick={() => setAjuda(false)} aria-label="Fechar">
                <X size={18} aria-hidden />
              </button>
            </header>
            <p className="install-help">{passosManuais()}</p>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
