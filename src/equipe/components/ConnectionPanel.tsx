import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { supabase } from '@shared/supabaseClient'
import { TOTEM_CHANNEL, type TotemPresence } from '@shared/totemPresence'

interface Reader {
  papel: 'totem' | 'balanca'
  idFinal: string
  erro?: string
  nome?: string | null
  modelo?: string | null
  serie?: string | null
  pareamento?: string | null
  online?: boolean
  estado?: string | null
  bateria?: number | null
  rede?: string | null
  firmware?: string | null
  ultimaAtividade?: string | null
}

type Tom = 'ok' | 'ruim' | 'espera'

const POLL_MS = 10_000

const ATIVIDADE: Record<string, string> = {
  dashboard: 'No cardápio',
  summary: 'Conferindo o pedido',
  confirmation: 'Pedido confirmado',
  awaiting_tap: 'Aguardando o cartão',
  awaiting_twint_reader: 'Aguardando o TWINT',
  awaiting_twint: 'Aguardando o TWINT',
}

const ESTADO: Record<string, string> = {
  IDLE: 'Livre',
  SELECTING_TIP: 'Escolhendo gorjeta',
  WAITING_FOR_CARD: 'Aguardando cartão',
  WAITING_FOR_PIN: 'Aguardando PIN',
  WAITING_FOR_SIGNATURE: 'Aguardando assinatura',
  UPDATING_FIRMWARE: 'Atualizando o sistema',
}

