import { useState } from 'react'
import { Loader2, Plus, Trash2, X } from 'lucide-react'
import type { Imposto, Insumo, PedidoCompraWithItens } from '@shared/types'
import { formatCHF } from '@shared/format'
import { UNIDADE_LABEL } from '@shared/unidadeLabel'
import { formatQuantidade } from '@shared/formatQuantidade'
import { impostoEmbutidoUnitario, valorUnitarioComImposto } from '../estoqueCalc'
import type { PedidoCompraInput, PedidoCompraItemInput } from '../hooks/useComprasAdmin'
import '../compra-form.css'

interface Props {
  pedido: PedidoCompraWithItens | null
  insumos: Insumo[]
  impostos: Imposto[]
  saldoPorInsumo: Record<string, number>
  onClose: () => void
  onSave: (input: PedidoCompraInput, itens: PedidoCompraItemInput[]) => Promise<void>
}

/**
 * Cadastro de compra, só com o necessário: os itens (insumo, quantidade e
 * preço) e uma observação opcional. Sem fornecedor e sem status: ao salvar,
 * a compra já nasce recebida e dá entrada no estoque na hora.
 */
export default function CompraFormModal({ pedido, insumos, impostos, saldoPorInsumo, onClose, onSave }: Props) {
  const [observacoes, setObservacoes] = useState(pedido?.observacoes ?? '')
  const [itens, setItens] = useState<PedidoCompraItemInput[]>(
    pedido?.itens.map((it) => ({ insumo_id: it.insumo_id, quantidade: it.quantidade, valor_unitario: it.valor_unitario })) ??
      [],
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function addRow() {
    const used = new Set(itens.map((r) => r.insumo_id))
    const next = insumos.find((i) => !used.has(i.id))
    if (!next) return
    setItens((prev) => [...prev, { insumo_id: next.id, quantidade: 0, valor_unitario: next.valor_unitario_padrao }])
  }

  function updateRow(idx: number, patch: Partial<PedidoCompraItemInput>) {
    setItens((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r
        // Trocar de insumo troca também o preço sugerido, a menos que a
        // pessoa já tenha digitado um valor manualmente nesta linha.
        if (patch.insumo_id && patch.insumo_id !== r.insumo_id && r.valor_unitario === insumos.find((x) => x.id === r.insumo_id)?.valor_unitario_padrao) {
          const novoInsumo = insumos.find((x) => x.id === patch.insumo_id)
          return { ...r, ...patch, valor_unitario: novoInsumo?.valor_unitario_padrao ?? null }
        }
        return { ...r, ...patch }
      }),
    )
  }

  function removeRow(idx: number) {
    setItens((prev) => prev.filter((_, i) => i !== idx))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (itens.length === 0) {
      setError('Adicione pelo menos um item à compra.')
      return
    }
    if (itens.some((r) => !r.insumo_id || !(r.quantidade > 0))) {
      setError('Toda linha precisa de um insumo e uma quantidade maior que zero.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSave({ observacoes: observacoes.trim() || null }, itens)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.')
      setSaving(false)
    }
  }

  const total = itens.reduce(
    (soma, r) => soma + valorUnitarioComImposto(r.valor_unitario ?? 0, r.insumo_id, impostos) * r.quantidade,
    0,
  )

  return (
    <div className="admin-modal-overlay" onClick={onClose}>
      <div className="admin-modal compra-form" onClick={(e) => e.stopPropagation()}>
        <header className="admin-modal__header">
          <h2>{pedido ? 'Editar compra' : 'Nova compra'}</h2>
          <button className="admin-modal__close" onClick={onClose} aria-label="Fechar">
            <X size={20} strokeWidth={2} />
          </button>
        </header>

        <form className="admin-form admin-form--scroll" onSubmit={handleSubmit}>
          <div className="cf-secao">
            <span className="cf-rotulo">Itens da compra</span>

            {insumos.length === 0 && (
              <p className="cf-vazio">Nenhum insumo cadastrado ainda. Cadastre em Estoque → Insumos.</p>
            )}

            {insumos.length > 0 && itens.length === 0 && (
              <p className="cf-vazio">Toque em “Adicionar item” para começar.</p>
            )}

            {itens.map((row, idx) => {
              const insumo = insumos.find((i) => i.id === row.insumo_id)
              const unidade = insumo ? UNIDADE_LABEL[insumo.unidade] : ''
              // O percentual já está embutido no valor digitado (só é separado, nunca somado
              // de novo); só o imposto fixo muda o custo total em relação ao que foi digitado.
              const impostoEmbutido = row.valor_unitario ? impostoEmbutidoUnitario(row.valor_unitario, row.insumo_id, impostos) : 0
              const custoTotal = row.valor_unitario ? valorUnitarioComImposto(row.valor_unitario, row.insumo_id, impostos) : null
              const saldoAtual = saldoPorInsumo[row.insumo_id] ?? 0
              const saldoAposCompra = saldoAtual + (row.quantidade || 0)
              const subtotal = custoTotal != null ? custoTotal * (row.quantidade || 0) : 0
              return (
                <div key={idx} className="cf-item">
                  <div className="cf-item__topo">
                    <select
                      value={row.insumo_id}
                      onChange={(e) => updateRow(idx, { insumo_id: e.target.value })}
                      aria-label="Insumo"
                    >
                      {insumos.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.nome}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="cf-remover" onClick={() => removeRow(idx)} aria-label="Remover item">
                      <Trash2 size={16} strokeWidth={2} />
                    </button>
                  </div>

                  <div className="cf-item__campos">
                    <label className="cf-campo">
                      <span>Quantidade</span>
                      <div className="cf-entrada">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          inputMode="decimal"
                          value={row.quantidade || ''}
                          onChange={(e) => updateRow(idx, { quantidade: Number(e.target.value) })}
                          placeholder="0"
                        />
                        <em>{unidade}</em>
                      </div>
                    </label>
                    <label className="cf-campo">
                      <span>Preço por {unidade || 'unidade'}</span>
                      <div className="cf-entrada">
                        <em>CHF</em>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          inputMode="decimal"
                          value={row.valor_unitario ?? ''}
                          onChange={(e) =>
                            updateRow(idx, { valor_unitario: e.target.value === '' ? null : Number(e.target.value) })
                          }
                          placeholder="0,00"
                        />
                      </div>
                    </label>
                    <div className="cf-subtotal">
                      <span>Subtotal</span>
                      <strong>{subtotal > 0 ? formatCHF(subtotal) : '—'}</strong>
                    </div>
                  </div>

                  {impostoEmbutido > 0.005 && (
                    <p className="cf-dica">
                      Inclui {formatCHF(impostoEmbutido)}/un. de imposto
                      {custoTotal != null && row.valor_unitario != null && custoTotal !== row.valor_unitario
                        ? ` · custo real ${formatCHF(custoTotal)}/un. com a taxa adicional`
                        : ''}
                    </p>
                  )}
                  {insumo?.estoque_maximo != null && row.quantidade > 0 && (
                    <p className="cf-dica">
                      Estoque atual: {formatQuantidade(saldoAtual)} {unidade}. Com esta compra vai para{' '}
                      {formatQuantidade(saldoAposCompra)} / {formatQuantidade(insumo.estoque_maximo)} {unidade} (
                      {Math.min(100, Math.round((saldoAposCompra / insumo.estoque_maximo) * 100))}%
                      {saldoAposCompra > insumo.estoque_maximo ? ' — acima do máximo' : ''})
                    </p>
                  )}
                </div>
              )
            })}

            {insumos.length > itens.length && (
              <button type="button" className="cf-adicionar" onClick={addRow}>
                <Plus size={18} strokeWidth={2.25} />
                Adicionar item
              </button>
            )}

            {itens.some((r) => r.valor_unitario) && (
              <div className="cf-total">
                <span>Total da compra</span>
                <strong>{formatCHF(total)}</strong>
              </div>
            )}
          </div>

          <label className="cf-secao">
            <span className="cf-rotulo">Observação (opcional)</span>
            <textarea
              className="cf-texto"
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              rows={2}
              placeholder="Ex.: feira de sábado"
            />
          </label>

          {error && <p className="admin-form__error">{error}</p>}

          <div className="cf-acoes">
            <button type="button" className="cf-btn cf-btn--claro" onClick={onClose}>
              Cancelar
            </button>
            <button className="cf-btn cf-btn--principal" type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 size={18} className="admin-spin" /> Salvando…
                </>
              ) : (
                pedido ? 'Salvar compra' : 'Salvar e dar entrada'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
