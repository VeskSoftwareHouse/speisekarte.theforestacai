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
  onAcao: (acao: AcaoCopo, cupId: string, paraId?: string) => void
  /** Pega todos os copos livres da comanda num toque só. */
  onIniciar: (cupIds: string[]) => void
  onSeen: (orderId: string) => void
  onPrint: (order: OrderWithItems) => void
  onRequestDelete: (order: OrderWithItems) => void
  ingredientesCopoPronto: Record<string, IngredienteCopoPronto[]>
}

/** A comanda de um pedido: um cabeçalho só, e cada copo com a própria ação. */
export default function CupCard({ copos, now, isNew, ...props }: Props) {
  const { order, prontos, total } = copos[0]
  const livres = copos.filter((c) => c.cup.status === 'disponivel').map((c) => c.cup.id)
  const espera = Math.floor((now.getTime() - new Date(order.criado_em).getTime()) / 60000)

  return (
    <article
      className={`order-card cup-card ${isNew ? 'order-card--new' : ''}`}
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

      {prontos > 0 && (
        <div className="cup-card__tags">
          <span className="cup-card__tag cup-card__tag--ok">
            {prontos} de {total} {prontos === 1 ? 'pronto' : 'prontos'}
          </span>
        </div>
      )}

      {copos.map((copo) => (
        <Copo key={copo.cup.id} copo={copo} now={now} {...props} />
      ))}

      {livres.length > 0 && (
        <footer className="order-card__footer">
          <button
            className="btn btn-primary btn-block"
            disabled={livres.some((id) => props.ocupados.has(id))}
            onClick={() => {
              props.onSeen(order.id)
              props.onIniciar(livres)
            }}
          >
            Iniciar preparação →
          </button>
        </footer>
      )}
    </article>
  )
}

function Copo({
  copo,
  now,
  userId,
  equipe,
  ocupados,
  onAcao,
  ingredientesCopoPronto,
}: Omit<Props, 'copos' | 'isNew'> & { copo: CopoDaFila }) {
  const { cup, item, posicao, total } = copo
  const ocupado = ocupados.has(cup.id)
  const meu = cup.responsavel_id === userId
  const emPreparo = cup.status === 'em_preparo'
  const cor = cup.responsavel_cor ?? COR_PADRAO
  const outros = equipe.filter((u) => u.id !== cup.responsavel_id)

  return (
    <section
      className={`cup-card__copo ${emPreparo ? 'cup-card__copo--assumido' : ''}`}
      style={emPreparo ? { borderLeftColor: cor } : undefined}
    >
      <div className="cup-card__tags">
        <span className="cup-card__tag">
          Copo {posicao} de {total}
        </span>
        {emPreparo && (
          <span className="cup-card__tag cup-card__tag--dono" style={{ background: cor }}>
            {cup.responsavel_nome}
            {cup.iniciado_em && ` · ${elapsedLabel(cup.iniciado_em, now)}`}
          </span>
        )}
      </div>

      <div className="order-card__items">
        <div className="order-card__item">
          <div className="order-card__item-row">
            <span className="order-card__item-name">{item.nome_item}</span>
          </div>
          <CopoConteudo item={item} ingredientesCopoPronto={ingredientesCopoPronto} />
        </div>
      </div>

      {emPreparo && (
        <footer className="order-card__footer">
            {meu ? (
              <button className="btn btn-primary btn-block" disabled={ocupado} onClick={() => onAcao('concluir_copo', cup.id)}>
                Copo pronto ✓
              </button>
            ) : (
              <button
                className="btn btn-block cup-card__assumir"
                disabled={ocupado}
                onClick={() => onAcao('transferir_copo', cup.id, userId)}
              >
                Assumir este copo
              </button>
            )}
            <div className="cup-card__extras">
              <button type="button" disabled={ocupado} onClick={() => onAcao('devolver_copo', cup.id)}>
                <Undo2 size={14} aria-hidden /> Devolver à fila
              </button>
              {outros.length > 0 && (
                <select
                  aria-label="Transferir para outro funcionário"
                  value=""
                  disabled={ocupado}
                  onChange={(e) => e.target.value && onAcao('transferir_copo', cup.id, e.target.value)}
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
        </footer>
      )}
    </section>
  )
}
