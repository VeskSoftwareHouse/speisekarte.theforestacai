import { SlidersHorizontal } from 'lucide-react'
import type { Imposto, Insumo, MovimentacaoEstoque, PedidoCompraWithItens, Perda } from '@shared/types'
import { MOTIVO_PERDA_LABEL, MOVIMENTACAO_TIPO_LABEL } from '@shared/types'
import { formatCHF } from '@shared/format'
import { UNIDADE_LABEL } from '@shared/unidadeLabel'
import { formatQuantidade } from '@shared/formatQuantidade'
import { valorUnitarioComImposto } from '../estoqueCalc'

const RECENTES_LIMIT = 8

/**
 * Verde (estoque cheio) → amarelo (metade) → vermelho (vazio), sempre a
 * partir das cores do tema (funciona em claro/escuro). `pct` já vem
 * limitado a [0, 100] por quem chama.
 */
function corDoNivel(pct: number): string {
  if (pct >= 50) {
    const t = ((pct - 50) / 50) * 100
    return `color-mix(in srgb, var(--color-success) ${t}%, var(--color-warning) ${100 - t}%)`
  }
  const t = (pct / 50) * 100
  return `color-mix(in srgb, var(--color-warning) ${t}%, var(--color-danger) ${100 - t}%)`
}

interface Props {
  insumos: Insumo[]
  saldoPorInsumo: Record<string, number>
  movimentos: MovimentacaoEstoque[]
  perdas: Perda[]
  pedidosCompra: PedidoCompraWithItens[]
  impostos: Imposto[]
  /** Abre o ajuste manual do estoque (opcionalmente já em um insumo). */
  onAjustar: (focoId: string | null) => void
}

/**
 * Painel de abertura do módulo de Estoque — não busca nada por conta
 * própria, só reorganiza o que os outros hooks (useEstoqueMovimentos,
 * usePerdasAdmin, useComprasAdmin) já carregam, num resumo rápido de ler.
 */
