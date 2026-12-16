import { useState } from 'react'
import { Banknote, Printer, Trash2 } from 'lucide-react'
import CurrencyInput from '@shared/components/CurrencyInput'
import { ORDER_STATUS_LABEL } from '@shared/types'
import type { OrderItem, OrderWithItems, OrderStatus, SelectedModifierOption } from '@shared/types'
import { elapsedLabel, formatCHF, formatSelectedOptionLabel } from '@shared/format'
import { fruitColor } from '../ingredientColors'
import type { IngredienteCopoPronto } from '../hooks/useCopoProntoIngredientes'

const NEXT_ACTION_LABEL: Record<OrderStatus, string | null> = {
  recebido: 'Iniciar preparo',
  em_preparo: 'Marcar como pronto',
  pronto: 'Marcar como entregue',
  entregue: null,
}

const WAIT_WARNING_MIN = 10

/** Adicionais escolhidos, agrupados pela categoria deles (ex: "Früchte",
 * "Toppings") — a ordem segue a ordem em que cada categoria apareceu no
 * pedido, sem impor nenhuma ordem de montagem do copo. */
function agruparPorCategoria(opcoes: SelectedModifierOption[]): { categoria: string; opcoes: SelectedModifierOption[] }[] {
  const porCategoria = new Map<string, SelectedModifierOption[]>()
  for (const opcao of opcoes) {
    const lista = porCategoria.get(opcao.modifier_nome) ?? []
    lista.push(opcao)
    porCategoria.set(opcao.modifier_nome, lista)
  }
  return [...porCategoria.entries()].map(([categoria, opcoes]) => ({ categoria, opcoes }))
}

/** Mesmo agrupamento, pros ingredientes fixos do copo pronto (ver
 * useCopoProntoIngredientes) — só nome e categoria, sem quantidade. */
function agruparIngredientesFixos(ingredientes: IngredienteCopoPronto[]): { categoria: string; nomes: string[] }[] {
  const porCategoria = new Map<string, string[]>()
  for (const ing of ingredientes) {
    const lista = porCategoria.get(ing.categoria) ?? []
    lista.push(ing.option_nome)
    porCategoria.set(ing.categoria, lista)
  }
  return [...porCategoria.entries()].map(([categoria, nomes]) => ({ categoria, nomes }))
}

/** O que vai dentro do copo, em camadas, e a observação do cliente. */
export function CopoConteudo({
  item,
  ingredientesCopoPronto,
}: {
  item: OrderItem
  ingredientesCopoPronto: Record<string, IngredienteCopoPronto[]>
}) {
  const ingredientesFixos = item.menu_item_id ? ingredientesCopoPronto[item.menu_item_id] : undefined
  const gruposFixos = ingredientesFixos ? agruparIngredientesFixos(ingredientesFixos) : []
  const gruposEscolhidos = agruparPorCategoria(item.modifiers_selecionados)
  // Texto solto só entra quando o produto não tem a receita cadastrada
  // como copo pronto — senão a receita de verdade (gruposFixos) já cobre.
  const mostrarTextoLivre = gruposFixos.length === 0 && !!item.descricao_item

  return (
    <>
      {(mostrarTextoLivre || gruposFixos.length > 0 || gruposEscolhidos.length > 0) && (
        <div className="copo">
          <div className="copo__corpo">
            {mostrarTextoLivre && (
              <div className="copo__camada">
                <span className="copo__rotulo">Receita</span>
                <ListaDaReceita texto={item.descricao_item!} />
              </div>
            )}
            {gruposFixos.map(({ categoria, nomes }) => (
              <div key={categoria} className="copo__camada">
                <span className="copo__rotulo">{categoria}</span>
                <ListaDeNomes nomes={nomes} />
              </div>
            ))}
            {gruposEscolhidos.map(({ categoria, opcoes }) => (
              <div key={categoria} className="copo__camada">
                <span className="copo__rotulo">{categoria}</span>
                <ListaDeAdicionais opcoes={opcoes} />
              </div>
            ))}
          </div>
        </div>
      )}
      {item.observacoes && <p className="order-card__item-obs">Obs: {item.observacoes}</p>}
    </>
  )
}

