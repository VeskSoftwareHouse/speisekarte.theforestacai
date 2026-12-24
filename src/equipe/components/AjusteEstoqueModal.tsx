import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { Insumo } from '@shared/types'
import { UNIDADE_LABEL } from '@shared/unidadeLabel'
import { formatQuantidade } from '@shared/formatQuantidade'
import '../ajuste-estoque.css'

export interface AjusteEstoque {
  insumo_id: string
  /** Quanto o insumo tem de verdade agora, na unidade de controle. */
  novoSaldo: number
  saldoAnterior: number
}

interface Props {
  insumos: Insumo[]
  saldoPorInsumo: Record<string, number>
  /** Insumo do card que abriu o ajuste: só ele aparece. */
  focoId: string
  onClose: () => void
  onSave: (ajustes: AjusteEstoque[]) => Promise<void>
}

/** Aceita vírgula ou ponto como separador decimal. */
const lerNumero = (t: string) => {
  const n = parseFloat(t.replace(',', '.'))
  return isNaN(n) ? null : n
}

/**
 * Atualiza o estoque na mão: você informa quanto cada insumo tem de verdade e o
 * painel lança a diferença como um ajuste (fica no histórico de movimentações).
 */
export default function AjusteEstoqueModal({ insumos, saldoPorInsumo, focoId, onClose, onSave }: Props) {
  const [valores, setValores] = useState<Record<string, string>>({})
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const foco = useRef<HTMLInputElement>(null)

  useEffect(() => {
    foco.current?.focus()
    foco.current?.select()
  }, [])

  const ativos = insumos.filter((i) => i.id === focoId)
  const lista = ativos

  const mudancas: AjusteEstoque[] = []
  for (const i of ativos) {
    const n = valores[i.id] != null && valores[i.id] !== '' ? lerNumero(valores[i.id]) : null
    const atual = saldoPorInsumo[i.id] ?? 0
    if (n != null && n >= 0 && Math.abs(n - atual) >= 0.0005) mudancas.push({ insumo_id: i.id, novoSaldo: Math.round(n * 1000) / 1000, saldoAnterior: atual })
  }
  const invalido = ativos.some((i) => valores[i.id] != null && valores[i.id] !== '' && (lerNumero(valores[i.id]) == null || (lerNumero(valores[i.id]) ?? 0) < 0))

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (invalido) {
      setErro('Há um valor inválido. Use só números, sem negativo.')
      return
    }
    if (mudancas.length === 0) {
      onClose()
      return
    }
    setSalvando(true)
    setErro(null)
    try {
      await onSave(mudancas)
      onClose()
    } catch (err) {
      setErro('Não foi possível salvar: ' + (err instanceof Error ? err.message : 'erro'))
      setSalvando(false)
    }
  }

  return (
    <div className="admin-modal-overlay" onClick={onClose}>
      <div className="admin-modal admin-modal--sm" onClick={(e) => e.stopPropagation()}>
        <header className="admin-modal__header">
          <h2>Atualizar {ativos[0]?.nome ?? 'estoque'}</h2>
          <button className="admin-modal__close" onClick={onClose} aria-label="Fechar">
            <X size={20} strokeWidth={2} />
          </button>
        </header>

        <form className="admin-form ajuste" onSubmit={salvar}>
          <p className="admin-form__hint">Informe quanto você tem agora. A diferença para o sistema fica registrada nas movimentações.</p>

          <div className="ajuste__lista">
            {lista.map((i) => {
              const atual = saldoPorInsumo[i.id] ?? 0
              const txt = valores[i.id] ?? ''
              const n = txt === '' ? null : lerNumero(txt)
              const dif = n != null ? Math.round((n - atual) * 1000) / 1000 : null
              return (
                <div key={i.id} className={`ajuste__linha${dif ? ' mudou' : ''}`}>
                  <div className="ajuste__nome">
                    <b>{i.nome}</b>
                    <small>
                      Sistema: {formatQuantidade(atual)} {UNIDADE_LABEL[i.unidade]}
                    </small>
                  </div>
                  <label className="ajuste__campo">
                    <input
                      ref={foco}
                      type="text"
                      inputMode="decimal"
                      placeholder={formatQuantidade(atual)}
                      value={txt}
                      onChange={(e) => setValores({ ...valores, [i.id]: e.target.value })}
                      aria-label={`Quanto tem de ${i.nome}`}
                    />
                    <em>{UNIDADE_LABEL[i.unidade]}</em>
                  </label>
                  {dif ? <span className={`ajuste__dif ${dif > 0 ? 'mais' : 'menos'}`}>{dif > 0 ? '+' : ''}{formatQuantidade(dif)}</span> : <span />}
                </div>
              )
            })}
          </div>

          {erro && <p className="equipe-app__error" role="alert">{erro}</p>}
          <div className="admin-form__actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={salvando}>
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