export default function VisaoGeralPanel({ insumos, saldoPorInsumo, movimentos, perdas, pedidosCompra, impostos, onAjustar }: Props) {
  const insumosBaixos = insumos.filter(
    (i) => i.ativo && i.estoque_minimo != null && (saldoPorInsumo[i.id] ?? 0) < i.estoque_minimo,
  )

  const inicioMes = new Date()
  inicioMes.setDate(1)
  inicioMes.setHours(0, 0, 0, 0)
  const totalComprasDoMes = pedidosCompra
    .filter((p) => p.status === 'recebido' && p.recebido_em && new Date(p.recebido_em) >= inicioMes)
    .reduce(
      (sum, p) =>
        sum +
        p.itens.reduce(
          (s, it) => s + valorUnitarioComImposto(it.valor_unitario ?? 0, it.insumo_id, impostos) * it.quantidade,
          0,
        ),
      0,
    )

  const insumosById: Record<string, Insumo> = {}
  for (const i of insumos) insumosById[i.id] = i

  return (
    <div className="visao-geral">
      <div className="visao-geral__stats">
        <div className="visao-geral__stat">
          <span>Insumos com saldo baixo</span>
          <strong className={insumosBaixos.length > 0 ? 'visao-geral__stat--warn' : ''}>{insumosBaixos.length}</strong>
        </div>
        <div className="visao-geral__stat">
          <span>Compras recebidas este mês</span>
          <strong>{formatCHF(totalComprasDoMes)}</strong>
        </div>
        <div className="visao-geral__stat">
          <span>Perdas registradas (total)</span>
          <strong>{perdas.length}</strong>
        </div>
      </div>

      <section className="visao-geral__insumos">
        <div className="visao-geral__insumos-cab">
          <h2 className="visao-geral__insumos-title">Estoque por insumo</h2>
          {insumos.some((i) => i.ativo) && (
            <button className="btn btn-outline" onClick={() => onAjustar(null)}>
              <SlidersHorizontal size={16} /> Atualizar estoque
            </button>
          )}
        </div>
        {insumos.length === 0 ? (
          <p className="admin-panel__empty">Nenhum insumo cadastrado ainda.</p>
        ) : (
          <div className="visao-geral__insumos-grid">
            {insumos
              .filter((i) => i.ativo)
              .map((i) => {
                const saldo = saldoPorInsumo[i.id] ?? 0
                const baixo = i.estoque_minimo != null && saldo < i.estoque_minimo
                const pctCheio = i.estoque_maximo != null && i.estoque_maximo > 0 ? Math.min(100, Math.max(0, (saldo / i.estoque_maximo) * 100)) : null
                return (
                  <div
                    key={i.id}
                    className={`visao-geral__insumo-card ${baixo ? 'visao-geral__insumo-card--warn' : ''}`}
                    role="button"
                    tabIndex={0}
                    title="Toque para informar quanto tem"
                    onClick={() => onAjustar(i.id)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onAjustar(i.id))}
                  >
                    {pctCheio != null && (
                      <div
                        className="visao-geral__insumo-card__gauge"
                        style={{ height: `${pctCheio}%`, background: corDoNivel(pctCheio) }}
                      />
                    )}
                    <div className="visao-geral__insumo-card__content">
                      <span className="visao-geral__insumo-card__nome">{i.nome}</span>
                      <strong className="visao-geral__insumo-card__saldo">
                        {formatQuantidade(saldo)} <small>{UNIDADE_LABEL[i.unidade]}</small>
                      </strong>
                      {baixo && <span className="visao-geral__insumo-card__badge">Saldo baixo</span>}
                    </div>
                  </div>
                )
              })}
          </div>
        )}
      </section>

      <div className="visao-geral__columns">
        <section className="admin-panel admin-panel--products">
          <header className="admin-panel__header">
            <h2>Últimas movimentações</h2>
          </header>
          <div className="admin-panel__body admin-product-list">
            {movimentos.length === 0 && <p className="admin-panel__empty">Nenhuma movimentação ainda.</p>}
            {movimentos.slice(0, RECENTES_LIMIT).map((mov) => {
              const insumo = insumosById[mov.insumo_id]
              const positivo = mov.quantidade > 0
              return (
                <article key={mov.id} className="admin-product-row">
                  <div className="admin-product-row__info">
                    <div className="admin-product-row__title">
                      <strong>{insumo?.nome ?? 'Insumo removido'}</strong>
                      <span className="admin-product-row__category">{MOVIMENTACAO_TIPO_LABEL[mov.tipo]}</span>
                    </div>
                    <p className="admin-product-row__desc">{new Date(mov.criado_em).toLocaleString('pt-BR')}</p>
                  </div>
                  <strong style={{ color: positivo ? 'var(--color-success)' : 'var(--color-danger)' }}>
                    {positivo ? '+' : ''}
                    {formatQuantidade(mov.quantidade)} {insumo ? UNIDADE_LABEL[insumo.unidade] : ''}
                  </strong>
                </article>
              )
            })}
          </div>
        </section>

        <section className="admin-panel admin-panel--products">
          <header className="admin-panel__header">
            <h2>Perdas recentes</h2>
          </header>
          <div className="admin-panel__body admin-product-list">
            {perdas.length === 0 && <p className="admin-panel__empty">Nenhuma perda registrada.</p>}
            {perdas.slice(0, RECENTES_LIMIT).map((perda) => {
              const insumo = insumosById[perda.insumo_id]
              return (
                <article key={perda.id} className="admin-product-row">
                  <div className="admin-product-row__info">
                    <div className="admin-product-row__title">
                      <strong>{insumo?.nome ?? 'Insumo removido'}</strong>
                      <span className="admin-product-row__category">{MOTIVO_PERDA_LABEL[perda.motivo]}</span>
                    </div>
                    <p className="admin-product-row__desc">{new Date(perda.criado_em).toLocaleString('pt-BR')}</p>
                  </div>
                  <strong style={{ color: 'var(--color-danger)' }}>
                    -{formatQuantidade(perda.quantidade)} {insumo ? UNIDADE_LABEL[insumo.unidade] : ''}
                  </strong>
                </article>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