interface Props {
  /** Quem preparou os copos deste pedido. */
  preparadoPor?: { nome: string; cor: string }[]
  order: OrderWithItems
  isNew: boolean
  now: Date
  onAdvance: (order: OrderWithItems) => void
  /** Confirma o troco de um pedido em dinheiro pendente e libera a comanda. */
  onConfirmCash: (orderId: string, valorRecebidoDinheiro: number) => Promise<void>
  onSeen: (orderId: string) => void
  /** Pede confirmação pra excluir este pedido — pra tirar da tela e dos
   * relatórios um pedido de teste (ver App.tsx). Nunca exclui na hora. */
  onRequestDelete: (order: OrderWithItems) => void
  /** Abre o diálogo de impressão do sistema com uma etiqueta só do nome do
   * cliente — pra colar no copo, numa impressora pequena de adesivo. Ver
   * ComandaPrint. */
  onPrint: (order: OrderWithItems) => void
  /** Ingredientes do copo pronto de cada produto, por menu_item_id (ver
   * useCopoProntoIngredientes) — pra mostrar a receita fixa categorizada
   * igual aos adicionais que o cliente escolhe, em vez do texto solto de
   * descricao_item. */
  ingredientesCopoPronto: Record<string, IngredienteCopoPronto[]>
}

/** Um nome por linha, com a cor da fruta quando for fruta. */
function ListaDeNomes({ nomes }: { nomes: string[] }) {
  return (
    <ul className="order-card__mod-list">
      {nomes.map((nome, i) => (
        <li key={i} style={{ color: fruitColor(nome) }}>
          {nome}
        </li>
      ))}
    </ul>
  )
}

/** Um adicional por linha, com a cor da fruta quando for fruta. */
function ListaDeAdicionais({ opcoes }: { opcoes: SelectedModifierOption[] }) {
  return (
    <ul className="order-card__mod-list">
      {opcoes.map((opcao) => (
        <li key={opcao.option_id} style={{ color: fruitColor(opcao.option_nome) }}>
          {formatSelectedOptionLabel(opcao.option_nome, opcao.quantidade)}
        </li>
      ))}
    </ul>
  )
}

/** Só usado quando o produto não tem os ingredientes do copo pronto
 * cadastrados (ver ProductFormModal → "Copo pronto") e a equipe ainda
 * depende do texto solto de "Enviar descrição na comanda" — itálico e mais
 * claro pra se distinguir da receita de verdade. */
function ListaDaReceita({ texto }: { texto: string }) {
  const ingredientes = texto
    .split(',')
    .map((parte) => parte.trim())
    .filter(Boolean)
  return (
    <ul className="order-card__mod-list order-card__mod-list--receita">
      {ingredientes.map((ingrediente, i) => (
        <li key={i} style={{ color: fruitColor(ingrediente) }}>
          {ingrediente}
        </li>
      ))}
    </ul>
  )
}

/**
 * Pagamento em dinheiro pendente, dentro da própria comanda: valor recebido,
 * troco e o botão que confirma e libera o pedido para a cozinha.
 */
