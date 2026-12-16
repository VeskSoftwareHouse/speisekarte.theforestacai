import { useEffect, useState, type CSSProperties } from 'react'
import InstallApp from './InstallApp'
import AnimatedLogo from '../../mesa/components/AnimatedLogo'
import { ChartColumn, ChevronLeft, ClipboardList, LogOut, Menu, Package, Users, UtensilsCrossed, Wifi, X, type LucideIcon } from 'lucide-react'

export type PanelTab = 'pedidos' | 'cardapio' | 'estoque' | 'relatorios' | 'usuarios' | 'conexao'

/**
 * As telas do painel, lado a lado no topo. São destinos, não interruptores:
 * clicar em "Cardápio" leva ao cardápio, e a aba acesa diz onde a pessoa está.
 * Antes cada botão ligava e desligava a própria tela, e a única forma de voltar
 * ao quadro era um quarto botão que trocava de nome no meio do caminho.
 */
export const PANEL_TABS: { id: PanelTab; label: string; icon: LucideIcon }[] = [
  { id: 'pedidos', label: 'Pedidos', icon: ClipboardList },
  { id: 'cardapio', label: 'Cardápio', icon: UtensilsCrossed },
  { id: 'estoque', label: 'Estoque', icon: Package },
  { id: 'relatorios', label: 'Relatórios', icon: ChartColumn },
  { id: 'usuarios', label: 'Usuários', icon: Users },
  { id: 'conexao', label: 'Conexão', icon: Wifi },
]

/** Linha de apoio sob o título de cada seção. */
const SUBTITULOS: Record<PanelTab, string> = {
  pedidos: 'Acompanhe e avance os pedidos da cozinha',
  cardapio: 'Produtos, adicionais e gorjetas',
  estoque: 'Insumos, compras e movimentações',
  relatorios: 'Vendas, margem e faturamento',
  usuarios: 'Quem tem acesso ao painel',
  conexao: 'Totem e maquininha em tempo real',
}

/** Preferência de cada aparelho: menu aberto ou só com os ícones. */
const CHAVE_MENU = 'painel-menu-recolhido'

interface Props {
  tab: PanelTab
  onTabChange: (tab: PanelTab) => void
  /** Pedidos do dia que ainda não foram entregues. Só aparece na aba Pedidos. */
  activeCount: number
  connected: boolean
  connectionError?: string | null
  userName?: string
  userColor?: string
  userEmail?: string
  onSignOut: () => void
}

