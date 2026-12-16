import { Printer, Trash2, Undo2 } from 'lucide-react'
import type { OrderItem, OrderWithItems } from '@shared/types'
import { elapsedLabel } from '@shared/format'
import type { AdminUser } from '../hooks/useUserAdmin'
import type { AcaoCopo, OrderCup } from '../hooks/useCups'
import type { IngredienteCopoPronto } from '../hooks/useCopoProntoIngredientes'
import { COR_PADRAO } from '../staffColors'
import { CopoConteudo } from './OrderCard'

const ESPERA_LONGA_MIN = 10

export interface CopoDaFila {
  cup: OrderCup
  order: OrderWithItems
  item: OrderItem
  /** Posição do copo no pedido inteiro (1 de N). */
  posicao: number
  total: number
  prontos: number
}

interface Props {
  /** Copos de um mesmo pedido que estão nesta coluna. Nunca vazio. */
  copos: CopoDaFila[]
  now: Date
  userId: string
  equipe: AdminUser[]
  ocupados: Set<string>
  isNew: boolean
  /** A ação vale para todos os copos da comanda que estão nesta coluna. */
  onAcao: (acao: AcaoCopo, cupIds: string[], paraId?: string) => void
  onSeen: (orderId: string) => void
  onPrint: (order: OrderWithItems) => void
  onRequestDelete: (order: OrderWithItems) => void
  ingredientesCopoPronto: Record<string, IngredienteCopoPronto[]>
}

/** A comanda de um pedido: os copos em sequência e um só conjunto de botões. */
export default function CupCard({ copos, now, userId, equipe, ocupados, isNew, ...props }: Props) {
  const { order, prontos, total } = copos[0]
  const ids = copos.map((c) => c.cup.id)
  const ocupado = ids.some((id) => ocupados.has(id))
  // Numa coluna os copos da comanda estão todos na mesma situação.
  const dono = copos[0].cup.status === 'em_preparo' ? copos[0].cup : null
  const cor = dono?.responsavel_cor ?? COR_PADRAO
  const meu = dono?.responsavel_id === userId
  const outros = equipe.filter((u) => u.id !== dono?.responsavel_id)
  const espera = Math.floor((now.getTime() - new Date(order.criado_em).getTime()) / 60000)

  return (
    <article
      className={`order-card cup-card ${dono ? 'cup-card--assumido' : ''} ${isNew ? 'order-card--new' : ''}`}
      style={dono ? { borderLeftColor: cor } : undefined}
      onClick={() => isNew && props.onSeen(order.id)}
    >
      {isNew && <span className="order-card__new-badge">NOVO</span>}

      <header className="order-card__header">
        <span className="order-card__customer">{order.nome_cliente ?? '—'}</span>
        <div className="order-card__meta">
          <span className={`order-card__time ${espera >= ESPERA_LONGA_MIN ? 'order-card__time--warning' : ''}`}>
            {elapsedLabel(order.criado_em, now)}
          </span>
        </div>
        <button
          type="button"
          className="order-card__icon-btn"
          onClick={() => props.onPrint(order)}
          aria-label="Imprimir etiqueta com o nome do cliente"
        >
          <Printer size={15} strokeWidth={2} />
        </button>
        <button
          type="button"
          className="order-card__icon-btn order-card__icon-btn--danger"
          onClick={() => props.onRequestDelete(order)}
          aria-label="Excluir pedido"
          title="Excluir o pedido inteiro (ex: pedido de teste)"
        >
          <Trash2 size={15} strokeWidth={2} />
        </button>
      </header>

      {(dono || prontos > 0) && (
        <div className="cup-card__tags">
          {dono && (
            <span className="cup-card__tag cup-card__tag--dono" style={{ background: cor }}>
              {dono.responsavel_nome}
              {dono.iniciado_em && ` · ${elapsedLabel(dono.iniciado_em, now)}`}
            </span>
          )}
          {prontos > 0 && (
            <span className="cup-card__tag cup-card__tag--ok">
              {prontos} de {total} {prontos === 1 ? 'pronto' : 'prontos'}
            </span>
          )}
        </div>
      )}

      {copos.map(({ cup, item, posicao }) => (
        <section key={cup.id} className="cup-card__copo">
          <div className="cup-card__tags">
            <span className="cup-card__tag">
              Copo {posicao} de {total}
            </span>
          </div>
          <div className="order-card__items">
            <div className="order-card__item">
              <div className="order-card__item-row">
                <span className="order-card__item-name">{item.nome_item}</span>
              </div>
              <CopoConteudo item={item} ingredientesCopoPronto={props.ingredientesCopoPronto} />
            </div>
          </div>
        </section>
      ))}

      <footer className="order-card__footer">
        {!dono && (
          <button
            className="btn btn-primary btn-block"
            disabled={ocupado}
            onClick={() => {
              props.onSeen(order.id)
              props.onAcao('pegar_copo', ids)
            }}
          >
            Iniciar preparação →
          </button>
        )}
        {dono && (
          <>
            {meu ? (
              <button className="btn btn-primary btn-block" disabled={ocupado} onClick={() => props.onAcao('concluir_copo', ids)}>
                Pronto ✓
              </button>
            ) : (
              <button
                className="btn btn-block cup-card__assumir"
                disabled={ocupado}
                onClick={() => props.onAcao('transferir_copo', ids, userId)}
              >
                Assumir esta comanda
              </button>
            )}
            <div className="cup-card__extras">
              <button type="button" disabled={ocupado} onClick={() => props.onAcao('devolver_copo', ids)}>
                <Undo2 size={14} aria-hidden /> Devolver à fila
              </button>
              {outros.length > 0 && (
                <select
                  aria-label="Transferir para outro funcionário"
                  value=""
                  disabled={ocupado}
                  onChange={(e) => e.target.value && props.onAcao('transferir_copo', ids, e.target.value)}
                >
                  <option value="">Transferir para…</option>
                  {outros.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nome || u.email}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </>
        )}
      </footer>
    </article>
  )
}
