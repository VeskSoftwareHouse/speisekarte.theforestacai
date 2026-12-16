import { useEffect, useState } from 'react'
import { Check, CircleAlert, ClipboardCopy, Minus, TriangleAlert, X } from 'lucide-react'
import type { Problema, Verificacao } from '../diagnostico'

export interface Evento {
  em: string
  origem: 'Painel' | 'Totem' | 'Servidor'
  texto: string
  vezes?: number
}

const quando = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })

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
  const lista = eventos.filter((e) => filtro === 'Tudo' || e.origem === filtro)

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
      <section className="device-card diag">
        <h2>Diagnóstico</h2>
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
        <ul className="diag__checks">
          {verificacoes.map((v) => (
            <li key={v.nome} className={v.ok === null ? '' : v.ok ? 'ok' : 'ruim'}>
              {v.ok === null ? <Minus size={14} aria-hidden /> : v.ok ? <Check size={14} strokeWidth={3} aria-hidden /> : <X size={14} strokeWidth={3} aria-hidden />}
              {v.nome}
              <span className="visually-hidden">{v.ok === null ? ': não verificado' : v.ok ? ': funcionando' : ': com falha'}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="device-card diag">
        <div className="diag__head">
          <h2>Registro de falhas</h2>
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
        </div>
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
      </section>
    </>
  )
}
