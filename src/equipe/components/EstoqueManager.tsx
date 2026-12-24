import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  CheckCheck,
  ClipboardList,
  LayoutDashboard,
  Menu,
  Percent,
  Receipt,
  ShoppingCart,
  Skull,
  Truck,
  Wheat,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { Fornecedor, Imposto, Insumo, InventarioWithItens, MovimentacaoEstoque, OrderWithItems, PedidoCompraWithItens } from '@shared/types'
import { UNIDADE_LABEL } from '@shared/unidadeLabel'
import { formatQuantidade } from '@shared/formatQuantidade'
import { useFornecedorAdmin } from '../hooks/useFornecedorAdmin'
import { useInsumoAdmin } from '../hooks/useInsumoAdmin'
import { useComprasAdmin } from '../hooks/useComprasAdmin'
import { useEstoqueMovimentos } from '../hooks/useEstoqueMovimentos'
import { useInventarioAdmin } from '../hooks/useInventarioAdmin'
import { usePerdasAdmin } from '../hooks/usePerdasAdmin'
import { useFechamento } from '../hooks/useFechamento'
import { useFechamentoAutomatico } from '../hooks/useFechamentoAutomatico'
import { useImpostoAdmin } from '../hooks/useImpostoAdmin'
import FornecedorPanel from './FornecedorPanel'
import FornecedorFormModal from './FornecedorFormModal'
import InsumoPanel from './InsumoPanel'
import InsumoFormModal from './InsumoFormModal'
import CompraPanel from './CompraPanel'
import CompraFormModal from './CompraFormModal'
import MovimentacaoPanel from './MovimentacaoPanel'
import MovimentacaoFormModal from './MovimentacaoFormModal'
import InventarioPanel from './InventarioPanel'
import InventarioFormModal from './InventarioFormModal'
import PerdaPanel from './PerdaPanel'
import PerdaFormModal from './PerdaFormModal'
import FechamentoPanel from './FechamentoPanel'
import FechamentoPreviewModal from './FechamentoPreviewModal'
import VisaoGeralPanel from './VisaoGeralPanel'
import AjusteEstoqueModal from './AjusteEstoqueModal'
import RecibosPanel from './RecibosPanel'
import ImpostoPanel from './ImpostoPanel'
import ImpostoFormModal from './ImpostoFormModal'
import ConfirmDialog from './ConfirmDialog'
import DeleteBlockedDialog from './DeleteBlockedDialog'
import { DeleteBlockedError } from '../hooks/errors'

type DeleteTarget =
  | { kind: 'fornecedor'; item: Fornecedor }
  | { kind: 'insumo'; item: Insumo }
  | { kind: 'pedidoCompra'; item: PedidoCompraWithItens }
  | { kind: 'inventario'; item: InventarioWithItens }
  | { kind: 'imposto'; item: Imposto }

// Visão Geral, Fornecedores, Insumos, Compras, Movimentações, Inventário,
// Perdas, Fechamento, Impostos, Meus recibos — módulo completo do plano de estoque.
type Tab =
  | 'visaogeral'
  | 'fornecedores'
  | 'insumos'
  | 'compras'
  | 'movimentacoes'
  | 'inventario'
  | 'perdas'
  | 'fechamento'
  | 'impostos'
  | 'recibos'

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'visaogeral', label: 'Visão Geral', icon: LayoutDashboard },
  { id: 'fornecedores', label: 'Fornecedores', icon: Truck },
  { id: 'insumos', label: 'Insumos', icon: Wheat },
  { id: 'compras', label: 'Compras', icon: ShoppingCart },
  { id: 'movimentacoes', label: 'Movimentações', icon: ArrowLeftRight },
  { id: 'inventario', label: 'Inventário', icon: ClipboardList },
  { id: 'perdas', label: 'Perdas', icon: Skull },
  { id: 'fechamento', label: 'Fechamento', icon: CheckCheck },
  { id: 'impostos', label: 'Impostos', icon: Percent },
  { id: 'recibos', label: 'Meus recibos', icon: Receipt },
]