export default function PanelHeader({
  tab,
  onTabChange,
  activeCount,
  connected,
  connectionError,
  userName,
  userColor,
  userEmail,
  onSignOut,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false)
  const atual = PANEL_TABS.find((item) => item.id === tab) ?? PANEL_TABS[0]
  const IconeAtual = atual.icon
  const [recolhido, setRecolhido] = useState(() => localStorage.getItem(CHAVE_MENU) === '1')

  // A classe vai no <html> porque a largura do menu também move o conteúdo.
  useEffect(() => {
    document.documentElement.classList.toggle('side-collapsed', recolhido)
    localStorage.setItem(CHAVE_MENU, recolhido ? '1' : '0')
  }, [recolhido])

  return (
    <>
    {/* Menu lateral fixo nas telas largas; nas estreitas some e dá lugar ao
        botão de menu do topo (ver theme.css). */}
    <button
      type="button"
      className="side-toggle"
      onClick={() => setRecolhido((v) => !v)}
      aria-label={recolhido ? 'Expandir o menu' : 'Recolher o menu'}
      aria-expanded={!recolhido}
      title={recolhido ? 'Expandir o menu' : 'Recolher o menu'}
    >
      <ChevronLeft size={18} strokeWidth={2.5} aria-hidden />
    </button>

    <aside className="side-nav">
      <span className="side-nav__aurora" aria-hidden />

      <div className="side-nav__brand">
        <div className="side-nav__logo">
          <AnimatedLogo />
        </div>
      </div>

      <p className="side-nav__label">Menu</p>
      <nav aria-label="Seções do painel">
        {/* Um único destaque, que desliza até a aba escolhida. */}
        <span
          className="side-nav__slider"
          style={{ '--i': PANEL_TABS.findIndex((item) => item.id === tab) } as CSSProperties}
          aria-hidden
        />
        {PANEL_TABS.map(({ id, label, icon: Icon }, i) => (
          <button
            key={id}
            className={`side-nav__item ${tab === id ? 'side-nav__item--active' : ''}`}
            style={{ '--delay': `${80 + i * 60}ms` } as CSSProperties}
            aria-current={tab === id ? 'page' : undefined}
            title={recolhido ? label : undefined}
            onClick={() => onTabChange(id)}
          >
            <span className="side-nav__icon">
              <Icon size={19} strokeWidth={2} aria-hidden />
            </span>
            <span className="side-nav__text">{label}</span>
            {id === 'pedidos' && activeCount > 0 && <small key={activeCount}>{activeCount}</small>}
          </button>
        ))}
      </nav>

      <InstallApp className="side-nav__install" />

      {userEmail && (
        <div className="side-nav__user">
          <span className="side-nav__avatar" style={userColor ? { background: userColor } : undefined} aria-hidden>
            {(userName || userEmail).charAt(0).toUpperCase()}
            <i className={connected ? 'on' : 'off'} />
          </span>
          <span className="side-nav__who">
            <strong>{userName || userEmail.split('@')[0]}</strong>
            <small>{connected ? 'Ao vivo' : 'Sem conexão'}</small>
          </span>
          <button type="button" onClick={onSignOut} aria-label="Sair" title="Sair">
            <LogOut size={17} strokeWidth={2} aria-hidden />
          </button>
        </div>
      )}
    </aside>

    <header className="brand-banner">
      <img src="/brand/logo.png" alt="Forest Açaí" className="brand-banner__logo" />

      {/* a key refaz a entrada do ícone a cada troca de seção */}
      <span key={tab} className="page-icon" aria-hidden>
        <IconeAtual size={24} strokeWidth={2} />
      </span>

      <div className="brand-banner__info">
        {/* O título acompanha a aba: antes dizia "Pedidos" mesmo com o cardápio
            ocupando a tela inteira. */}
        <h1 className="brand-banner__value">
          {atual.label}
          {tab === 'pedidos' && activeCount > 0 && <small>{activeCount} ativos</small>}
        </h1>
        <p className="brand-banner__eyebrow">{SUBTITULOS[tab]}</p>
      </div>

      {/* Mesmos destinos do menu lateral, num menu que abre por cima nas telas
          estreitas — a troca acontece só no CSS, os dois convivem no DOM. */}
      <div className="banner-hamburger">
        <button
          className="banner-hamburger__toggle"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X size={20} strokeWidth={2} aria-hidden /> : <Menu size={20} strokeWidth={2} aria-hidden />}
        </button>
        {menuOpen && (
          <nav className="banner-hamburger__menu" aria-label="Seções do painel">
            {PANEL_TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className={`banner-hamburger__item ${tab === id ? 'banner-hamburger__item--active' : ''}`}
                aria-current={tab === id ? 'page' : undefined}
                onClick={() => {
                  onTabChange(id)
                  setMenuOpen(false)
                }}
              >
                <Icon size={18} strokeWidth={2} aria-hidden />
                {label}
              </button>
            ))}
          </nav>
        )}
      </div>

      <div className="banner-account">
        {/* Uma bolinha verde sozinha não diz o que significa; com a palavra ao
            lado, diz — e o vermelho passa a ser um aviso, não um enfeite. */}
        <span
          className="banner-status"
          title={connectionError ?? 'Pedidos novos aparecem sozinhos, sem recarregar a página'}
        >
          <span className={`realtime-dot ${connected ? 'realtime-dot--on' : 'realtime-dot--off'}`} />
          <span className="banner-status__label">{connected ? 'Ao vivo' : 'Sem conexão'}</span>
        </span>
        <InstallApp className="banner-install" />
        <button className="banner-signout" onClick={onSignOut} title={`Sair de ${userEmail ?? 'sua conta'}`}>
          <LogOut size={16} strokeWidth={2} aria-hidden />
          <span className="banner-signout__label">Sair</span>
        </button>
      </div>
    </header>

    {/* No celular, os destinos ficam numa barra fixa embaixo (ver mobile.css). */}
    <nav className="tabbar" aria-label="Seções do painel">
      {PANEL_TABS.map(({ id, label, icon: Icon }) => (
        <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => onTabChange(id)}>
          <span>
            <Icon size={19} strokeWidth={2} aria-hidden />
          </span>
          {label}
          {id === 'pedidos' && activeCount > 0 && <small>{activeCount}</small>}
        </button>
      ))}
    </nav>
    </>
  )
}
