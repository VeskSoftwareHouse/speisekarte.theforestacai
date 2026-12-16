import { useCallback, useEffect, useState, type ReactNode } from 'react'
import {
  Activity, Battery, Check, Clock, Cpu, Fingerprint, Hash, Loader, Monitor, RefreshCw, Smartphone, Tablet, Tag,
  TriangleAlert, Wifi, type LucideIcon,
} from 'lucide-react'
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

/** Totem de balcão em perspectiva leve; a tela muda de cor com o estado. */
function TotemArt({ tom }: { tom: Tom }) {
  return (
    <svg viewBox="0 0 220 220" className={`device-art device-art--${tom}`} aria-hidden>
      <circle cx="110" cy="108" r="104" className="device-art__halo" />
      <ellipse cx="112" cy="207" rx="66" ry="8" className="device-art__shadow" />
      <path d="M98 140h28v58H98z" fill="#1d1a26" />
      <path d="M68 196h88l8 10H60z" fill="#24202f" />
      <rect x="84" y="201" width="56" height="3" rx="1.5" className="device-art__led" />
      <g transform="rotate(-4 110 90)">
        <rect x="62" y="14" width="98" height="150" rx="10" fill="#1d1a26" />
        <rect x="68" y="21" width="86" height="136" rx="4" className="device-art__screen" />
        <image href="/brand/logo.png" x="81" y="48" width="60" height="60" />
        <rect x="90" y="134" width="42" height="5" rx="2.5" fill="#fff" opacity="0.55" />
      </g>
    </svg>
  )
}

/** SumUp Solo: aparelho quadrado com tela. */
function ReaderArt({ tom }: { tom: Tom }) {
  return (
    <svg viewBox="0 0 220 220" className={`device-art device-art--${tom}`} aria-hidden>
      <circle cx="110" cy="108" r="104" className="device-art__halo" />
      <ellipse cx="112" cy="204" rx="62" ry="8" className="device-art__shadow" />
      <g transform="rotate(7 110 108)">
        <rect x="66" y="30" width="100" height="164" rx="20" fill="#0f0d15" />
        <rect x="58" y="26" width="100" height="164" rx="20" fill="#24202f" />
        <rect x="67" y="36" width="82" height="112" rx="10" className="device-art__screen" />
        <path d="M91 88a26 26 0 0 1 34 0M98 97a15 15 0 0 1 20 0" className="device-art__wave" />
        <circle cx="108" cy="108" r="4.5" fill="#fff" />
        <rect x="92" y="166" width="32" height="7" rx="3.5" fill="#fff" opacity="0.3" />
      </g>
    </svg>
  )
}

const ICONES: Record<string, LucideIcon> = {
  'Situação': Activity,
  'Tela do cliente': Monitor,
  'Último sinal': Clock,
  'Aberto desde': Clock,
  'Tela cheia': Tablet,
  'Resolução': Monitor,
  'Janela': Tablet,
  'Navegador': Cpu,
  'Identificação': Fingerprint,
  'Bateria': Battery,
  'Rede': Wifi,
  'Última atividade': Clock,
  'Nome': Tag,
  'Modelo': Smartphone,
  'Número de série': Hash,
  'Sistema': Cpu,
  'ID (final)': Fingerprint,
}

function Cabecalho({ icone: Icone, titulo, subtitulo, tom, selo }: {
  icone: LucideIcon
  titulo: string
  subtitulo: string
  tom: Tom
  selo: string
}) {
  return (
    <header>
      <span className="device-card__icon">
        <Icone size={26} strokeWidth={1.8} aria-hidden />
      </span>
      <div>
        <h2>{titulo}</h2>
        <p>{subtitulo}</p>
      </div>
      <Selo tom={tom}>{selo}</Selo>
    </header>
  )
}

function Selo({ tom, children }: { tom: Tom; children: ReactNode }) {
  return <span className={`device-badge device-badge--${tom}`}>{children}</span>
}

function Linhas({ dados }: { dados: [string, ReactNode][] }) {
  return (
    <dl className="device-facts">
      {dados.map(([rotulo, valor]) => {
        const Icone = ICONES[rotulo] ?? Tag
        return (
          <div key={rotulo}>
            <dt>
              <Icone size={17} strokeWidth={1.9} aria-hidden />
              {rotulo}
            </dt>
            <dd>{valor ?? '—'}</dd>
          </div>
        )
      })}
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
        <span className="connection__mark">
          {tomGeral === 'ok' ? <Check size={28} strokeWidth={3} aria-hidden />
            : tomGeral === 'ruim' ? <TriangleAlert size={26} strokeWidth={2.4} aria-hidden />
            : <Loader size={26} className="admin-spin" aria-hidden />}
        </span>
        <div>
          <strong>{resumo}</strong>
          <p>Maquininha consultada às {hora(consultadoEm)} · atualiza a cada 10 s</p>
          {erro && <p>Não foi possível consultar a maquininha: {erro}</p>}
        </div>
        <button type="button" className="connection__refresh" onClick={consultar} disabled={atualizando}>
          <RefreshCw size={18} aria-hidden className={atualizando ? 'admin-spin' : ''} /> Atualizar agora
        </button>
      </div>

      <div className="connection__devices">
        <section className="device-card">
          <Cabecalho
            icone={Tablet}
            titulo="Totem"
            subtitulo="Status do equipamento"
            tom={tomTotem}
            selo={{ ok: 'Conectado', ruim: 'Desconectado', espera: 'Verificando' }[tomTotem]}
          />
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

        <section className="device-card">
          <Cabecalho
            icone={Smartphone}
            titulo="Maquininha"
            subtitulo="SumUp Solo do totem"
            tom={tomLeitor}
            selo={{ ok: 'Conectada', ruim: 'Desconectada', espera: 'Verificando' }[tomLeitor]}
          />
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
