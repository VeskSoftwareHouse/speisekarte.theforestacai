import { RealtimeClient, type RealtimeChannel } from '@supabase/supabase-js'
import { realtimeConfig } from './supabaseClient'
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
/** Pedido do painel ("Reparar conexão"): o totem recarrega a página quando está livre. */
export const REPARAR_EVENTO = 'reparar'
/** Tanto tempo sem o servidor confirmar um pulso e o totem refaz a conexão. */
const RELIGAR_MS = 20_000
const DEVICE_KEY = 'totem:deviceId'

let atividade = 'dashboard'
let publicar: (() => void) | null = null
/** Reparo pedido enquanto um cliente usava o totem: vale quando voltar ao cardápio. */
let repararDepois = false

/** A tela em que o cliente está; vai junto no próximo sinal. */
export function setTotemActivity(next: string) {
  atividade = next
  if (repararDepois && next === 'dashboard') location.reload()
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
  // Conexão só do totem, descartável: quando a internet cai, a antiga pode
  // ficar morta sem avisar, e reaproveitá-la deixava o totem mudo para o
  // painel enquanto continuava vendendo. Refazer do zero não depende dela.
  let client: RealtimeClient | null = null
  let channel: RealtimeChannel | null = null
  let pronto = false
  let ultimoOk = 0

  publicar = () => {
    if (!pronto || !channel) return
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

  const ligar = () => {
    channel?.teardown()
    void client?.disconnect()
    pronto = false
    ultimoOk = Date.now()
    client = new RealtimeClient(realtimeConfig.url, { params: { apikey: realtimeConfig.anonKey } })
    const canal = client.channel(TOTEM_CHANNEL, { config: { presence: { key: id }, broadcast: { ack: true } } })
    channel = canal
    canal.on('broadcast', { event: REPARAR_EVENTO }, () => {
      // Nunca recarrega com cliente no meio de um pagamento.
      if (atividade === 'dashboard') location.reload()
      else repararDepois = true
    })
    canal.subscribe((status) => {
      if (canal !== channel) return
      pronto = status === 'SUBSCRIBED'
      publicar?.()
    })
  }

  capturarFalhas(() => publicar?.())
  ligar()

  setInterval(async () => {
    if (!navigator.onLine) return
    // Fora do canal, `send` viraria uma requisição avulsa: não vale a pena.
    if (pronto && channel?.state === 'joined') {
      const resposta = await channel.send({ type: 'broadcast', event: PULSO_EVENTO, payload: { deviceId: id } })
      if (resposta === 'ok') ultimoOk = Date.now()
    }
    if (Date.now() - ultimoOk > RELIGAR_MS) ligar()
  }, PULSO_MS)

  window.addEventListener('online', ligar)
  setInterval(() => publicar?.(), HEARTBEAT_MS)
}