function CashConfirm({ order, onConfirm }: { order: OrderWithItems; onConfirm: Props['onConfirmCash'] }) {
  const [valor, setValor] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const total = Number(order.valor_pago ?? 0)
  const troco = Math.round((valor - total) * 100) / 100

  async function handleConfirm() {
    setSaving(true)
    setError(null)
    try {
      await onConfirm(order.id, valor)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível confirmar.')
      setSaving(false)
    }
  }

  return (
    <div className="order-card__cash" onClick={(e) => e.stopPropagation()}>
      <div className="order-card__cash-total">
        <span>A receber</span>
        <strong>{formatCHF(total)}</strong>
      </div>
      <label className="cash-pending-card__field">
        <span>Valor recebido</span>
        <CurrencyInput value={valor} onChange={setValor} />
      </label>
      {troco > 0 ? (
        <p className="cash-pending-card__change">Troco: {formatCHF(troco)}</p>
      ) : troco === 0 ? (
        <p className="cash-pending-card__exact">Valor exato</p>
      ) : (
        <p className="cash-pending-card__missing">Faltam {formatCHF(-troco)}</p>
      )}
      {error && <p className="admin-form__error">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={valor < total || saving} onClick={handleConfirm}>
        {saving ? 'Confirmando…' : 'Confirmar pagamento'}
      </button>
    </div>
  )
}

export default function OrderCard({
  order,
  isNew,
  now,
  onAdvance,
  onConfirmCash,
  onSeen,
  onRequestDelete,
  onPrint,
  ingredientesCopoPronto,
  preparadoPor,
}: Props) {
  const pendingCash = !!order.aguardandoDinheiro
  const nextLabel = NEXT_ACTION_LABEL[order.status]
  const itemCount = order.items.reduce((sum, i) => sum + i.quantidade, 0)
  const total = order.items.reduce((sum, i) => sum + i.preco_unitario * i.quantidade, 0)
  const waitingMin = Math.floor((now.getTime() - new Date(order.criado_em).getTime()) / 60000)
  const isWaitingLong = order.status !== 'entregue' && waitingMin >= WAIT_WARNING_MIN

  return (
    <article
      className={`order-card order-card--${order.status} ${isNew ? 'order-card--new' : ''} ${
        pendingCash ? 'order-card--cash-pending' : ''
      }`}
      onClick={() => isNew && onSeen(order.id)}
    >
      {pendingCash && (
        <div className="order-card__cash-banner">
          <Banknote size={16} strokeWidth={2.5} aria-hidden />
          Pagamento pendente
        </div>
      )}
      {isNew && <span className="order-card__new-badge">NOVO</span>}

      <header className="order-card__header">
        <span className="order-card__customer">{order.nome_cliente ?? '—'}</span>
        <div className="order-card__meta">
          <span className={`order-card__time ${isWaitingLong ? 'order-card__time--warning' : ''}`}>
            {elapsedLabel(order.criado_em, now)}
          </span>
          {order.status === 'entregue' && (
            <span className="status-pill status-pill--entregue">{ORDER_STATUS_LABEL.entregue}</span>
          )}
        </div>
        <button
          type="button"
          className="order-card__icon-btn"
          onClick={(e) => {
            e.stopPropagation()
            onPrint(order)
          }}
          aria-label="Imprimir etiqueta com o nome do cliente"
          title="Imprimir etiqueta com o nome do cliente (pra colar no copo)"
        >
          <Printer size={15} strokeWidth={2} />
        </button>
        <button
          type="button"
          className="order-card__icon-btn order-card__icon-btn--danger"
          onClick={(e) => {
            e.stopPropagation()
            onRequestDelete(order)
          }}
          aria-label="Excluir pedido"
          title="Excluir pedido (ex: pedido de teste)"
        >
          <Trash2 size={15} strokeWidth={2} />
        </button>
      </header>

      {!!preparadoPor?.length && (
        <div className="cup-card__tags">
          {preparadoPor.map((p) => (
            <span key={p.nome} className="cup-card__tag cup-card__tag--dono" style={{ background: p.cor }}>
              {p.nome}
            </span>
          ))}
        </div>
      )}

      <ul className="order-card__items">
        {order.items.map((item) => {
          return (
            <li key={item.id} className="order-card__item">
              <div className="order-card__item-row">
                <span className="order-card__item-qty">{item.quantidade}×</span>
                <span className="order-card__item-name">{item.nome_item}</span>
              </div>

              <CopoConteudo item={item} ingredientesCopoPronto={ingredientesCopoPronto} />
            </li>
          )
        })}
      </ul>

      <footer className="order-card__footer">
        <div className="order-card__summary">
          <span>
            {itemCount} {itemCount === 1 ? 'item' : 'itens'}
          </span>
          <span>{formatCHF(total)}</span>
        </div>
        {pendingCash && <CashConfirm order={order} onConfirm={onConfirmCash} />}
        {nextLabel && !pendingCash && (
          <button
            className="btn btn-primary btn-block order-card__advance"
            onClick={(e) => {
              e.stopPropagation()
              onSeen(order.id)
              onAdvance(order)
            }}
          >
            {nextLabel} →
          </button>
        )}
      </footer>
    </article>
  )
}