function hora(iso?: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

/** Totem em pé visto de frente; a tela muda de cor com o estado. */
function TotemArt({ tom }: { tom: Tom }) {
  return (
    <svg viewBox="0 0 120 200" className={`device-art device-art--${tom}`} aria-hidden>
      <ellipse cx="60" cy="190" rx="42" ry="7" className="device-art__base" />
      <rect x="52" y="150" width="16" height="38" className="device-art__base" />
      <rect x="16" y="6" width="88" height="148" rx="9" className="device-art__body" />
      <rect x="22" y="14" width="76" height="130" rx="4" className="device-art__screen" />
      <rect x="32" y="26" width="56" height="8" rx="4" className="device-art__ink" />
      <rect x="32" y="44" width="25" height="34" rx="4" className="device-art__ink" />
      <rect x="63" y="44" width="25" height="34" rx="4" className="device-art__ink" />
      <rect x="32" y="84" width="25" height="34" rx="4" className="device-art__ink" />
      <rect x="63" y="84" width="25" height="34" rx="4" className="device-art__ink" />
      <rect x="32" y="126" width="56" height="10" rx="5" className="device-art__ink" />
    </svg>
  )
}

/** SumUp Solo: aparelho quadrado com tela. */
function ReaderArt({ tom }: { tom: Tom }) {
  return (
    <svg viewBox="0 0 120 200" className={`device-art device-art--${tom}`} aria-hidden>
      <rect x="14" y="44" width="92" height="124" rx="18" className="device-art__body" />
      <rect x="23" y="55" width="74" height="86" rx="8" className="device-art__screen" />
      <path d="M48 98a17 17 0 0 1 24 0M53 105a10 10 0 0 1 14 0" className="device-art__wave" />
      <circle cx="60" cy="113" r="3" className="device-art__ink" />
      <rect x="47" y="151" width="26" height="6" rx="3" className="device-art__ink" />
    </svg>
  )
}

function Selo({ tom, children }: { tom: Tom; children: ReactNode }) {
  return <span className={`device-badge device-badge--${tom}`}>{children}</span>
}

function Linhas({ dados }: { dados: [string, ReactNode][] }) {
  return (
    <dl className="device-facts">
      {dados.map(([rotulo, valor]) => (
        <div key={rotulo}>
          <dt>{rotulo}</dt>
          <dd>{valor ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function ConnectionPanel({ accessToken }: { accessToken: string }) {
  const [totems, setTotems] = useState<TotemPresence[]>([])
  const [canalOk, setCanalOk] = useState(false)
  const [vistoPorUltimo, setVistoPorUltimo] = useState<TotemPresence | null>(null)
  const [readers, setReaders] = useState<Reader[] | null>(null)
  const [consultadoEm, setConsultadoEm] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [atualizando, setAtualizando] = useState(false)

  useEffect(() => {
    const channel = supabase.channel(TOTEM_CHANNEL)
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<TotemPresence>()
        // Cada chave pode ter mais de um registro durante uma reconexão: vale o mais novo.
        const lista = Object.values(state).map((metas) =>
          metas.reduce((a, b) => (a.enviadoEm > b.enviadoEm ? a : b)),
        )
        setTotems(lista)
        if (lista.length > 0) setVistoPorUltimo(lista[0])
      })
      .subscribe((status) => setCanalOk(status === 'SUBSCRIBED'))
    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  const consultar = useCallback(async () => {
    setAtualizando(true)
    try {
      const res = await fetch('/api/device-status', { headers: { Authorization: `Bearer ${accessToken}` } })
      if (!res.ok) throw new Error(res.status === 401 ? 'Sessão expirada: saia e entre de novo.' : `Erro ${res.status}`)
      const data = (await res.json()) as { readers: Reader[]; consultadoEm: string }
      setReaders(data.readers)
      setConsultadoEm(data.consultadoEm)
      setErro(null)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Sem conexão com o servidor.')
    } finally {
      setAtualizando(false)
    }
  }, [accessToken])

  useEffect(() => {
    consultar()
    const id = setInterval(() => {
      if (!document.hidden) consultar()
    }, POLL_MS)
    return () => clearInterval(id)
  }, [consultar])

  const totem = totems[0] ?? null
  const info = totem ?? vistoPorUltimo
  const tomTotem: Tom = !canalOk ? 'espera' : totem ? 'ok' : 'ruim'

  const maquininha = readers?.find((r) => r.papel === 'totem') ?? null
  const outras = readers?.filter((r) => r.papel !== 'totem') ?? []
  // Se a consulta falhou, o que está na tela é velho: não dá para afirmar nada.
  const tomLeitor: Tom = erro || !readers ? 'espera' : maquininha?.online ? 'ok' : 'ruim'

  const tomGeral: Tom =
    tomTotem === 'ok' && tomLeitor === 'ok' ? 'ok' : tomTotem === 'ruim' || tomLeitor === 'ruim' ? 'ruim' : 'espera'
  const resumo = {
    ok: 'Tudo certo: o totem pode receber pagamentos.',
    espera: 'Verificando a conexão…',
    ruim:
      tomTotem === 'ruim' && tomLeitor === 'ruim'
        ? 'Totem e maquininha sem conexão.'
        : tomTotem === 'ruim'
          ? 'O totem não está respondendo.'
          : 'A maquininha está sem conexão: o pagamento no totem vai falhar.',
  }[tomGeral]

  const fatosLeitor = (r: Reader): [string, ReactNode][] => [
    ['Situação', r.online ? (ESTADO[r.estado ?? ''] ?? r.estado) : 'Desligada ou fora da tela API'],
    ['Bateria', r.bateria == null ? '—' : `${r.bateria}%${r.bateria < 20 ? ' — carregar' : ''}`],
    ['Rede', r.rede],
    ['Última atividade', hora(r.ultimaAtividade)],
    ['Nome', r.nome],
    ['Modelo', r.modelo],
    ['Número de série', r.serie],
    ['Sistema', r.firmware],
    ['ID (final)', r.idFinal],
  ]

  return (
    <main className="connection">
      <div className={`connection__summary connection__summary--${tomGeral}`} role="status">
        <strong>{resumo}</strong>
        <span>
          Maquininha consultada às {hora(consultadoEm)} · atualiza a cada 10 s
          <button type="button" className="btn btn-outline" onClick={consultar} disabled={atualizando}>
            <RefreshCw size={15} aria-hidden className={atualizando ? 'admin-spin' : ''} /> Atualizar agora
          </button>
        </span>
        {erro && <span>Não foi possível consultar a maquininha: {erro}</span>}
      </div>

      <div className="connection__devices">
        <section className="device-card">
          <header>
            <h2>Totem</h2>
            <Selo tom={tomTotem}>{{ ok: 'Conectado', ruim: 'Desconectado', espera: 'Verificando' }[tomTotem]}</Selo>
          </header>
          <TotemArt tom={tomTotem} />
          {info ? (
            <Linhas
              dados={[
                ['Tela do cliente', totem ? (ATIVIDADE[totem.atividade] ?? totem.atividade) : 'Sem sinal'],
                ['Último sinal', hora(info.enviadoEm)],
                ['Aberto desde', hora(info.abertoEm)],
                ['Tela cheia', info.telaCheia ? 'Sim' : 'Não'],
                ['Resolução', info.tela],
                ['Janela', info.janela],
                ['Navegador', info.navegador],
                ['Identificação', info.deviceId],
              ]}
            />
          ) : (
            <p className="device-card__hint">
              Nenhum sinal do totem. Confira se ele está ligado, na internet e com a página do cardápio aberta (depois
              de uma atualização, recarregue a página nele).
            </p>
          )}
          {totems.length > 1 && <p className="device-card__hint">{totems.length} telas em modo totem conectadas.</p>}
        </section>

        <div className={`connection__link connection__link--${tomGeral}`} aria-hidden>
          <span />
        </div>

        <section className="device-card">
          <header>
            <h2>Maquininha</h2>
            <Selo tom={tomLeitor}>{{ ok: 'Conectada', ruim: 'Desconectada', espera: 'Verificando' }[tomLeitor]}</Selo>
          </header>
          <ReaderArt tom={tomLeitor} />
          {maquininha?.erro && <p className="device-card__hint">{maquininha.erro}</p>}
          {maquininha && !maquininha.erro && <Linhas dados={fatosLeitor(maquininha)} />}
          {readers && !maquininha && <p className="device-card__hint">Nenhuma maquininha configurada no servidor.</p>}
          {tomLeitor === 'ruim' && (
            <p className="device-card__hint">
              Na Solo: ligue-a na tomada, confira o Wi-Fi e abra Verbindungen → API → Verbinden.
            </p>
          )}
        </section>
      </div>

      {outras.map((r) => (
        <section key={r.idFinal} className="device-card">
          <header>
            <h2>Maquininha da balança</h2>
            <Selo tom={r.online ? 'ok' : 'ruim'}>{r.online ? 'Conectada' : 'Desconectada'}</Selo>
          </header>
          {r.erro ? <p className="device-card__hint">{r.erro}</p> : <Linhas dados={fatosLeitor(r)} />}
        </section>
      ))}
    </main>
  )
}