/** Inventário e Perdas ficam ocultos do menu por enquanto: o código e os dados continuam (a Visão Geral ainda usa as perdas), só não há atalho. */
const ABAS_OCULTAS: Tab[] = ['inventario', 'perdas']
const TABS_VISIVEIS = TABS.filter((t) => !ABAS_OCULTAS.includes(t.id))

interface Props {
  currentUserId: string
  accessToken: string
}

export default function EstoqueManager({ currentUserId, accessToken }: Props) {
  const {
    reload: reloadFornecedores,
    fornecedores,
    loading: fornecedoresLoading,
    error: fornecedoresError,
    createFornecedor,
    updateFornecedor,
    deleteFornecedor,
  } = useFornecedorAdmin()

  const { insumos, loading: insumosLoading, error: insumosError, createInsumo, updateInsumo, deleteInsumo } =
    useInsumoAdmin()

  const {
    reload: reloadCompras,
    pedidos,
    loading: comprasLoading,
    error: comprasError,
    createPedido,
    updatePedido,
    deletePedido,
    receberPedido,
    cancelarPedido,
  } = useComprasAdmin(currentUserId)

  const {
    movimentos,
    saldoPorInsumo,
    loading: movimentosLoading,
    error: movimentosError,
    lancarMovimentoManual,
    ajustarEstoque,
    apagarMovimento,
    reload: reloadMovimentos,
  } = useEstoqueMovimentos(currentUserId)

  const {
    inventarios,
    loading: inventariosLoading,
    error: inventariosError,
    criarEFinalizarInventario,
    deleteInventario,
  } = useInventarioAdmin(currentUserId)

  const { perdas, loading: perdasLoading, error: perdasError, lancarPerdaManual } = usePerdasAdmin(currentUserId)

  const {
    impostos,
    loading: impostosLoading,
    error: impostosError,
    createImposto,
    updateImposto,
    deleteImposto,
  } = useImpostoAdmin()

  const {
    orders: pedidosParaFechar,
    loading: fechamentoLoading,
    error: fechamentoError,
    calcularConsumo,
    fecharPedidos,
  } = useFechamento(currentUserId)
  const { ativo: fechamentoAutomatico, alternar: alternarFechamentoAutomatico } = useFechamentoAutomatico()

  const [tab, setTab] = useState<Tab>('visaogeral')
  const [menuOpen, setMenuOpen] = useState(false)
  const [fornecedorForm, setFornecedorForm] = useState<'new' | Fornecedor | null>(null)
  const [insumoForm, setInsumoForm] = useState<'new' | Insumo | null>(null)
  const [compraForm, setCompraForm] = useState<'new' | PedidoCompraWithItens | null>(null)
  const [movimentoForm, setMovimentoForm] = useState(false)
  const [ajusteEstoque, setAjusteEstoque] = useState<{ focoId: string | null } | null>(null)
  const [inventarioForm, setInventarioForm] = useState(false)
  const [perdaForm, setPerdaForm] = useState(false)
  const [impostoForm, setImpostoForm] = useState<'new' | Imposto | null>(null)
  const [fechamentoSelecionados, setFechamentoSelecionados] = useState<OrderWithItems[] | null>(null)
  const [movimentoApagar, setMovimentoApagar] = useState<MovimentacaoEstoque | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  // Fornecedor com pedido de compra já registrado não pode ser excluído (FK
  // em pedidos_compra) — ver DeleteBlockedError. Oferece desativar em vez
  // de só mostrar o erro puro do Postgres.
  const [fornecedorBlocked, setFornecedorBlocked] = useState<Fornecedor | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const fornecedoresById = useMemo(() => {
    const map: Record<string, Fornecedor> = {}
    for (const f of fornecedores) map[f.id] = f
    return map
  }, [fornecedores])

  const insumosAtivos = useMemo(
    () => insumos.filter((i) => i.ativo).map((i) => ({ id: i.id, nome: i.nome, unidade: i.unidade })),
    [insumos],
  )

  const insumosById = useMemo(() => {
    const map: Record<string, Insumo> = {}
    for (const i of insumos) map[i.id] = i
    return map
  }, [insumos])

  async function handleDeleteConfirmed() {
    if (!deleteTarget) return
    setActionError(null)
    try {
      if (deleteTarget.kind === 'fornecedor') await deleteFornecedor(deleteTarget.item.id)
      else if (deleteTarget.kind === 'insumo') await deleteInsumo(deleteTarget.item.id)
      else if (deleteTarget.kind === 'pedidoCompra') await deletePedido(deleteTarget.item.id)
      else if (deleteTarget.kind === 'inventario') await deleteInventario(deleteTarget.item.id)
      else await deleteImposto(deleteTarget.item.id)
      setDeleteTarget(null)
    } catch (err) {
      if (err instanceof DeleteBlockedError && deleteTarget.kind === 'fornecedor') {
        setFornecedorBlocked(deleteTarget.item)
      } else {
        setActionError(err instanceof Error ? err.message : 'Não foi possível excluir.')
      }
      setDeleteTarget(null)
    }
  }

  async function handleDeactivateFornecedor(fornecedor: Fornecedor) {
    setActionError(null)
    try {
      await updateFornecedor(fornecedor.id, {
        nome: fornecedor.nome,
        contato: fornecedor.contato,
        telefone: fornecedor.telefone,
        email: fornecedor.email,
        observacoes: fornecedor.observacoes,
        ativo: false,
      })
      setFornecedorBlocked(null)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Não foi possível desativar.')
    }
  }

  async function handleReceive(pedido: PedidoCompraWithItens) {
    setActionError(null)
    try {
      await receberPedido(pedido)
      await reloadMovimentos()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Não foi possível confirmar o recebimento.')
    }
  }

  async function handleCancel(pedido: PedidoCompraWithItens) {
    setActionError(null)
    try {
      await cancelarPedido(pedido.id)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Não foi possível cancelar.')
    }
  }

  return (
    <main className="menu-manager">
      <div className="menu-manager__tabs menu-manager__tabs--estoque">
        {TABS_VISIVEIS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={`menu-manager__tab ${tab === id ? 'menu-manager__tab--active' : ''}`}
            onClick={() => setTab(id)}
          >
            <Icon size={16} strokeWidth={2} aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {/* Mesmas abas de cima, só que num menu que abre por cima em telas
          estreitas — abas demais lado a lado não cabem nem rolando direito. */}
      <div className="submenu-hamburger">
        <button
          className="submenu-hamburger__toggle"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label={menuOpen ? 'Fechar menu de seções' : 'Abrir menu de seções'}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X size={16} strokeWidth={2} aria-hidden /> : <Menu size={16} strokeWidth={2} aria-hidden />}
          {TABS.find((t) => t.id === tab)?.label}
        </button>
        {menuOpen && (
          <nav className="submenu-hamburger__menu" aria-label="Seções do estoque">
            {TABS_VISIVEIS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className={`submenu-hamburger__item ${tab === id ? 'submenu-hamburger__item--active' : ''}`}
                onClick={() => {
                  setTab(id)
                  setMenuOpen(false)
                }}
              >
                <Icon size={16} strokeWidth={2} aria-hidden />
                {label}
              </button>
            ))}
          </nav>
        )}
      </div>

      {tab === 'fornecedores' && fornecedoresError && (
        <p className="equipe-app__error">Erro ao carregar fornecedores: {fornecedoresError}</p>
      )}
      {tab === 'insumos' && insumosError && <p className="equipe-app__error">Erro ao carregar insumos: {insumosError}</p>}
      {tab === 'compras' && comprasError && <p className="equipe-app__error">Erro ao carregar compras: {comprasError}</p>}
      {tab === 'movimentacoes' && movimentosError && (
        <p className="equipe-app__error">Erro ao carregar movimentações: {movimentosError}</p>
      )}
      {tab === 'inventario' && inventariosError && (
        <p className="equipe-app__error">Erro ao carregar inventários: {inventariosError}</p>
      )}
      {tab === 'perdas' && perdasError && <p className="equipe-app__error">Erro ao carregar perdas: {perdasError}</p>}
      {tab === 'fechamento' && fechamentoError && (
        <p className="equipe-app__error">Erro ao carregar pedidos: {fechamentoError}</p>
      )}
      {tab === 'impostos' && impostosError && (
        <p className="equipe-app__error">Erro ao carregar impostos: {impostosError}</p>
      )}
      {actionError && (
        <p className="equipe-app__error" role="alert">
          {actionError}
        </p>
      )}

      {tab === 'visaogeral' && (insumosLoading || movimentosLoading || perdasLoading || comprasLoading || impostosLoading) && (
        <p className="equipe-app__status">Carregando visão geral…</p>
      )}
      {tab === 'visaogeral' &&
        !(insumosLoading || movimentosLoading || perdasLoading || comprasLoading || impostosLoading) && (
        <VisaoGeralPanel
          insumos={insumos}
          saldoPorInsumo={saldoPorInsumo}
          movimentos={movimentos}
          perdas={perdas}
          pedidosCompra={pedidos}
          impostos={impostos}
          onAjustar={(focoId) => setAjusteEstoque({ focoId })}
        />
      )}

      {tab === 'fornecedores' && fornecedoresLoading && <p className="equipe-app__status">Carregando fornecedores…</p>}
      {tab === 'fornecedores' && !fornecedoresLoading && (
        <div className="menu-manager__wide">
          <FornecedorPanel
            fornecedores={fornecedores}
            onAdd={() => setFornecedorForm('new')}
            onEdit={(f) => setFornecedorForm(f)}
            onDelete={(f) => setDeleteTarget({ kind: 'fornecedor', item: f })}
          />
        </div>
      )}

      {tab === 'insumos' && insumosLoading && <p className="equipe-app__status">Carregando insumos…</p>}
      {tab === 'insumos' && !insumosLoading && (
        <div className="menu-manager__wide">
          <InsumoPanel
            insumos={insumos}
            saldoPorInsumo={saldoPorInsumo}
            onAdd={() => setInsumoForm('new')}
            onEdit={(i) => setInsumoForm(i)}
            onDelete={(i) => setDeleteTarget({ kind: 'insumo', item: i })}
          />
        </div>
      )}

      {tab === 'compras' && comprasLoading && <p className="equipe-app__status">Carregando compras…</p>}
      {tab === 'compras' && !comprasLoading && (
        <div className="menu-manager__wide">
          <CompraPanel
            pedidos={pedidos}
            fornecedoresById={fornecedoresById}
            insumosById={insumosById}
            impostos={impostos}
            onAdd={() => setCompraForm('new')}
            onEdit={(p) => setCompraForm(p)}
            onReceive={handleReceive}
            onCancel={handleCancel}
            onDelete={(p) => setDeleteTarget({ kind: 'pedidoCompra', item: p })}
          />
        </div>
      )}

      {tab === 'movimentacoes' && movimentosLoading && <p className="equipe-app__status">Carregando movimentações…</p>}
      {tab === 'movimentacoes' && !movimentosLoading && (
        <div className="menu-manager__wide">
          <MovimentacaoPanel
            insumos={insumos}
            saldoPorInsumo={saldoPorInsumo}
            movimentos={movimentos}
            onAdd={() => setMovimentoForm(true)}
            onDelete={setMovimentoApagar}
          />
        </div>
      )}

      {tab === 'inventario' && inventariosLoading && <p className="equipe-app__status">Carregando inventários…</p>}
      {tab === 'inventario' && !inventariosLoading && (
        <div className="menu-manager__wide">
          <InventarioPanel
            inventarios={inventarios}
            onAdd={() => setInventarioForm(true)}
            onDelete={(inv) => setDeleteTarget({ kind: 'inventario', item: inv })}
          />
        </div>
      )}

      {tab === 'perdas' && perdasLoading && <p className="equipe-app__status">Carregando perdas…</p>}
      {tab === 'perdas' && !perdasLoading && (
        <div className="menu-manager__wide">
          <PerdaPanel perdas={perdas} insumosById={insumosById} onAdd={() => setPerdaForm(true)} />
        </div>
      )}

      {tab === 'fechamento' && fechamentoLoading && <p className="equipe-app__status">Carregando pedidos…</p>}
      {tab === 'fechamento' && !fechamentoLoading && (
        <div className="menu-manager__wide">
          <FechamentoPanel
            orders={pedidosParaFechar}
            onCloseSelected={setFechamentoSelecionados}
            fechamentoAutomatico={fechamentoAutomatico}
            onToggleFechamentoAutomatico={alternarFechamentoAutomatico}
          />
        </div>
      )}

      {tab === 'impostos' && impostosLoading && <p className="equipe-app__status">Carregando impostos…</p>}
      {tab === 'impostos' && !impostosLoading && (
        <div className="menu-manager__wide">
          <ImpostoPanel
            impostos={impostos}
            insumosById={insumosById}
            onAdd={() => setImpostoForm('new')}
            onEdit={(i) => setImpostoForm(i)}
            onDelete={(i) => setDeleteTarget({ kind: 'imposto', item: i })}
          />
        </div>
      )}

      {tab === 'recibos' && (
        <div className="menu-manager__wide">
          <RecibosPanel
            accessToken={accessToken}
            userId={currentUserId}
            insumos={insumosAtivos}
            onEstoqueMudou={async () => {
              await Promise.all([reloadFornecedores(), reloadCompras(), reloadMovimentos()])
            }}
          />
        </div>
      )}

      {fornecedorForm && (
        <FornecedorFormModal
          fornecedor={fornecedorForm === 'new' ? null : fornecedorForm}
          onClose={() => setFornecedorForm(null)}
          onSave={async (input) => {
            if (fornecedorForm === 'new') await createFornecedor(input)
            else await updateFornecedor(fornecedorForm.id, input)
          }}
        />
      )}

      {insumoForm && (
        <InsumoFormModal
          insumo={insumoForm === 'new' ? null : insumoForm}
          proximaOrdem={insumos.length ? Math.max(...insumos.map((i) => i.ordem)) + 1 : 1}
          onClose={() => setInsumoForm(null)}
          onSave={async (input) => {
            if (insumoForm === 'new') await createInsumo(input)
            else await updateInsumo(insumoForm.id, input)
          }}
        />
      )}

      {compraForm && (
        <CompraFormModal
          pedido={compraForm === 'new' ? null : compraForm}
          insumos={insumos}
          impostos={impostos}
          saldoPorInsumo={saldoPorInsumo}
          onClose={() => setCompraForm(null)}
          onSave={async (input, itens) => {
            if (compraForm === 'new') {
              await createPedido(input, itens)
              // A compra já nasce recebida: o saldo e as movimentações mudaram.
              await reloadMovimentos()
            }
            else await updatePedido(compraForm.id, input, itens)
          }}
        />
      )}

      {ajusteEstoque && (
        <AjusteEstoqueModal
          insumos={insumos}
          saldoPorInsumo={saldoPorInsumo}
          focoId={ajusteEstoque.focoId}
          onClose={() => setAjusteEstoque(null)}
          onSave={ajustarEstoque}
        />
      )}

      {movimentoForm && (
        <MovimentacaoFormModal insumos={insumos} onClose={() => setMovimentoForm(false)} onSave={lancarMovimentoManual} />
      )}

      {inventarioForm && (
        <InventarioFormModal
          insumos={insumos}
          saldoPorInsumo={saldoPorInsumo}
          onClose={() => setInventarioForm(false)}
          onSave={async (observacoes, itens) => {
            await criarEFinalizarInventario(observacoes, itens)
            await reloadMovimentos()
          }}
        />
      )}

      {perdaForm && (
        <PerdaFormModal
          insumos={insumos}
          onClose={() => setPerdaForm(false)}
          onSave={async (input) => {
            await lancarPerdaManual(input)
            await reloadMovimentos()
          }}
        />
      )}

      {impostoForm && (
        <ImpostoFormModal
          imposto={impostoForm === 'new' ? null : impostoForm}
          insumos={insumos}
          onClose={() => setImpostoForm(null)}
          onSave={async (input) => {
            if (impostoForm === 'new') await createImposto(input)
            else await updateImposto(impostoForm.id, input)
          }}
        />
      )}

      {fechamentoSelecionados && (
        <FechamentoPreviewModal
          selecionados={fechamentoSelecionados}
          insumos={insumos}
          calcularConsumo={calcularConsumo}
          onClose={() => setFechamentoSelecionados(null)}
          onConfirm={async () => {
            await fecharPedidos(fechamentoSelecionados)
            await reloadMovimentos()
          }}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={
            deleteTarget.kind === 'fornecedor'
              ? 'Excluir fornecedor?'
              : deleteTarget.kind === 'insumo'
                ? 'Excluir insumo?'
                : deleteTarget.kind === 'pedidoCompra'
                  ? 'Excluir pedido de compra?'
                  : deleteTarget.kind === 'inventario'
                    ? 'Excluir inventário?'
                    : 'Excluir imposto?'
          }
          message={
            deleteTarget.kind === 'fornecedor'
              ? `"${deleteTarget.item.nome}" será removido. Essa ação não pode ser desfeita.`
              : deleteTarget.kind === 'insumo'
                ? `"${deleteTarget.item.nome}" será removido, junto com qualquer vínculo em composições de produto ou misturas. Essa ação não pode ser desfeita.`
                : deleteTarget.kind === 'pedidoCompra'
                  ? deleteTarget.item.status === 'recebido'
                    ? 'Este pedido já foi recebido — excluir aqui NÃO desfaz a entrada no estoque, ela continua registrada nas movimentações. Essa ação não pode ser desfeita.'
                    : 'Este pedido será removido. Essa ação não pode ser desfeita.'
                  : deleteTarget.kind === 'inventario'
                    ? 'Excluir aqui NÃO desfaz os ajustes de estoque nem as perdas geradas por esta contagem — eles continuam registrados. Essa ação não pode ser desfeita.'
                    : `"${deleteTarget.item.nome}" será removido. Essa ação não pode ser desfeita.`
          }
          onConfirm={handleDeleteConfirmed}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {movimentoApagar && (
        <ConfirmDialog
          title="Apagar movimentação?"
          message={`${insumosById[movimentoApagar.insumo_id]?.nome ?? 'Insumo'}: ${movimentoApagar.quantidade > 0 ? '+' : ''}${formatQuantidade(movimentoApagar.quantidade)} ${insumosById[movimentoApagar.insumo_id] ? UNIDADE_LABEL[insumosById[movimentoApagar.insumo_id].unidade] : ''}. O saldo do insumo será recalculado sem este lançamento. ${movimentoApagar.origem_tipo ? 'Ele veio de uma compra ou recibo: a compra continua registrada, só esta entrada some do estoque. ' : ''}Essa ação não pode ser desfeita.`}
          confirmLabel="Apagar"
          onCancel={() => setMovimentoApagar(null)}
          onConfirm={async () => {
            const mov = movimentoApagar
            setMovimentoApagar(null)
            setActionError(null)
            try {
              await apagarMovimento(mov.id)
            } catch (err) {
              setActionError(err instanceof Error ? err.message : 'Não foi possível apagar a movimentação.')
            }
          }}
        />
      )}

      {fornecedorBlocked && (
        <DeleteBlockedDialog
          title="Não é possível excluir"
          message={`"${fornecedorBlocked.nome}" já tem pedido de compra registrado, então não pode ser excluído — isso quebraria o histórico de compras. Você pode desativá-lo em vez disso: ele some da lista de fornecedores ativos, mas o histórico continua intacto.`}
          actionLabel={fornecedorBlocked.ativo ? 'Desativar fornecedor' : undefined}
          onAction={fornecedorBlocked.ativo ? () => handleDeactivateFornecedor(fornecedorBlocked) : undefined}
          onClose={() => setFornecedorBlocked(null)}
        />
      )}
    </main>
  )
}
