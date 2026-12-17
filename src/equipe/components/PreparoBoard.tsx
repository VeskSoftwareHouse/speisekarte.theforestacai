import { ChefHat, CircleCheckBig, Inbox, Users, type LucideIcon } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import type { OrderWithItems } from '@shared/types'
import { useUserAdmin } from '../hooks/useUserAdmin'
import type { AcaoCopo, OrderCup } from '../hooks/useCups'
import type { IngredienteCopoPronto } from '../hooks/useCopoProntoIngredientes'
import { COR_PADRAO } from '../staffColors'
import CupCard, { type CopoDaFila } from './CupCard'

interface Props {
  /** "fila" é o posto de trabalho; "equipe" mostra quem está fazendo o quê. */
  visao: 'fila' | 'equipe'
  accessToken: string
  userId: string
  now: Date
  loading: boolean
  orders: OrderWithItems[]
  cupsPorPedido: Record<string, OrderCup[]>
  ocupados: Set<string>
  newOrderIds: Set<string>
  onAcao: (acao: AcaoCopo, cupIds: string[], paraId?: string) => void
  onSeen: (orderId: string) => void
  onPrint: (order: OrderWithItems) => void
  onRequestDelete: (order: OrderWithItems) => void
  ingredientesCopoPronto: Record<string, IngredienteCopoPronto[]>
  /** Comanda do pedido inteiro: troco pendente e retirada. */
  renderPedido: (order: OrderWithItems) => ReactNode
}

/** Todos os copos de um pedido, numerados na ordem em que aparecem na comanda. */
function coposDoPedido(order: OrderWithItems, cups: OrderCup[]): CopoDaFila[] {
  const lista = order.items.flatMap((item) =>
    cups
      .filter((c) => c.order_item_id === item.id)
      .sort((a, b) => a.numero - b.numero)
      .map((cup) => ({ cup, item })),
  )
  const prontos = lista.filter((c) => c.cup.status === 'pronto').length
  return lista.map((c, i) => ({ ...c, order, posicao: i + 1, total: lista.length, prontos }))
}

function Coluna(props: {
  tom: 'recebido' | 'em_preparo' | 'pronto'
  titulo: string
  icon: LucideIcon
  total: number
  vazio: string | null
  cor?: string
  children: ReactNode
}) {
  const Icon = props.icon
  return (
    <section
      className="kanban-column"
      style={props.cor ? ({ '--tone': props.cor, '--tone-soft': `${props.cor}1f` } as CSSProperties) : undefined}
    >
      <header className={`kanban-column__header kanban-column__header--${props.tom}`}>
        <span className="kanban-column__icon">
          <Icon size={20} strokeWidth={2} aria-hidden />
        </span>
        <h2>{props.titulo}</h2>
        <span className="kanban-column__count">{props.total}</span>
      </header>
      <div className="kanban-column__body">
        {props.vazio && (
          <div className="kanban-column__empty">
            <span>
              <Icon size={34} strokeWidth={1.5} aria-hidden />
            </span>
            <strong>Nada por aqui</strong>
            {props.vazio}
          </div>
        )}
        {props.children}
      </div>
    </section>
  )
}

