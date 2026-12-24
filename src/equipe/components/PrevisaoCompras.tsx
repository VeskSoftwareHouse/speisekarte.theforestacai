import { useMemo, useState } from 'react'
import type { ItemGasto } from '../hooks/useItensRecibos'
import type { InsumoResumo } from '../hooks/useRecibos'
import { dinheiro, formatarData, hoje as hojeStr, lerData } from './recibosUtil'

export interface Previsao {
  nome: string
  compras: number
  ultima: string
  /** Intervalo típico entre compras, em dias. */
  intervalo: number
  proxima: string
  /** Dias até a próxima compra (negativo = já passou da data). */
  dias: number
  confianca: 'alta' | 'media' | 'baixa'
  /** Passou muito da data prevista: talvez tenha parado de comprar. */
  parou: boolean
  gastoMedio: number
}

/** Minúsculas, sem acento e cada palavra no singular (morangos = morango). */
const raiz = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w))
    .join(' ')

/**
 * Descobre de qual insumo da loja é um item de recibo: mesmo nome (singular ou
 * plural) ou nome do item que contém o nome inteiro do insumo ("Banana prata"
 * é a Banana). Nunca o contrário: "Leite" não vira "Leite em pó". Em caso de
 * mais de um, vale o insumo de nome mais longo.
 */
export function insumoDoItem(nomeItem: string, insumos: InsumoResumo[]): InsumoResumo | null {
  const item = raiz(nomeItem)
  if (!item) return null
  let melhor: InsumoResumo | null = null
  let tam = 0
  for (const i of insumos) {
    const r = raiz(i.nome)
    if (!r) continue
    const casa = item === r || ` ${item} `.includes(` ${r} `)
    if (casa && r.length > tam) {
      melhor = i
      tam = r.length
    }
  }
  return melhor
}

