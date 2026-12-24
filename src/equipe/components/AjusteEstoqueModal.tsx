import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { Insumo } from '@shared/types'
import { UNIDADE_LABEL } from '@shared/unidadeLabel'
import { formatQuantidade } from '@shared/formatQuantidade'
import '../compra-form.css'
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

  const insumo = ativos[0]
  const atual = insumo ? (saldoPorInsumo[insumo.id] ?? 0) : 0
  const un = insumo ? UNIDADE_LABEL[insumo.unidade] : ''
  const txt = insumo ? (valores[insumo.id] ?? '') : ''
  const n = txt === '' ? null : lerNumero(txt)
  const dif = n != null ? Math.round((n - atual) * 1000) / 1000 : null

  return (
    <div className="admin-modal-overlay" onClick={onClose}>
      <div className="admin-modal compra-form ajuste-modal" onClick={(e) => e.stopPropagation()}>
        <header className="admin-modal__header">
          <h2>Atualizar estoque</h2>
          <button className="admin-modal__close" onClick={onClose} aria-label="Fechar">
            <X size={20} strokeWidth={2} />
          </button>
        </header>

        <form className="admin-form" onSubmit={salvar}>
          {insumo && (
            <>
              <div className="aj-insumo">
                <b>{insumo.nome}</b>
                <span>
                  No sistema: <strong>{formatQuantidade(atual)} {un}</strong>
                </span>
              </div>

              <label className="cf-secao">
                <span className="cf-rotulo">Quanto você tem agora</span>
                <span className="aj-campo">
                  <input
                    ref={foco}
                    type="text"
                    inputMode="decimal"
                    placeholder={formatQuantidade(atual)}
                    value={txt}
                    onChange={(e) => setValores({ ...valores, [insumo.id]: e.target.value })}
                    aria-label={`Quanto tem de ${insumo.nome}`}
                  />
                  <em>{un}</em>
                </span>
              </label>

              <div className={`aj-dif${dif ? (dif > 0 ? ' mais' : ' menos') : ''}`} aria-live="polite">
                <span>{dif ? 'Será lançado um ajuste de' : 'Digite o valor para ver a diferença'}</span>
                {dif ? (
                  <strong>
                    {dif > 0 ? '+' : ''}
                    {formatQuantidade(dif)} {un}
                  </strong>
                ) : null}
              </div>
              <p className="aj-nota">A diferença fica registrada nas movimentações, e você pode apagá-la se errar.</p>
            </>
          )}

          {erro && <p className="equipe-app__error" role="alert">{erro}</p>}
          <div className="cf-acoes">
            <button type="button" className="cf-btn cf-btn--claro" onClick={onClose}>Cancelar</button>
            <button type="submit" className="cf-btn cf-btn--principal" disabled={salvando || !dif}>
              {salvando ? 'Salvando…' : 'Salvar ajuste'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