export default function PreparoBoard(props: Props) {
  const { visao, userId, now, loading, orders, cupsPorPedido, newOrderIds } = props
  const { users } = useUserAdmin(props.accessToken)
  // Só quem tem cor no cadastro prepara copos; contas de gestão ficam de fora.
  const preparadores = users.filter((u) => u.cor)

  // `orders` já vem por ordem de chegada.
  const naCozinha = orders.filter((o) => o.status === 'recebido' || o.status === 'em_preparo')
  const pendentesDeTroco = naCozinha.filter((o) => o.aguardandoDinheiro)
  const pagos = naCozinha.filter((o) => !o.aguardandoDinheiro)
  // Pedido sem copo registrado continua visível, com a comanda inteira.
  const semCopos = pagos.filter((o) => !cupsPorPedido[o.id]?.length)
  const copos = pagos.flatMap((o) => coposDoPedido(o, cupsPorPedido[o.id] ?? []))
  // Comanda que um colega já assumiu não se oferece a mais ninguém, mesmo
  // enquanto os copos dela ainda estão sendo gravados um a um.
  const deColega = new Set(
    copos.filter((c) => c.cup.status === 'em_preparo' && c.cup.responsavel_id !== userId).map((c) => c.order.id),
  )
  const disponiveis = copos.filter((c) => c.cup.status === 'disponivel' && !deColega.has(c.order.id))
  const emPreparo = copos.filter((c) => c.cup.status === 'em_preparo')
  const meus = emPreparo.filter((c) => c.cup.responsavel_id === userId)
  // Pronto continua só com quem preparou, até a entrega (aí vai para Concluídos,
  // que todos veem). Sem responsável registrado, aparece para todos — senão
  // ninguém conseguiria entregar.
  const prontos = orders.filter((o) => {
    if (o.status !== 'pronto') return false
    const donos = (cupsPorPedido[o.id] ?? []).map((c) => c.responsavel_id).filter(Boolean)
    return donos.length === 0 || donos.includes(userId)
  })

  // Uma comanda por pedido, na ordem de chegada.
  const comandas = (lista: CopoDaFila[]) => {
    const porPedido = new Map<string, CopoDaFila[]>()
    for (const copo of lista) porPedido.set(copo.order.id, [...(porPedido.get(copo.order.id) ?? []), copo])
    return [...porPedido].map(([orderId, doPedido]) => (
      <CupCard
        key={orderId}
        copos={doPedido}
        now={now}
        userId={userId}
        equipe={preparadores}
        ocupados={props.ocupados}
        isNew={newOrderIds.has(orderId)}
        onAcao={props.onAcao}
        onSeen={props.onSeen}
        onPrint={props.onPrint}
        onRequestDelete={props.onRequestDelete}
        ingredientesCopoPronto={props.ingredientesCopoPronto}
      />
    ))
  }

  if (visao === 'equipe') {
    // Uma coluna por preparador, mais quem tiver copo em andamento.
    const pessoas = new Map<string, { nome: string; cor: string }>(
      preparadores.map((u) => [u.id, { nome: u.nome || u.email, cor: u.cor }]),
    )
    for (const { cup } of emPreparo) {
      if (cup.responsavel_id && !pessoas.has(cup.responsavel_id)) {
        pessoas.set(cup.responsavel_id, {
          nome: cup.responsavel_nome ?? '—',
          cor: cup.responsavel_cor ?? COR_PADRAO,
        })
      }
    }
    return (
      <main className="kanban kanban--equipe">
        {[...pessoas].map(([id, pessoa]) => {
          const dele = emPreparo.filter((c) => c.cup.responsavel_id === id)
          return (
            <Coluna
              key={id}
              tom="em_preparo"
              titulo={pessoa.nome}
              cor={pessoa.cor}
              icon={Users}
              total={dele.length}
              vazio={dele.length ? null : 'Nenhum copo em preparo'}
            >
              {comandas(dele)}
            </Coluna>
          )
        })}
      </main>
    )
  }

  const totalDisponivel = disponiveis.length + pendentesDeTroco.length + semCopos.length
  return (
    <main className="kanban">
      <Coluna
        tom="recebido"
        titulo="Disponíveis"
        icon={Inbox}
        total={totalDisponivel}
        vazio={!loading && totalDisponivel === 0 ? 'Copos pagos chegam aqui' : null}
      >
        {pendentesDeTroco.map(props.renderPedido)}
        {semCopos.map(props.renderPedido)}
        {comandas(disponiveis)}
      </Coluna>
      <Coluna
        tom="em_preparo"
        titulo="Meus copos"
        icon={ChefHat}
        total={meus.length}
        vazio={!loading && meus.length === 0 ? 'Toque em "Iniciar preparação" numa comanda' : null}
      >
        {comandas(meus)}
      </Coluna>
      <Coluna
        tom="pronto"
        titulo="Pedidos prontos"
        icon={CircleCheckBig}
        total={prontos.length}
        vazio={!loading && prontos.length === 0 ? 'Nenhum pedido esperando retirada' : null}
      >
        {prontos.map(props.renderPedido)}
      </Coluna>
    </main>
  )
}
