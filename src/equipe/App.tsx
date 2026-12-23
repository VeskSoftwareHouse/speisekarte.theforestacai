import { useEffect, useMemo, useRef, useState } from 'react'
import { ChefHat, CircleCheckBig, Inbox, type LucideIcon } from 'lucide-react'
import type { OrderStatus, OrderWithItems } from '@shared/types'
import { formatCHF } from '@shared/format'
import { useOrders } from './hooks/useOrders'
import { useCopoProntoIngredientes } from './hooks/useCopoProntoIngredientes'
import { useCashPendingOrders } from './hooks/useCashPendingOrders'
import { useTwintPendingOrders } from './hooks/useTwintPendingOrders'
import { useAuth } from './hooks/useAuth'
import { useStalePaymentSweeper } from './hooks/useStalePaymentSweeper'
import OrderCard from './components/OrderCard'
import PreparoBoard from './components/PreparoBoard'
import { useCups } from './hooks/useCups'
import { COR_PADRAO } from './staffColors'
import { useUserTheme } from './useUserTheme'
import ComandaPrint from './components/ComandaPrint'
import ConfirmDialog from './components/ConfirmDialog'
import TwintPendingPanel from './components/TwintPendingPanel'
import DateStrip from './components/DateStrip'
import MenuManager from './components/MenuManager'
import EstoqueManager from './components/EstoqueManager'
import AssistantChat from './components/AssistantChat'
import LoginScreen from './components/LoginScreen'
import ReportsPanel from './components/ReportsPanel'
import ConnectionPanel from './components/ConnectionPanel'
import PanelHeader, { type PanelTab } from './components/PanelHeader'
import { toDateKey, toMonthKey } from './dateUtils'

const COLUMNS: { status: OrderStatus; label: string; icon: LucideIcon; vazio: string }[] = [
  { status: 'recebido', label: 'Recebido', icon: Inbox, vazio: 'Pedidos pagos chegam aqui' },
  { status: 'em_preparo', label: 'Em preparo', icon: ChefHat, vazio: 'Nada sendo preparado agora' },
  { status: 'pronto', label: 'Pronto', icon: CircleCheckBig, vazio: 'Nenhum copo esperando retirada' },
]

