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

const quando = (p: Previsao) =>
  p.dias < 0
    ? `atrasada ${-p.dias} dia${p.dias === -1 ? '' : 's'}`
    : p.dias === 0
      ? 'hoje'
      : p.dias === 1
        ? 'amanhã'
        : `em ${p.dias} dias`

const CONFIANCA = { alta: 'Padrão firme', media: 'Padrão razoável', baixa: 'Poucos dados' } as const

export default function PrevisaoCompras({ itens, insumos, hoje = hojeStr() }: { itens: ItemGasto[]; insumos: InsumoResumo[]; hoje?: string }) {
  const [busca, setBusca] = useState('')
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

  const q = busca.trim().toLowerCase()
  const ativos = previsoes.filter((p) => !p.parou && (!q || p.nome.toLowerCase().includes(q)))
  const parados = previsoes.filter((p) => p.parou && (!q || p.nome.toLowerCase().includes(q)))
  const urgentes = previsoes.filter((p) => !p.parou && p.dias <= 7)

  if (previsoes.length === 0 && semPadrao.length === 0) {
    return (
      <p className="rec__vazio">
        {insumos.length === 0
          ? 'Cadastre os insumos da loja no Estoque: a previsão só considera o que é insumo.'
          : 'Ainda não há compras de insumos nos recibos. Quando um insumo (banana, morango…) for comprado em dias diferentes, a previsão aparece aqui.'}
      </p>
    )
  }

  return (
    <div className="prev">
      <div className="prev__topo">
        <div className="prev__resumo">
          <small>Para comprar nos próximos 7 dias</small>
          <b>{urgentes.length} {urgentes.length === 1 ? 'item' : 'itens'}</b>
          <span>
            {urgentes.length
              ? urgentes.slice(0, 4).map((p) => p.nome).join(', ') + (urgentes.length > 4 ? ` e mais ${urgentes.length - 4}` : '')
              : 'Nada previsto para esta semana'}
          </span>
        </div>
        <input className="rec__busca" type="search" placeholder="Buscar item" aria-label="Buscar item" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>

      {ativos.length === 0 && <p className="rec__vazio">{q ? 'Nenhum item com esse nome.' : 'Ainda não há itens comprados mais de uma vez em dias diferentes.'}</p>}
      <div className="prev__lista">
        {ativos.map((p) => (
          <div key={p.nome} className={`prev__linha${p.dias < 0 ? ' atrasado' : p.dias <= 3 ? ' logo' : ''}`}>
            <div className="prev__nome">
              <b>{p.nome}</b>
              <small>
                a cada ~{p.intervalo} dia{p.intervalo === 1 ? '' : 's'} · {p.compras} compras · última em {formatarData(p.ultima)} · ~{dinheiro(p.gastoMedio)} por compra
              </small>
            </div>
            <div className="prev__quando">
              <strong>{formatarData(p.proxima)}</strong>
              <span className="prev__selo">{quando(p)}</span>
            </div>
            <i className={`prev__conf ${p.confianca}`} title={CONFIANCA[p.confianca]} aria-label={CONFIANCA[p.confianca]} />
          </div>
        ))}
      </div>

      {parados.length > 0 && (
        <details className="prev__mais">
          <summary>Passou muito da data: parou de comprar? ({parados.length})</summary>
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
          <summary>Comprados uma vez só, ainda sem padrão ({semPadrao.length})</summary>
          <div className="prev__chips">
            {semPadrao.map((s) => (
              <span key={s.nome} title={`Comprado em ${formatarData(s.ultima)}`}>
                {s.nome}
              </span>
            ))}
          </div>
        </details>
      )}
      <p className="rec__gasto-nota">
        A previsão vale só para os insumos cadastrados no estoque e usa a data dos recibos e o intervalo típico entre as últimas compras de cada item. Quanto mais recibos, mais certa ela fica. O ponto à direita mostra a confiança: verde firme, amarelo razoável, cinza poucos dados.
      </p>
    </div>
  )
}