const DIA = 86_400_000
const diasEntre = (a: string, b: string) => Math.round((lerData(b).getTime() - lerData(a).getTime()) / DIA)
const mediana = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
function somaDias(data: string, n: number) {
  const d = lerData(data)
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Para cada item comprado, olha os dias em que foi comprado (vários recibos no
 * mesmo dia contam uma vez), tira o intervalo típico entre as compras recentes
 * (mediana dos últimos 6) e projeta a próxima a partir da última.
 * Itens com uma compra só ficam em `semPadrao`.
 */
export function preverCompras(itens: ItemGasto[], hoje: string): { previsoes: Previsao[]; semPadrao: { nome: string; ultima: string }[] } {
  const porNome = new Map<string, { datas: Set<string>; gasto: Map<string, number> }>()
  for (const i of itens) {
    const x = porNome.get(i.nome) ?? { datas: new Set<string>(), gasto: new Map<string, number>() }
    x.datas.add(i.data)
    x.gasto.set(i.data, (x.gasto.get(i.data) ?? 0) + i.total)
    porNome.set(i.nome, x)
  }
  const previsoes: Previsao[] = []
  const semPadrao: { nome: string; ultima: string }[] = []
  for (const [nome, x] of porNome) {
    const datas = [...x.datas].sort()
    const ultima = datas[datas.length - 1]
    if (datas.length < 2) {
      semPadrao.push({ nome, ultima })
      continue
    }
    const intervalos: number[] = []
    for (let k = 1; k < datas.length; k++) intervalos.push(Math.max(1, diasEntre(datas[k - 1], datas[k])))
    const recentes = intervalos.slice(-6)
    const tipico = Math.max(1, Math.round(mediana(recentes)))
    // Variação em relação ao típico: quanto menor, mais regular.
    const desvio = mediana(recentes.map((v) => Math.abs(v - tipico))) / tipico
    const confianca: Previsao['confianca'] = datas.length >= 4 && desvio <= 0.35 ? 'alta' : datas.length >= 3 && desvio <= 0.6 ? 'media' : 'baixa'
    const proxima = somaDias(ultima, tipico)
    const dias = diasEntre(hoje, proxima)
    previsoes.push({
      nome,
      compras: datas.length,
      ultima,
      intervalo: tipico,
      proxima,
      dias,
      confianca,
      parou: -dias > Math.max(2.5 * tipico, 45),
      gastoMedio: [...x.gasto.values()].reduce((a, b) => a + b, 0) / x.gasto.size,
    })
  }
  previsoes.sort((a, b) => a.dias - b.dias || b.compras - a.compras)
  semPadrao.sort((a, b) => b.ultima.localeCompare(a.ultima) || a.nome.localeCompare(b.nome))
  return { previsoes, semPadrao }
}

const CONFIANCA = { alta: 'Padrão firme', media: 'Padrão razoável', baixa: 'Poucos dados' } as const

const curta = (d: string) => lerData(d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '')

type Filtro = 'todos' | 'atrasados' | 'semana'

/** Em qual grupo da lista o item entra, pela urgência. */
function grupoDe(p: Previsao): 'atrasados' | 'semana' | 'mes' | 'depois' {
  if (p.dias < 0) return 'atrasados'
  if (p.dias <= 7) return 'semana'
  if (p.dias <= 30) return 'mes'
  return 'depois'
}
const GRUPOS = [
  { id: 'atrasados', titulo: 'Já passou da data', dica: 'Provavelmente está na hora de comprar' },
  { id: 'semana', titulo: 'Esta semana', dica: 'Próximos 7 dias' },
  { id: 'mes', titulo: 'Neste mês', dica: 'Entre 8 e 30 dias' },
  { id: 'depois', titulo: 'Mais adiante', dica: 'Daqui a mais de 30 dias' },
] as const

function Linha({ p }: { p: Previsao }) {
  const g = grupoDe(p)
  // Quanto do intervalo já passou desde a última compra (a barra enche até a data prevista).
  const passou = Math.min(1, Math.max(0, (p.intervalo - p.dias) / p.intervalo))
  const numero = p.dias === 0 ? 'Hoje' : Math.abs(p.dias)
  const legenda = p.dias === 0 ? 'é hoje' : p.dias < 0 ? (p.dias === -1 ? 'dia de atraso' : 'dias de atraso') : p.dias === 1 ? 'dia' : 'dias'
  return (
    <div className={`prev__linha prev__linha--${g}`} title={`Gasto médio por compra: ${dinheiro(p.gastoMedio)}`}>
      <div className="prev__dias">
        <b>{numero}</b>
        <small>{legenda}</small>
      </div>
      <div className="prev__corpo">
        <div className="prev__nome">
          <b>{p.nome}</b>
          <span className={`prev__conf prev__conf--${p.confianca}`}>{CONFIANCA[p.confianca]}</span>
        </div>
        <div className="prev__barra" aria-hidden>
          <i style={{ width: `${passou * 100}%` }} />
        </div>
        <small className="prev__detalhe">
          Compra a cada ~{p.intervalo} dia{p.intervalo === 1 ? '' : 's'} · {p.compras} compras · última em {formatarData(p.ultima)}
        </small>
      </div>
      <div className="prev__quando">
        <small>Previsto para</small>
        <strong>{curta(p.proxima)}</strong>
      </div>
    </div>
  )
}

export default function PrevisaoCompras({ itens, insumos, hoje = hojeStr() }: { itens: ItemGasto[]; insumos: InsumoResumo[]; hoje?: string }) {
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  // Só o que é insumo da loja; cada item vira o nome do insumo cadastrado.
  const dosInsumos = useMemo(() => {
    const out: ItemGasto[] = []
    for (const i of itens) {
      const ins = insumoDoItem(i.nome, insumos)
      if (ins) out.push({ ...i, nome: ins.nome })
    }
    return out
  }, [itens, insumos])
  const { previsoes, semPadrao } = useMemo(() => preverCompras(dosInsumos, hoje), [dosInsumos, hoje])

  if (previsoes.length === 0 && semPadrao.length === 0) {
    return (
      <p className="rec__vazio">
        {insumos.length === 0
          ? 'Cadastre os insumos da loja no Estoque: a previsão só considera o que é insumo.'
          : 'Ainda não há compras de insumos nos recibos. Quando um insumo (banana, morango…) for comprado em dias diferentes, a previsão aparece aqui.'}
      </p>
    )
  }

  const q = busca.trim().toLowerCase()
  const vivos = previsoes.filter((p) => !p.parou)
  const parados = previsoes.filter((p) => p.parou && (!q || p.nome.toLowerCase().includes(q)))
  const atrasados = vivos.filter((p) => p.dias < 0)
  const semana = vivos.filter((p) => p.dias >= 0 && p.dias <= 7)
  const lista = vivos.filter(
    (p) =>
      (!q || p.nome.toLowerCase().includes(q)) &&
      (filtro === 'todos' || (filtro === 'atrasados' ? p.dias < 0 : p.dias <= 7)),
  )

  return (
    <div className="prev">
      <div className="prev__stats">
        <button className={`prev__stat prev__stat--atraso${filtro === 'atrasados' ? ' on' : ''}`} onClick={() => setFiltro(filtro === 'atrasados' ? 'todos' : 'atrasados')}>
          <b>{atrasados.length}</b>
          <span>Já passaram da data</span>
        </button>
        <button className={`prev__stat prev__stat--semana${filtro === 'semana' ? ' on' : ''}`} onClick={() => setFiltro(filtro === 'semana' ? 'todos' : 'semana')}>
          <b>{atrasados.length + semana.length}</b>
          <span>Comprar até 7 dias</span>
        </button>
        <div className="prev__stat prev__stat--total">
          <b>{vivos.length}</b>
          <span>Insumos acompanhados</span>
        </div>
      </div>

      <div className="prev__filtros">
        <input className="rec__busca" type="search" placeholder="Buscar insumo" aria-label="Buscar insumo" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {filtro !== 'todos' && (
          <button className="prev__limpar" onClick={() => setFiltro('todos')}>Mostrar todos</button>
        )}
      </div>

      {lista.length === 0 && <p className="rec__vazio">{q || filtro !== 'todos' ? 'Nenhum insumo nesse filtro.' : 'Ainda não há insumos comprados mais de uma vez em dias diferentes.'}</p>}
      {GRUPOS.map((g) => {
        const itensGrupo = lista.filter((p) => grupoDe(p) === g.id)
        if (itensGrupo.length === 0) return null
        return (
          <section key={g.id} className={`prev__grupo prev__grupo--${g.id}`}>
            <header>
              <h3>{g.titulo}</h3>
              <span>{itensGrupo.length}</span>
              <small>{g.dica}</small>
            </header>
            <div className="prev__lista">
              {itensGrupo.map((p) => (
                <Linha key={p.nome} p={p} />
              ))}
            </div>
          </section>
        )
      })}

      {parados.length > 0 && (
        <details className="prev__mais">
          <summary>Passou muito da data, será que parou de comprar? <span>{parados.length}</span></summary>
          <div className="prev__chips">
            {parados.map((p) => (
              <span key={p.nome} title={`Última compra em ${formatarData(p.ultima)}`}>
                {p.nome} <small>última {formatarData(p.ultima)}</small>
              </span>
            ))}
          </div>
        </details>
      )}
      {semPadrao.length > 0 && !q && (
        <details className="prev__mais">
          <summary>Comprados uma vez só, ainda sem padrão <span>{semPadrao.length}</span></summary>
          <div className="prev__chips">
            {semPadrao.map((x) => (
              <span key={x.nome} title={`Comprado em ${formatarData(x.ultima)}`}>
                {x.nome}
              </span>
            ))}
          </div>
        </details>
      )}
      <p className="rec__gasto-nota">
        Vale só para os insumos cadastrados no estoque. A data prevista é a última compra somada ao intervalo típico entre as compras anteriores; quanto mais recibos, mais certa ela fica. A barra de cada insumo mostra quanto desse intervalo já passou.
      </p>
    </div>
  )
}
