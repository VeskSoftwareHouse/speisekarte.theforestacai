import { useEffect, useRef, useState } from 'react'
import { Crown, Info, Plus } from 'lucide-react'
import type { MenuItemWithModifiers } from '@shared/types'
import { formatCHF } from '@shared/format'
import { useLanguage } from '../i18n/LanguageContext'
import { translatedField } from '../i18n/menuTranslations'
import { productPhoto } from '../photo'

/** O copo campeão do mês: o único card dourado do cardápio. */
export function useChampion(itemsByCategory: Record<string, MenuItemWithModifiers[]>) {
  return Object.values(itemsByCategory)
    .flat()
    .find((i) => i.campeao_mes)
}

/**
 * A frase do selo do campeão: a que a equipe escreveu no painel (traduzida para
 * o idioma da tela) ou, se estiver vazia, a frase padrão ("Becher des Monats").
 */
export function useChampionLabel() {
  const { lang, t } = useLanguage()
  return (item: MenuItemWithModifiers) =>
    translatedField(item.campeao_titulo_i18n ?? {}, lang, item.campeao_titulo ?? null)?.trim() || t('championLabel')
}

/** O nome do mês corrente no idioma da tela ("Dezember", "décembre"...). */
function useMonthName() {
  const { lang } = useLanguage()
  return new Date().toLocaleDateString(lang, { month: 'long' })
}

interface Props {
  item: MenuItemWithModifiers
  onOpen: (card: HTMLElement) => void
  /** Botão de ação (só onde dá para pedir). Sem ele, o card mostra só o preço. */
  withCta?: boolean
  onIngredients?: () => void
}

/** Duração da animação de saída do balão (bate com vt-fala-sai no CSS). */
const SAIDA_MS = 320
/** Se o áudio não tocar (sem som, bloqueado), o balão some depois disto. */
const BALAO_SEM_AUDIO_MS = 3000

export default function ChampionHero({ item, onOpen, withCta = true, onIngredients }: Props) {
  const { lang, t } = useLanguage()
  const [fala, setFala] = useState<string | null>(null)
  /** O balão some devagar: fica montado só o tempo da animação de saída. */
  const [saindo, setSaindo] = useState(false)
  const saiTimer = useRef<number | undefined>(undefined)
  const sumir = useRef<number | undefined>(undefined)
  const audio = useRef<HTMLAudioElement | null>(null)

  const calar = () => {
    window.clearTimeout(sumir.current)
    audio.current?.pause()
    audio.current = null
  }
  useEffect(
    () => () => {
      window.clearTimeout(saiTimer.current)
      calar()
    },
    [],
  )

  // Baixa as falas do idioma atual (~15 KB cada) de antemão: ao tocar, o
  // Tuco começa a falar sem esperar a rede.
  useEffect(() => {
    if (!withCta) return
    t('championQuips')
      .split('|')
      .forEach((_, i) => {
        const pre = new Audio(`/brand/voz-tuco/${lang}-${i}.mp3`)
        pre.preload = 'auto'
      })
    // t muda a cada render; só o idioma importa aqui.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, withCta])

  /** Onde dá para pedir, o Tuco comenta a escolha em voz alta (áudio gravado,
   * um por frase e idioma). O copo entra no pedido NA HORA do toque: a fala
   * corre em paralelo e nunca atrasa o pedido. */
  function escolher(card: HTMLElement) {
    onOpen(card)
    if (!withCta) return
    calar()
    window.clearTimeout(saiTimer.current)
    setSaindo(false)
    const frases = t('championQuips').split('|')
    const i = Math.floor(Math.random() * frases.length)
    setFala(frases[i])
    const esconder = () => {
      setSaindo(true)
      saiTimer.current = window.setTimeout(() => {
        setFala(null)
        setSaindo(false)
      }, SAIDA_MS)
    }
    try {
      const som = new Audio(`/brand/voz-tuco/${lang}-${i}.mp3`)
      audio.current = som
      som.onended = esconder
      som.onerror = () => {
        sumir.current = window.setTimeout(esconder, BALAO_SEM_AUDIO_MS)
      }
      som.play().catch(() => {
        sumir.current = window.setTimeout(esconder, BALAO_SEM_AUDIO_MS)
      })
    } catch {
      sumir.current = window.setTimeout(esconder, BALAO_SEM_AUDIO_MS)
    }
  }
  const month = useMonthName()
  const label = useChampionLabel()(item)
  const nome = translatedField(item.nome_i18n, lang, item.nome) ?? item.nome
  const desc = translatedField(item.descricao_i18n, lang, item.descricao)

  return (
    <section className={`champion${fala ? ' champion--falando' : ''}`}>
      <button type="button" className="champion__card" onClick={(e) => escolher(e.currentTarget)}>
        {/* O mês gravado em grande no ouro: muda sozinho a cada virada, e é ele
            que conta ao cliente que este copo é a novidade de agora. */}
        <span className="champion__month" aria-hidden>
          {month}
        </span>
        <div className="champion__text">
          <span className="champion__seal">
            <Crown size={16} strokeWidth={2.25} aria-hidden />
            {label}
          </span>
          <h2 className="champion__name">{nome}</h2>
          {desc && <p className="champion__desc">{desc}</p>}
          <div className="champion__foot">
            <span className="champion__price">{formatCHF(item.preco)}</span>
            {withCta && (
              <span className="champion__cta" aria-hidden>
                {t('championCta')}
                <Plus size={20} strokeWidth={2.75} />
              </span>
            )}
          </div>
        </div>
        {/* O Tuco de joinha ao lado do botão. O rodapé (preço e botão) fica mais
            estreito que a coluna, então o texto nunca passa por baixo dele. */}
        <img className="champion__tuco" src="/brand/tucano-joia.webp" alt="" width={150} height={165} decoding="async" />
        {fala && (
          <span className={`champion__fala${saindo ? ' champion__fala--sai' : ''}`} role="status">
            {fala}
          </span>
        )}
        <div className="champion__niche">
          <div className="champion__photo">
            {item.foto_url && <img {...productPhoto(item.foto_url)} alt={nome} />}
          </div>
          {/* O carimbo de campeão: o anel com o título gira devagar em volta da coroa. */}
          <span className="champion__stamp" aria-hidden>
            <svg className="champion__stamp-ring" viewBox="0 0 100 100">
              <defs>
                <path id="champion-ring" d="M50,50 m-37,0 a37,37 0 1,1 74,0 a37,37 0 1,1 -74,0" />
              </defs>
              <text>
                <textPath href="#champion-ring" textLength="230" lengthAdjust="spacing">
                  {`${label} ★ ${label} ★ `}
                </textPath>
              </text>
            </svg>
            <Crown className="champion__stamp-crown" size={30} strokeWidth={1.75} fill="currentColor" />
          </span>
        </div>
      </button>
      {onIngredients && (
        <button type="button" className="champion__ingredients" onClick={onIngredients}>
          <Info size={16} strokeWidth={2} aria-hidden />
          {t('ingredientsButton')}
        </button>
      )}
    </section>
  )
}
