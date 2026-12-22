import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Activity, Battery, Check, Clock, Cpu, Fingerprint, Hash, Link2, Loader, Monitor, RefreshCw, Smartphone, Tablet, Tag,
  TriangleAlert, Wifi, Wrench, type LucideIcon,
} from 'lucide-react'
import { supabase } from '@shared/supabaseClient'
import { PULSO_EVENTO, PULSO_LIMITE_MS, REPARAR_EVENTO, TOTEM_CHANNEL, type TotemPresence } from '@shared/totemPresence'
import { diagnosticar, type Reader } from '../diagnostico'
import DiagnosticPanel, { type Evento } from './DiagnosticPanel'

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

/** O que o painel lembra neste aparelho entre uma visita e outra à aba. */
const MEMORIA = 'painel-conexao'

interface Memoria {
  eventos: Evento[]
  totemVisto: TotemPresence | null
  bateria: number | null
}

function lerMemoria(): Memoria {
  try {
    return { eventos: [], totemVisto: null, bateria: null, ...JSON.parse(localStorage.getItem(MEMORIA) ?? '{}') }
  } catch {
    return { eventos: [], totemVisto: null, bateria: null }
  }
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
  'Pareamento': Link2,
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
  const [presentes, setTotems] = useState<TotemPresence[]>([])
  /** Quando este painel ouviu cada totem pela última vez (relógio do painel). */
  const sinais = useRef<Record<string, { em: number; enviadoEm?: string }>>({})
  const [agora, setAgora] = useState(Date.now)
  const [canalOk, setCanalOk] = useState(false)
  const [memoria, setMemoria] = useState(lerMemoria)
  const vistoPorUltimo = memoria.totemVisto
  const [falhasServidor, setFalhasServidor] = useState<{ em: string; texto: string }[]>([])
  const [saude, setSaude] = useState<Record<string, string> | null>(null)
  const [online, setOnline] = useState(() => navigator.onLine)
  const anterior = useRef<Record<string, boolean>>({})
  const [readers, setReaders] = useState<Reader[] | null>(null)
  const [consultadoEm, setConsultadoEm] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [atualizando, setAtualizando] = useState(false)
  const [reparando, setReparando] = useState(false)
  const [resultadoReparo, setResultadoReparo] = useState<string | null>(null)
  const canalRef = useRef<ReturnType<typeof supabase.channel> | null>(null)

  useEffect(() => {
    const channel = supabase.channel(TOTEM_CHANNEL)
    canalRef.current = channel
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<TotemPresence>()
        // Cada chave pode ter mais de um registro durante uma reconexão: vale o mais novo.
        const lista = Object.values(state).map((metas) =>
          metas.reduce((a, b) => (a.enviadoEm > b.enviadoEm ? a : b)),
        )
        for (const t of lista) {
          // Só conta como sinal novo se o totem realmente mandou algo novo.
          if (sinais.current[t.deviceId]?.enviadoEm !== t.enviadoEm) {
            sinais.current[t.deviceId] = { em: Date.now(), enviadoEm: t.enviadoEm }
          }
        }
        setTotems(lista)
        setAgora(Date.now())
      })
      .on('broadcast', { event: PULSO_EVENTO }, ({ payload }) => {
        const id = String(payload?.deviceId ?? '')
        sinais.current[id] = { ...sinais.current[id], em: Date.now() }
        setAgora(Date.now())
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
      const data = (await res.json()) as { readers: Reader[]; falhas?: { em: string; texto: string }[]; consultadoEm: string }
      setReaders(data.readers)
      setFalhasServidor(data.falhas ?? [])
      const bateria = data.readers.find((r) => r.papel === 'totem')?.bateria
      if (bateria != null) setMemoria((m) => ({ ...m, bateria }))
      setConsultadoEm(data.consultadoEm)
      setErro(null)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Sem conexão com o servidor.')
    } finally {
      setAtualizando(false)
    }
  }, [accessToken])

  /**
   * Tenta consertar de uma vez: manda a maquininha largar cobrança pendurada,
   * pede ao totem para recarregar a página (só se ninguém estiver pagando) e
   * refaz as consultas deste painel.
   */
  const reparar = async () => {
    setReparando(true)
    setResultadoReparo(null)
    const passos: string[] = []
    try {
      const livre = !totem || totem.atividade === 'dashboard'
      if (livre) {
        try {
          const res = await fetch('/api/reset-reader', { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } })
          const d = (await res.json().catch(() => null)) as { ok?: boolean } | null
          passos.push(d?.ok ? 'Maquininha reiniciada.' : 'Maquininha já estava livre.')
        } catch {
          passos.push('Não consegui falar com a maquininha.')
        }
      } else {
        passos.push('Um cliente está usando o totem: a maquininha foi deixada em paz.')
      }
      if (totem) {
        const r = await canalRef.current?.send({ type: 'broadcast', event: REPARAR_EVENTO, payload: {} })
        passos.push(
          r !== 'ok' ? 'Não consegui avisar o totem.' : livre ? 'Totem recarregando a página.' : 'Totem recarrega assim que o cliente terminar.',
        )
      } else {
        passos.push('O totem não está respondendo: recarregue a página nele ou confira internet e energia.')
      }
      await consultar()
      fetch('/api/health').then((r) => (r.ok ? r.json() : null)).then(setSaude).catch(() => setSaude(null))
    } finally {
      setResultadoReparo(passos.join(' '))
      setReparando(false)
    }
  }

  useEffect(() => {
    consultar()
    const id = setInterval(() => {
      if (!document.hidden) consultar()
    }, POLL_MS)
    return () => clearInterval(id)
  }, [consultar])

  useEffect(() => {
    const mudou = () => setOnline(navigator.onLine)
    window.addEventListener('online', mudou)
    window.addEventListener('offline', mudou)
    return () => {
      window.removeEventListener('online', mudou)
      window.removeEventListener('offline', mudou)
    }
  }, [])

  useEffect(() => {
    const ler = () =>
      fetch('/api/health')
        .then((r) => (r.ok ? r.json() : null))
        .then(setSaude)
        .catch(() => setSaude(null))
    ler()
    const id = setInterval(ler, 60_000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(MEMORIA, JSON.stringify(memoria))
    } catch {
      /* sem espaço ou bloqueado: o registro vale só enquanto a aba está aberta */
    }
  }, [memoria])

  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const totems = presentes
    .filter((t) => !t.pulsa || agora - (sinais.current[t.deviceId]?.em ?? 0) < PULSO_LIMITE_MS)
    .map((t) => ({ ...t, enviadoEm: new Date(sinais.current[t.deviceId]?.em ?? agora).toISOString() }))
  const totem = totems[0] ?? null

  useEffect(() => {
    if (totem) setMemoria((m) => ({ ...m, totemVisto: totem }))
  }, [totem?.enviadoEm])
  const info = totem ?? vistoPorUltimo
  const tomTotem: Tom = !canalOk || !online ? 'espera' : totem ? 'ok' : 'ruim'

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

  const { problemas, verificacoes } = diagnosticar({
    online,
    canalOk: canalOk && online,
    erroConsulta: erro,
    saude,
    totem,
    totemVisto: memoria.totemVisto,
    telas: totems.length,
    readers,
    ultimaBateria: memoria.bateria,
  })

  // Cada problema que aparece ou some vira uma linha no registro do painel.
  const chaves = problemas.map((p) => `${p.id}|${p.titulo}`).join('\n')
  const conhecido = !!readers && !!saude
  useEffect(() => {
    if (!conhecido) return
    const agora = new Date().toISOString()
    const atuais: Record<string, boolean> = Object.fromEntries(chaves.split('\n').filter(Boolean).map((k) => [k, true]))
    const novos: Evento[] = [
      ...Object.keys(atuais).filter((k) => !anterior.current[k]).map((k) => ({ em: agora, origem: 'Painel' as const, texto: k.split('|')[1] })),
      ...Object.keys(anterior.current).filter((k) => !atuais[k]).map((k) => ({ em: agora, origem: 'Painel' as const, texto: `Resolvido: ${k.split('|')[1]}` })),
    ]
    anterior.current = atuais
    if (novos.length) setMemoria((m) => ({ ...m, eventos: [...novos, ...m.eventos].slice(0, 80) }))
  }, [chaves, conhecido])

  const eventos: Evento[] = [
    ...memoria.eventos,
    ...(info?.falhas ?? []).map((f) => ({ em: f.em, origem: 'Totem' as const, texto: f.texto, vezes: f.vezes })),
    ...falhasServidor.map((f) => ({ em: f.em, origem: 'Servidor' as const, texto: f.texto })),
  ].sort((a, b) => b.em.localeCompare(a.em))

  // Quedas que voltaram sozinhas na última hora (vistas com esta aba aberta).
  const quedas = memoria.eventos.filter(
    (e) => /^Resolvido: Maquininha (sem conexão|apagada)/.test(e.texto) && Date.now() - Date.parse(e.em) < 3_600_000,
  ).length

  const pareamento = (r: Reader): [Tom, string] => {
    if (r.pareamento === 'expired') return ['ruim', 'Expirado: parear de novo']
    if (r.pareamento === 'processing') return ['espera', 'Em andamento']
    if (r.pareamento !== 'paired') return ['espera', 'Não informado pela SumUp']
    if (!r.online) return ['ruim', 'Pareada, mas sem conexão agora']
    if (r.papel === 'totem' && quedas >= 2) return ['espera', `Ativo, mas instável: ${quedas} quedas na última hora`]
    return ['ok', 'Ativo e estável']
  }

  const fatosLeitor = (r: Reader): [string, ReactNode][] => [
    ['Pareamento', <Selo tom={pareamento(r)[0]}>{pareamento(r)[1]}</Selo>],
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
          {resultadoReparo && <p role="status">{resultadoReparo}</p>}
        </div>
        <div className="connection__actions">
          <button
            type="button"
            className={`connection__refresh connection__repair${tomGeral === 'ruim' || problemas.length ? ' connection__repair--destaque' : ''}`}
            onClick={reparar}
            disabled={reparando}
          >
            <Wrench size={18} aria-hidden className={reparando ? 'admin-spin' : ''} /> {reparando ? 'Reparando…' : 'Reparar conexão'}
          </button>
          <button type="button" className="connection__refresh" onClick={consultar} disabled={atualizando}>
            <RefreshCw size={18} aria-hidden className={atualizando ? 'admin-spin' : ''} /> Atualizar agora
          </button>
        </div>
      </div>

      <DiagnosticPanel
        problemas={problemas}
        verificacoes={verificacoes}
        eventos={eventos}
        onClear={() => setMemoria((m) => ({ ...m, eventos: [] }))}
      />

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