export default function App() {
  const { session, user, loading: authLoading, signIn, signOut } = useAuth()
  const [now, setNow] = useState(new Date())
  const [tab, setTab] = useState<PanelTab>('pedidos')
  // "Entregues" é um recorte dos pedidos do dia, não uma quarta seção do
  // painel: mora aqui dentro, ao lado do calendário que escolhe o dia.
  const [visao, setVisao] = useState<'fila' | 'equipe' | 'entregues'>('fila')
  const [selectedDateKey, setSelectedDateKey] = useState(() => toDateKey(new Date()))
  const [viewedMonthKey, setViewedMonthKey] = useState(() => toMonthKey(new Date()))

  const { orders, orderCountByDate, loading, error, realtimeConnected, newOrderIds, markSeen, advanceStatus, excluirPedido } =
    useOrders(selectedDateKey, viewedMonthKey)
  const { confirmCash } = useCashPendingOrders(user?.id ?? '')
  const { orders: twintPendingOrders, confirmTwint } = useTwintPendingOrders(user?.id ?? '')
  useStalePaymentSweeper(!!session)
  const { ativo: filaPorCopo, porPedido, ocupados, aviso, agir } = useCups(selectedDateKey)
  const showDelivered = visao === 'entregues'
  const nomeUsuario: string = user?.user_metadata?.nome || user?.email?.split('@')[0] || ''
  const corUsuario: string | undefined = user?.user_metadata?.cor || undefined
  useUserTheme(corUsuario)
  const ingredientesCopoPronto = useCopoProntoIngredientes()
  // Confirmação antes de excluir um pedido (ex: pedido de teste) — nunca
  // apaga direto no clique da lixeira, ver OrderCard.
  const [deleteOrderTarget, setDeleteOrderTarget] = useState<OrderWithItems | null>(null)
  // Pedido cuja etiqueta de nome está sendo impressa — ver ComandaPrint.
  // `body.printing-comanda` some com o resto da tela só durante o print (CSS
  // em equipe.css), então o quadro kanban não pisca escondido enquanto a
  // pessoa só está olhando a tela.
  const [printOrder, setPrintOrder] = useState<OrderWithItems | null>(null)

  useEffect(() => {
    if (!printOrder) return
    // O React já commitou a etiqueta no DOM (via ComandaPrint) antes de
    // rodar este efeito, então dá pra imprimir direto — sem esperar mais
    // nenhum tick.
    document.body.classList.add('printing-comanda')
    const handleAfterPrint = () => setPrintOrder(null)
    window.addEventListener('afterprint', handleAfterPrint)
    window.print()
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint)
      document.body.classList.remove('printing-comanda')
    }
  }, [printOrder])

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000)
    return () => clearInterval(id)
  }, [])

  // No celular a página inteira rola: cada seção começa do topo.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  // Sem isto, o quadro ficava preso no dia em que a aba foi aberta: um pedido
  // pago logo depois da meia-noite não batia no filtro de "hoje" e sumia do
  // quadro sem nenhum aviso, até alguém notar e trocar o dia na mão. Só
  // adianta o dia selecionado quando ele já era "hoje" — se a equipe navegou
  // para outro dia de propósito (conferir o histórico), a virada da meia-noite
  // não deve puxar a tela para longe do que ela escolheu olhar.
  const todayKeyRef = useRef(toDateKey(now))
  useEffect(() => {
    const newTodayKey = toDateKey(now)
    if (newTodayKey === todayKeyRef.current) return
    setSelectedDateKey((prev) => (prev === todayKeyRef.current ? newTodayKey : prev))
    todayKeyRef.current = newTodayKey
  }, [now])

  const byStatus = useMemo(() => {
    const map: Record<OrderStatus, OrderWithItems[]> = {
      recebido: [],
      em_preparo: [],
      pronto: [],
      entregue: [],
    }
    for (const order of orders) map[order.status].push(order)
    return map
  }, [orders])

  const activeCount = orders.length - byStatus.entregue.length
  const deliveredCount = byStatus.entregue.length

  function quemPreparou(orderId: string) {
    const nomes = new Map<string, { nome: string; cor: string }>()
    for (const c of porPedido[orderId] ?? []) {
      if (c.responsavel_nome) {
        nomes.set(c.responsavel_nome, { nome: c.responsavel_nome, cor: c.responsavel_cor ?? COR_PADRAO })
      }
    }
    return [...nomes.values()]
  }

  if (authLoading) {
    return (
      <div className="login-screen">
        <p className="equipe-app__status">Verificando sessão…</p>
      </div>
    )
  }

  if (!session) {
    return <LoginScreen onSignIn={signIn} />
  }

  return (
    <div className="equipe-app">
      <PanelHeader
        tab={tab}
        onTabChange={setTab}
        activeCount={activeCount}
        connected={realtimeConnected && !error}
        connectionError={error ?? (!realtimeConnected ? 'Conexão em tempo real caiu — reconectando…' : null)}
        userEmail={user?.email}
        userName={nomeUsuario}
        userColor={corUsuario}
        onSignOut={signOut}
      />

      <AssistantChat accessToken={session.access_token} />

      {tab === 'cardapio' && (
        <MenuManager key="cardapio" accessToken={session.access_token} currentUserId={user!.id} />
      )}

      {tab === 'usuarios' && (
        <MenuManager key="usuarios" section="usuarios" accessToken={session.access_token} currentUserId={user!.id} />
      )}

      {tab === 'estoque' && <EstoqueManager currentUserId={user!.id} accessToken={session.access_token} />}

      {tab === 'relatorios' && <ReportsPanel />}

      {tab === 'conexao' && <ConnectionPanel accessToken={session.access_token} />}

      {tab === 'pedidos' && (
        <>
          <DateStrip
            selectedDateKey={selectedDateKey}
            onSelect={setSelectedDateKey}
            monthKey={viewedMonthKey}
            onMonthChange={setViewedMonthKey}
            orderCountByDate={orderCountByDate}
            trailing={
              <div className="orders-switch" role="tablist" aria-label="Pedidos do dia">
                {(
                  [
                    ['fila', filaPorCopo ? 'Preparação' : 'Em andamento', activeCount],
                    ...(filaPorCopo ? [['equipe', 'Toda a equipe', null] as const] : []),
                    ['entregues', filaPorCopo ? 'Concluídos' : 'Entregues', deliveredCount],
                  ] as const
                ).map(([id, rotulo, quantos]) => (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={visao === id}
                    className={`orders-switch__item ${visao === id ? 'orders-switch__item--active' : ''}`}
                    onClick={() => setVisao(id)}
                  >
                    {rotulo}
                    {quantos !== null && <span className="orders-switch__count">{quantos}</span>}
                  </button>
                ))}
              </div>
            }
          />

          <div className="loading-rail">{loading && <span className="loading-rail__bar" aria-hidden />}</div>

          {error && <p className="equipe-app__error">Erro ao carregar pedidos: {error}</p>}

          <TwintPendingPanel orders={twintPendingOrders} onConfirm={confirmTwint} />

          {showDelivered && (
            <main className="history-list">
              {!loading && deliveredCount === 0 && (
                <p className="equipe-app__status">Nenhum pedido entregue neste dia.</p>
              )}
              {byStatus.entregue.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  isNew={false}
                  now={now}
                  onAdvance={advanceStatus}
                  onConfirmCash={confirmCash}
                  onSeen={markSeen}
                  onRequestDelete={setDeleteOrderTarget}
                  onPrint={setPrintOrder}
                  ingredientesCopoPronto={ingredientesCopoPronto}
                  preparadoPor={quemPreparou(order.id)}
                />
              ))}
            </main>
          )}

          {aviso && (
            <p className="equipe-app__error" role="alert">
              {aviso}
            </p>
          )}

          {!showDelivered && filaPorCopo && (
            <PreparoBoard
              visao={visao === 'equipe' ? 'equipe' : 'fila'}
              accessToken={session.access_token}
              userId={user!.id}
              now={now}
              loading={loading}
              orders={orders}
              cupsPorPedido={porPedido}
              ocupados={ocupados}
              newOrderIds={newOrderIds}
              onAcao={agir}
              onSeen={markSeen}
              onPrint={setPrintOrder}
              onRequestDelete={setDeleteOrderTarget}
              ingredientesCopoPronto={ingredientesCopoPronto}
              renderPedido={(order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  isNew={newOrderIds.has(order.id)}
                  now={now}
                  onAdvance={advanceStatus}
                  onConfirmCash={confirmCash}
                  onSeen={markSeen}
                  onRequestDelete={setDeleteOrderTarget}
                  onPrint={setPrintOrder}
                  ingredientesCopoPronto={ingredientesCopoPronto}
                  preparadoPor={quemPreparou(order.id)}
                />
              )}
            />
          )}

          {!showDelivered && !filaPorCopo && (
            <main className="kanban">
              {COLUMNS.map((col) => (
                <section key={col.status} className="kanban-column">
                  <header className={`kanban-column__header kanban-column__header--${col.status}`}>
                    <span className="kanban-column__icon">
                      <col.icon size={20} strokeWidth={2} aria-hidden />
                    </span>
                    <h2>{col.label}</h2>
                    <span className="kanban-column__count">{byStatus[col.status].length}</span>
                  </header>
                  <div className="kanban-column__body">
                    {!loading && byStatus[col.status].length === 0 && (
                      <div className="kanban-column__empty">
                        <span>
                          <col.icon size={34} strokeWidth={1.5} aria-hidden />
                        </span>
                        <strong>Nenhum pedido</strong>
                        {col.vazio}
                      </div>
                    )}
                    {byStatus[col.status].map((order) => (
                      <OrderCard
                        key={order.id}
                        order={order}
                        isNew={newOrderIds.has(order.id)}
                        now={now}
                        onAdvance={advanceStatus}
                        onConfirmCash={confirmCash}
                        onSeen={markSeen}
                        onRequestDelete={setDeleteOrderTarget}
                        onPrint={setPrintOrder}
                        ingredientesCopoPronto={ingredientesCopoPronto}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </main>
          )}

          {deleteOrderTarget && (
            <ConfirmDialog
              title="Excluir pedido?"
              message={`O pedido de "${deleteOrderTarget.nome_cliente ?? 'sem nome'}" (${formatCHF(
                deleteOrderTarget.items.reduce((soma, i) => soma + i.preco_unitario * i.quantidade, 0),
              )}) some da tela e dos relatórios. Não dá pra desfazer — use só pra pedido de teste.`}
              confirmLabel="Excluir pedido"
              onCancel={() => setDeleteOrderTarget(null)}
              onConfirm={() => {
                excluirPedido(deleteOrderTarget, user?.id ?? null)
                setDeleteOrderTarget(null)
              }}
            />
          )}
        </>
      )}

      <ComandaPrint order={printOrder} />
    </div>
  )
}
