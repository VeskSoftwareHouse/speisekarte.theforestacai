import { supabase } from './supabaseClient'
import { capturarFalhas, lerFalhas, registrarFalha, type Falha } from './totemLog'

/**
 * Presença do totem em tempo real (Supabase Realtime Presence): o totem se
 * anuncia num canal e o painel da equipe escuta. Não grava nada no banco — se o
 * totem fecha ou perde a rede, some do canal sozinho. O canal é público, então
 * serve para diagnóstico, nunca para decidir algo sobre pagamento.
 */
export const TOTEM_CHANNEL = 'totem-status'

export interface TotemPresence {
  deviceId: string
  /** Quando a página foi aberta. */
  abertoEm: string
  /** Último sinal enviado. */
  enviadoEm: string
  tela: string
  janela: string
  navegador: string
  telaCheia: boolean
  atividade: string
  /** Falhas recentes registradas no aparelho (ausente em versões antigas). */
  falhas?: Falha[]
  /** Esta versão manda pulsos (um totem ainda não recarregado não manda). */
  pulsa?: boolean
}

const HEARTBEAT_MS = 20_000
/** Sinal curto de vida: é o que permite ao painel notar a queda em segundos. */
const PULSO_MS = 4_000
/** Sem pulso por este tempo, o painel considera o totem fora do ar. */
export const PULSO_LIMITE_MS = 10_000
export const PULSO_EVENTO = 'pulso'
const DEVICE_KEY = 'totem:deviceId'

let atividade = 'dashboard'
let publicar: (() => void) | null = null

/** A tela em que o cliente está; vai junto no próximo sinal. */
export function setTotemActivity(next: string) {
  atividade = next
  if (next === 'payment_failed') registrarFalha('pagamento', 'Pagamento não concluído (tela de falha mostrada ao cliente)')
  publicar?.()
}

function deviceId() {
  let id: string | null = null
  try {
    id = localStorage.getItem(DEVICE_KEY)
    if (!id) {
      id = Math.random().toString(36).slice(2, 8).toUpperCase()
      localStorage.setItem(DEVICE_KEY, id)
    }
  } catch {
    id = 'SEM-ID'
  }
  return id as string
}

export function announceTotem() {
  if (!document.documentElement.hasAttribute('data-totem')) return

  const id = deviceId()
  const abertoEm = new Date().toISOString()
  const criar = () => supabase.channel(TOTEM_CHANNEL, { config: { presence: { key: id } } })
  let channel = criar()
  let pronto = false

  publicar = () => {
    if (!pronto) return
    const info: TotemPresence = {
      deviceId: id,
      abertoEm,
      enviadoEm: new Date().toISOString(),
      tela: `${Math.round(screen.width * devicePixelRatio)} × ${Math.round(screen.height * devicePixelRatio)}`,
      janela: `${window.innerWidth} × ${window.innerHeight}`,
      navegador: `Chrome ${/Chrome\/(\d+)/.exec(navigator.userAgent)?.[1] ?? '?'}`,
      telaCheia: Boolean(document.fullscreenElement),
      atividade,
      falhas: lerFalhas(),
      pulsa: true,
    }
    void channel.track(info)
  }

  capturarFalhas(() => publicar?.())

  const assinar = () =>
    channel.subscribe((status) => {
      pronto = status === 'SUBSCRIBED'
      publicar?.()
    })
  assinar()

  setInterval(() => {
    // Fora do canal, `send` viraria uma requisição avulsa: não vale a pena.
    if (pronto && navigator.onLine) void channel.send({ type: 'broadcast', event: PULSO_EVENTO, payload: { deviceId: id } })
  }, PULSO_MS)

  // Quando a internet volta, a conexão antiga pode estar morta sem saber:
  // refazer o canal faz o totem reaparecer na hora.
  window.addEventListener('online', async () => {
    pronto = false
    await supabase.removeChannel(channel)
    channel = criar()
    assinar()
  })
  setInterval(() => publicar?.(), HEARTBEAT_MS)
}
