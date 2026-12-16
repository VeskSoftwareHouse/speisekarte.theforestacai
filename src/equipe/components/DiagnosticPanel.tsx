import { useEffect, useState } from 'react'
import { Check, ChevronDown, CircleAlert, ClipboardCopy, Minus, TriangleAlert, X } from 'lucide-react'
import type { Problema, Verificacao } from '../diagnostico'

export interface Evento {
  em: string
  origem: 'Painel' | 'Totem' | 'Servidor'
  texto: string
  vezes?: number
}

const quando = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })

/** Cada aparelho lembra se o diagnóstico foi deixado recolhido. */
const CHAVE_FECHADO = 'painel-diagnostico-fechado'
const CHAVE_REGISTRO_FECHADO = 'painel-registro-fechado'

const BLOCOS = [
  { grupo: 'loja', titulo: 'Loja' },
  { grupo: 'sistema', titulo: 'Sistema' },
] as const

const ORIGENS = ['Tudo', 'Totem', 'Servidor', 'Painel'] as const

export default function DiagnosticPanel({
  problemas,
  verificacoes,
  eventos,
  onClear,
}: {
  problemas: Problema[]
  verificacoes: Verificacao[]
  eventos: Evento[]
  onClear: () => void
}) {
  const [filtro, setFiltro] = useState<(typeof ORIGENS)[number]>('Tudo')
  const [copiado, setCopiado] = useState(false)
  const [aberto, setAberto] = useState(() => localStorage.getItem(CHAVE_FECHADO) !== '1')
  const [registro, setRegistro] = useState(() => localStorage.getItem(CHAVE_REGISTRO_FECHADO) !== '1')
  const graves = problemas.some((p) => p.grave)
  const resumo =
    problemas.length === 0 ? 'Tudo certo' : `${problemas.length} ${problemas.length === 1 ? 'problema' : 'problemas'}`
  const lista = eventos.filter((e) => filtro === 'Tudo' || e.origem === filtro)

  useEffect(() => {
    localStorage.setItem(CHAVE_FECHADO, aberto ? '0' : '1')
  }, [aberto])

  useEffect(() => {
    localStorage.setItem(CHAVE_REGISTRO_FECHADO, registro ? '0' : '1')
  }, [registro])

  useEffect(() => {
    if (!copiado) return
    const id = setTimeout(() => setCopiado(false), 2500)
    return () => clearTimeout(id)
  }, [copiado])

  async function copiar() {
    const texto = [
      `Diagnóstico de ${quando(new Date().toISOString())}`,
      '',
      'Problemas agora:',
      ...(problemas.length ? problemas.map((p) => `- ${p.titulo}: ${p.causa}`) : ['- nenhum']),
      '',
      'Registro:',
      ...eventos.slice(0, 50).map((e) => `- ${quando(e.em)} [${e.origem}] ${e.texto}${e.vezes && e.vezes > 1 ? ` (${e.vezes}x)` : ''}`),
    ].join('\n')
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(true)
    } catch {
      window.prompt('Copie o relatório:', texto)
    }
  }

  return (
    <>
      <section className={`device-card diag ${aberto ? '' : 'diag--fechado'}`}>
        <h2>
          <button type="button" className="diag__toggle" onClick={() => setAberto((v) => !v)} aria-expanded={aberto}>
            <span>Diagnóstico</span>
            <span className={`diag__resumo diag__resumo--${problemas.length === 0 ? 'ok' : graves ? 'ruim' : 'aviso'}`}>
              {resumo}
            </span>
            <span className="diag__seta">
              <ChevronDown size={18} strokeWidth={2.5} aria-hidden />
            </span>
          </button>
        </h2>

        {/* fica no DOM para a altura animar; `inert` tira o conteúdo fechado do teclado */}
        <div className="diag__corpo" {...(aberto ? {} : { inert: '' })}>
          <div>
            {problemas.length === 0 ? (
              <p className="diag__ok">
                <Check size={18} strokeWidth={3} aria-hidden /> Nenhum problema detectado agora.
              </p>
            ) : (
              <ul className="diag__list">
                {problemas.map((p) => (
                  <li key={p.id} className={p.grave ? 'diag__item diag__item--grave' : 'diag__item'}>
                    {p.grave ? <TriangleAlert size={20} aria-hidden /> : <CircleAlert size={20} aria-hidden />}
                    <div>
                      <strong>{p.titulo}</strong>
                      <p>{p.causa}</p>
                      <p>
                        <b>O que fazer:</b> {p.fazer}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {BLOCOS.map(({ grupo, titulo }) => (
              <div key={grupo} className="diag__bloco">
                <h3>{titulo}</h3>
                <ul className="diag__checks">
                  {verificacoes
                    .filter((v) => v.grupo === grupo)
                    .map((v) => (
                      <li key={v.nome} className={v.ok === null ? '' : v.ok ? 'ok' : 'ruim'}>
                        <span className="diag__marca" aria-hidden>
                          {v.ok === null ? <Minus size={14} /> : v.ok ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />}
                        </span>
                        <span>
                          <strong>{v.nome}</strong>
                          <small>{v.ok === null ? 'Não verificado' : v.ok ? 'Funcionando' : 'Com falha'}</small>
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={`device-card diag ${registro ? '' : 'diag--fechado'}`}>
        <div className="diag__head">
          <h2>Registro de falhas</h2>
          {!registro && (
            <span className="diag__resumo diag__resumo--neutro">
              {eventos.length} {eventos.length === 1 ? 'registro' : 'registros'}
            </span>
          )}
          {registro && (
            <>
            <div className="diag__filters">
              {ORIGENS.map((o) => (
                <button key={o} type="button" aria-pressed={filtro === o} onClick={() => setFiltro(o)}>
                  {o}
                </button>
              ))}
            </div>
            <button type="button" className="diag__action" onClick={copiar}>
              <ClipboardCopy size={16} aria-hidden /> {copiado ? 'Copiado' : 'Copiar relatório'}
            </button>
            <button type="button" className="diag__action" onClick={onClear}>
              Limpar painel
            </button>
            </>
          )}
          <button
            type="button"
            className="diag__seta diag__seta--botao"
            onClick={() => setRegistro((v) => !v)}
            aria-expanded={registro}
            aria-label={registro ? 'Recolher o registro de falhas' : 'Abrir o registro de falhas'}
          >
            <ChevronDown size={18} strokeWidth={2.5} aria-hidden />
          </button>
        </div>

        <div className="diag__corpo" {...(registro ? {} : { inert: '' })}>
          <div>
            {lista.length === 0 ? (
              <p className="device-card__hint">Nada registrado.</p>
            ) : (
              <ol className="diag__log">
                {lista.slice(0, 60).map((e, i) => (
                  <li key={`${e.em}-${i}`}>
                    <time>{quando(e.em)}</time>
                    <span className={`diag__tag diag__tag--${e.origem.toLowerCase()}`}>{e.origem}</span>
                    <span>
                      {e.texto}
                      {e.vezes && e.vezes > 1 ? ` (${e.vezes}x)` : ''}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </section>
    </>
  )
}
