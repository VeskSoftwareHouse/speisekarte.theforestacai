import { useState } from 'react'
import { X, Check } from 'lucide-react'
import { ICON_LIBRARY, iconFor } from '../../mesa/categoryIcons'
import type { Category } from '@shared/types'
import { translationsFor } from '../autoTranslate'
import type { CategoryInput } from '../hooks/useMenuAdmin'

interface Props {
  category: Category | null
  accessToken: string
  onClose: () => void
  onSave: (input: CategoryInput) => Promise<void>
}

export default function CategoryFormModal({ category, accessToken, onClose, onSave }: Props) {
  const [nome, setNome] = useState(category?.nome ?? '')
  const [ordem, setOrdem] = useState(category?.ordem ?? 0)
  const [oculta, setOculta] = useState(category?.oculta ?? false)
  // Sem escolha ('' ), a categoria segue com o ícone padrão pelo nome.
  const [icone, setIcone] = useState(category?.icone ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    setSaving(true)
    setError(null)
    try {
      const { nome_i18n } = await translationsFor({ nome }, category, accessToken)
      const mudouOculta = oculta !== (category?.oculta ?? false)
      const mudouIcone = icone !== (category?.icone ?? '')
      await onSave({
        nome: nome.trim(),
        nome_i18n,
        ordem,
        ...(mudouOculta ? { oculta } : {}),
        ...(mudouIcone ? { icone: icone || null } : {}),
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.')
      setSaving(false)
    }
  }

  return (
    <div className="admin-modal-overlay" onClick={onClose}>
      <div className="admin-modal admin-modal--sm" onClick={(e) => e.stopPropagation()}>
        <header className="admin-modal__header">
          <h2>{category ? 'Editar categoria' : 'Nova categoria'}</h2>
          <button className="admin-modal__close" onClick={onClose} aria-label="Fechar">
            <X size={20} strokeWidth={2} />
          </button>
        </header>

        <form className="admin-form" onSubmit={handleSubmit}>
          <label className="admin-form__field">
            <span>Nome (alemão)</span>
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Bebidas" required />
          </label>

          <p className="admin-form__hint">
            As traduções do nome são geradas automaticamente ao salvar.
          </p>

          <label className="admin-form__field admin-form__field--sm">
            <span>Ordem de exibição</span>
            <input
              type="number"
              value={ordem}
              onChange={(e) => setOrdem(Number(e.target.value))}
              min={0}
            />
          </label>

          <div className="admin-form__field">
            <span>Ícone no cardápio</span>
            <div className="admin-icon-picker" role="radiogroup" aria-label="Ícone da categoria">
              <button
                type="button"
                role="radio"
                aria-checked={icone === ''}
                className={`admin-icon-picker__item ${icone === '' ? 'admin-icon-picker__item--on' : ''}`}
                onClick={() => setIcone('')}
                title="Padrão (pelo nome da categoria)"
              >
                {(() => {
                  const Padrao = iconFor(nome, null)
                  return <Padrao size={22} strokeWidth={2} />
                })()}
                <small>Padrão</small>
              </button>
              {ICON_LIBRARY.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={icone === key}
                  className={`admin-icon-picker__item ${icone === key ? 'admin-icon-picker__item--on' : ''}`}
                  onClick={() => setIcone(key)}
                  title={label}
                >
                  <Icon size={22} strokeWidth={2} />
                  <small>{label}</small>
                  {icone === key && <Check className="admin-icon-picker__check" size={12} strokeWidth={3} />}
                </button>
              ))}
            </div>
          </div>

          <label className="admin-form__checkbox">
            <input type="checkbox" checked={oculta} onChange={(e) => setOculta(e.target.checked)} />
            <span>Ocultar no cardápio (a categoria e os produtos dela somem para os clientes; nada é apagado)</span>
          </label>

          {error && <p className="admin-form__error">{error}</p>}

          <button className="btn btn-primary btn-block" type="submit" disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar categoria'}
          </button>
        </form>
      </div>
    </div>
  )
}
