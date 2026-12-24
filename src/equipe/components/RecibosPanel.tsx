import { useMemo, useRef, useState } from 'react'
import { Download, Loader, Plus, Printer, Trash2, Upload } from 'lucide-react'
import {
  lerFoto,
  reduzirFoto,
  useRecibos,
  type InsumoResumo,
  type ItemCompraRecibo,
  type ProdutoLido,
  type PedidoFornecedor,
  type Recibo,
  type ReciboInput,
} from '../hooks/useRecibos'
import { useVendasMes } from '../hooks/useVendasMes'
import { useItensRecibos, type ItemGasto } from '../hooks/useItensRecibos'
import GastoPorItem, { itensAtivos } from './GastoPorItem'
import PrevisaoCompras from './PrevisaoCompras'
import ReciboFormModal from './ReciboFormModal'
import ConfirmDialog from './ConfirmDialog'
import {
  CATEGORIAS_RECIBO,
  baixarArquivo,
  categoriaDe,
  csvRecibos,
  dinheiro,
  formatarData,
  hoje,
  inteiro,
  mesCurto,
  nomeDoMes,
  numero,
  lerData,
} from './recibosUtil'
import '../recibos.css'

type Aba = 'mes' | 'arquivo' | 'planilha' | 'pedidos' | 'previsao'
const ABAS: { id: Aba; nome: string }[] = [
  { id: 'mes', nome: 'Mês' },
  { id: 'arquivo', nome: 'Arquivo' },
  { id: 'planilha', nome: 'Planilha' },
  { id: 'pedidos', nome: 'Pedidos' },
  { id: 'previsao', nome: 'Previsão' },
]

interface Props {
  accessToken: string
  userId: string
  /** Insumos ativos do estoque (para o recibo dar entrada neles). */
  insumos: InsumoResumo[]
  /** Chamado depois que um recibo mexe no estoque: recarrega fornecedores, compras e movimentações. */
  onEstoqueMudou: () => Promise<void>
}

const pad = (n: number) => String(n).padStart(2, '0')
const soma = (l: { valor: number }[]) => l.reduce((a, r) => a + r.valor, 0)

export default function RecibosPanel({ accessToken, userId, insumos, onEstoqueMudou }: Props) {
  const dados = useRecibos(userId, onEstoqueMudou)
  const { recibos, faturamento, pedidos, fotos, produtos } = dados
  const { itens: itensGastos } = useItensRecibos(recibos, produtos)

  const [aba, setAba] = useState<Aba>('mes')
  const [ym, setYm] = useState(hoje().slice(0, 7))
  const [catFiltro, setCatFiltro] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [form, setForm] = useState<{ recibo: Recibo | null; inicial?: Partial<ReciboInput> } | null>(null)
  const [apagar, setApagar] = useState<Recibo | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [lerAntigos, setLerAntigos] = useState(false)
  const [lendoAntigos, setLendoAntigos] = useState<{ feitos: number; total: number } | null>(null)
  const parar = useRef(false)
  const comProdutos = useMemo(() => new Set(produtos.map((p) => p.recibo_id)), [produtos])
  const semItens = useMemo(() => recibos.filter((r) => r.foto_path && fotos[r.foto_path] && !comProdutos.has(r.id)).length, [recibos, fotos, comProdutos])

  async function rodarLeituraAntiga() {
    setLerAntigos(false)
    parar.current = false
    setLendoAntigos({ feitos: 0, total: semItens })
    const r = await dados.lerItensAntigos(accessToken, (feitos, total) => setLendoAntigos({ feitos, total }), () => parar.current)
    setLendoAntigos(null)
    const partes = [`${r.lidos} recibo${r.lidos === 1 ? '' : 's'} lido${r.lidos === 1 ? '' : 's'}`]
    if (r.semItens) partes.push(`${r.semItens} sem itens legíveis`)
    setAviso(
      r.erro
        ? `Parei: ${r.erro} ${partes.join(', ')}. Faltam ${r.restantes}; toque de novo mais tarde para continuar.`
        : r.restantes
          ? `Leitura pausada. ${partes.join(', ')}. Faltam ${r.restantes}.`
          : `Pronto: ${partes.join(', ')}.`,
    )
  }

  const ano = ym.slice(0, 4)
  const anos = useMemo(
    () => [...new Set([hoje().slice(0, 4), ano, ...recibos.map((r) => r.data.slice(0, 4))])].sort().reverse(),
    [recibos, ano],
  )
  const doMes = useMemo(() => recibos.filter((r) => r.data.startsWith(ym)), [recibos, ym])

  const dataPadrao = ym === hoje().slice(0, 7) ? hoje() : ym + '-01'

  async function salvar(input: ReciboInput, novaFoto: Blob | null, itens: ItemCompraRecibo[], produtosNovos?: ProdutoLido[]) {
    const falha = await dados.salvarRecibo(input, form?.recibo ?? null, novaFoto, itens, produtosNovos)
    setYm(input.data.slice(0, 7))
    setCatFiltro(null)
    if (falha) {
      setAviso(falha)
      return
    }
    setAviso(itens.length ? `Recibo guardado e ${itens.length} ${itens.length > 1 ? 'itens somados' : 'item somado'} ao estoque.` : 'Recibo guardado.')
  }

  if (dados.loading) return <p className="equipe-app__status">Carregando recibos…</p>
  if (dados.error) return <p className="equipe-app__error">{dados.error}</p>

  return (
    <section className="admin-panel rec">
      <header className="admin-panel__header">
        <h2>Meus recibos</h2>
        <button className="btn btn-primary admin-add-btn" onClick={() => setForm({ recibo: null })}>
          <Plus size={18} strokeWidth={2.5} /> Novo recibo
        </button>
      </header>

      <div className="admin-panel__body">
        <div className="rec__nav">
          <div className="rec__abas" role="tablist">
            {ABAS.map((a) => (
              <button key={a.id} role="tab" aria-selected={aba === a.id} className={aba === a.id ? 'on' : ''} onClick={() => setAba(a.id)}>
                {a.nome}
              </button>
            ))}
          </div>
          <div className="rec__anos">
            {anos.map((y) => (
              <button key={y} className={y === ano ? 'on' : ''} onClick={() => setYm(y + ym.slice(4))}>
                {y}
              </button>
            ))}
          </div>
        </div>

        {aviso && (
          <p className="rec__aviso" role="status">
            {aviso}
          </p>
        )}

        {aba === 'mes' && (
          <VistaMes
            recibos={recibos}
            itensGastos={itensGastos}
            semItens={semItens}
            lendoAntigos={lendoAntigos}
            onLerAntigos={() => setLerAntigos(true)}
            onPararLeitura={() => (parar.current = true)}
            doMes={doMes}
            ym={ym}
            setYm={(v) => {
              setYm(v)
              setCatFiltro(null)
            }}
            catFiltro={catFiltro}
            setCatFiltro={setCatFiltro}
            busca={busca}
            setBusca={setBusca}
            fotos={fotos}
            onAbrir={(r) => setForm({ recibo: r })}
            onApagar={setApagar}
          />
        )}
        {aba === 'arquivo' && <VistaArquivo recibos={recibos} ano={ano} fotos={fotos} onAbrir={(r) => setForm({ recibo: r })} onAnexar={dados.anexarFotos} />}
        {aba === 'planilha' && (
          <VistaPlanilha
            recibos={recibos}
            faturamento={faturamento}
            ym={ym}
            setYm={setYm}
            accessToken={accessToken}
            onLancar={dados.lancarFaturamento}
            onApagarFat={dados.apagarFaturamento}
            onAdicionarDoExtrato={(inicial) => setForm({ recibo: null, inicial })}
            onAbrir={(r) => setForm({ recibo: r })}
          />
        )}
        {aba === 'previsao' && <PrevisaoCompras itens={itensGastos} insumos={insumos} />}
        {aba === 'pedidos' && (
          <VistaPedidos
            pedidos={pedidos}
            ano={ano}
            fotos={fotos}
            accessToken={accessToken}
            onLancar={dados.lancarPedido}
            onApagar={dados.apagarPedido}
            onAviso={setAviso}
          />
        )}
      </div>

      {form && (
        <ReciboFormModal
          recibo={form.recibo}
          fotoAtual={form.recibo?.foto_path ? (fotos[form.recibo.foto_path] ?? null) : null}
          accessToken={accessToken}
          existentes={recibos}
          insumos={insumos}
          produtosIniciais={form.recibo ? produtos.filter((p) => p.recibo_id === form.recibo!.id) : []}
          inicial={form.inicial}
          dataPadrao={dataPadrao}
          onClose={() => setForm(null)}
          onSave={salvar}
        />
      )}
      {lerAntigos && (
        <ConfirmDialog
          title="Ler os itens dos recibos antigos?"
          message={`A IA vai olhar a foto de ${semItens} recibo${semItens === 1 ? '' : 's'} e guardar o que foi comprado em cada um, para somar o gasto por item. Leva cerca de ${Math.max(1, Math.round(semItens * 0.15))} min e usa a cota diária da IA (100 leituras por dia): se acabar, ela para e você continua depois. A leitura pode errar; confira os itens abrindo o recibo.`}
          confirmLabel="Ler agora"
          onCancel={() => setLerAntigos(false)}
          onConfirm={rodarLeituraAntiga}
        />
      )}
      {apagar && (
        <ConfirmDialog
          title="Apagar este recibo?"
          message={`${apagar.loja} · ${dinheiro(apagar.valor)}. A foto e os dados serão removidos e não podem ser recuperados.${apagar.pedido_compra_id ? ' Este recibo deu entrada no estoque: as entradas serão estornadas e a compra cancelada.' : ''}`}
          confirmLabel="Apagar"
          onCancel={() => setApagar(null)}
          onConfirm={async () => {
            const r = apagar
            setApagar(null)
            try {
              await dados.apagarRecibo(r)
              setAviso('Recibo apagado.')
            } catch (e) {
              setAviso('Não foi possível apagar: ' + (e instanceof Error ? e.message : 'erro'))
            }
          }}
        />
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ Mês */

function Miniatura({ r, fotos }: { r: Recibo; fotos: Record<string, string> }) {
  const url = r.foto_path ? fotos[r.foto_path] : null
  return url ? <img src={url} alt="" loading="lazy" /> : <span className="rec__sem-foto">sem foto</span>
}

function VistaMes({
  recibos, itensGastos, semItens, lendoAntigos, onLerAntigos, onPararLeitura, doMes, ym, setYm, catFiltro, setCatFiltro, busca, setBusca, fotos, onAbrir, onApagar,
}: {
  recibos: Recibo[]
  itensGastos: ItemGasto[]
  semItens: number
  lendoAntigos: { feitos: number; total: number } | null
  onLerAntigos: () => void
  onPararLeitura: () => void
  doMes: Recibo[]
  ym: string
  setYm: (v: string) => void
  catFiltro: string | null
  setCatFiltro: (v: string | null) => void
  busca: string
  setBusca: (v: string) => void
  fotos: Record<string, string>
  onAbrir: (r: Recibo) => void
  onApagar: (r: Recibo) => void
}) {
  const ano = ym.slice(0, 4)
  const [periodoItem, setPeriodoItem] = useState<'mes' | 'ano'>('mes')
  const [itemSel, setItemSel] = useState<string[]>([])
  const [itemBusca, setItemBusca] = useState('')
  const itensPeriodo = useMemo(
    () => itensGastos.filter((i) => i.data.startsWith(periodoItem === 'mes' ? ym : ano)),
    [itensGastos, periodoItem, ym, ano],
  )
  const ativosItem = useMemo(() => itensAtivos(itensPeriodo, itemSel, itemBusca), [itensPeriodo, itemSel, itemBusca])
  const idsItem = useMemo(() => new Set(ativosItem.map((i) => i.reciboId)), [ativosItem])
  const filtrandoItem = ativosItem.length > 0
  const totais = Array.from({ length: 12 }, (_, i) =>
    soma(recibos.filter((r) => r.data.startsWith(`${ano}-${pad(i + 1)}`))),
  )
  const maior = Math.max(1, ...totais)
  const total = soma(doMes)

  const porCat = CATEGORIAS_RECIBO.map((c) => ({ c, v: soma(doMes.filter((r) => r.categoria === c.id)) }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v)
  const maxCat = Math.max(1, ...porCat.map((x) => x.v))

  const topLoja = useMemo(() => {
    const o: Record<string, number> = {}
    doMes.forEach((r) => (o[r.loja.trim()] = (o[r.loja.trim()] ?? 0) + r.valor))
    return Object.entries(o).sort((a, b) => b[1] - a[1])[0]
  }, [doMes])

  let [py, pm] = [+ym.slice(0, 4), +ym.slice(5, 7) - 1]
  if (pm < 1) {
    pm = 12
    py--
  }
  const anterior = soma(recibos.filter((r) => r.data.startsWith(`${py}-${pad(pm)}`)))
  const nomeAnterior = new Date(py, pm - 1, 1).toLocaleDateString('pt-BR', { month: 'long' })
  const variacao = anterior > 0 ? Math.round(((total - anterior) / anterior) * 100) : null
  const maiorCompra = doMes.reduce<Recibo | null>((a, r) => (!a || r.valor > a.valor ? r : a), null)

  const q = busca.trim().toLowerCase()
  const lista = (q ? recibos : filtrandoItem && periodoItem === 'ano' ? recibos.filter((r) => r.data.startsWith(ano)) : doMes)
    .filter(
      (r) =>
        (!filtrandoItem || idsItem.has(r.id)) &&
        (!catFiltro || categoriaDe(r.categoria).id === catFiltro) &&
        (!q || `${r.loja} ${r.observacao ?? ''} ${categoriaDe(r.categoria).nome}`.toLowerCase().includes(q)),
    )
    .sort((a, b) => b.data.localeCompare(a.data) || b.created_at.localeCompare(a.created_at))

  let ultimoDia = ''
  return (
    <>
      <div className="rec__meses">
        {totais.map((v, i) => {
          const k = `${ano}-${pad(i + 1)}`
          return (
            <button key={k} className={`rec__mes${k === ym ? ' on' : ''}${v ? '' : ' zero'}`} onClick={() => setYm(k)}>
              <small>{mesCurto(i)}</small>
              <b>{v ? inteiro(v) : '—'}</b>
              <i style={{ width: `${(v / maior) * 100}%` }} />
            </button>
          )
        })}
      </div>

      <div className="rec__resumo">
      <div className="rec__hero">
        <small>{nomeDoMes(ym)}</small>
        <b>{dinheiro(total)}</b>
        <span>{doMes.length ? `${doMes.length} recibo${doMes.length > 1 ? 's' : ''} neste mês` : 'Nenhum recibo neste mês'}</span>
      </div>

      {doMes.length > 0 && (
        <div className="rec__cards">
          <div>
            <small>Com o que mais gastou</small>
            <b>{porCat[0].c.nome}</b>
            <span>{dinheiro(porCat[0].v)} · {Math.round((porCat[0].v / total) * 100)}% do mês</span>
          </div>
          {topLoja && (
            <div>
              <small>Onde mais gastou</small>
              <b>{topLoja[0]}</b>
              <span>{dinheiro(topLoja[1])} · {Math.round((topLoja[1] / total) * 100)}% do mês</span>
            </div>
          )}
          {maiorCompra && (
            <div>
              <small>Maior compra</small>
              <b>{maiorCompra.loja}</b>
              <span>{dinheiro(maiorCompra.valor)} · {formatarData(maiorCompra.data)}</span>
            </div>
          )}
          <div>
            <small>Comparado ao mês anterior</small>
            <b>{variacao == null ? '—' : `${variacao > 0 ? '+' : ''}${variacao}%`}</b>
            <span>
              {variacao == null
                ? `Sem recibos em ${nomeAnterior}`
                : `${variacao > 0 ? 'Gastou mais que em' : variacao < 0 ? 'Gastou menos que em' : 'Igual a'} ${nomeAnterior} (${dinheiro(anterior)})`}
            </span>
          </div>
        </div>
      )}

      </div>

      <div className="rec__corpo">
      <aside className="rec__lateral">
      <h3 className="rec__sec">Por categoria</h3>
      {porCat.length === 0 ? (
        <p className="rec__vazio">Os totais por categoria aparecem aqui quando você adicionar recibos.</p>
      ) : (
        porCat.map(({ c, v }) => (
          <button key={c.id} className={`rec__barra${catFiltro === c.id ? ' on' : ''}`} onClick={() => setCatFiltro(catFiltro === c.id ? null : c.id)}>
            <span>{c.nome}</span>
            <span className="rec__trilho"><i style={{ width: `${(v / maxCat) * 100}%`, background: c.cor }} /></span>
            <span className="rec__valor">{dinheiro(v)}</span>
          </button>
        ))
      )}
      <GastoPorItem
        itens={itensPeriodo}
        periodo={periodoItem}
        setPeriodo={setPeriodoItem}
        rotuloPeriodo={periodoItem === 'mes' ? nomeDoMes(ym).toLowerCase() : ano}
        selecionados={itemSel}
        setSelecionados={setItemSel}
        busca={itemBusca}
        setBusca={setItemBusca}
        semItens={semItens}
        lendo={lendoAntigos}
        onLerAntigos={onLerAntigos}
        onParar={onPararLeitura}
      />
      </aside>

      <div className="rec__lista">
      <h3 className="rec__sec">{q ? 'Busca em todos os meses' : filtrandoItem ? 'Recibos com os itens escolhidos' : catFiltro ? `${categoriaDe(catFiltro).nome} do mês` : 'Recibos do mês'}</h3>
      <input className="rec__busca" type="search" placeholder="Buscar em todos os meses" aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {lista.length === 0 && (
        <p className="rec__vazio">{catFiltro || q ? 'Nada encontrado com esse filtro.' : 'Toque em “Novo recibo” para guardar o primeiro deste mês.'}</p>
      )}
      {lista.map((r) => {
        const dia = r.data !== ultimoDia
        ultimoDia = r.data
        const c = categoriaDe(r.categoria)
        return (
          <div key={r.id}>
            {dia && (
              <div className="rec__dia">
                {lerData(r.data).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', ...(q ? { year: 'numeric' } : {}) })}
              </div>
            )}
            <div className="rec__linha">
              <button className="rec__item" onClick={() => onAbrir(r)}>
                <Miniatura r={r} fotos={fotos} />
                <span>
                  <b>{r.loja}</b>
                  <small><i className="rec__ponto" style={{ background: c.cor }} />{c.nome}</small>
                </span>
                <em>{dinheiro(r.valor)}</em>
              </button>
              <button className="rec__lixo" onClick={() => onApagar(r)} aria-label={`Apagar recibo ${r.loja}`} title="Apagar">
                <Trash2 size={18} />
              </button>
            </div>
          </div>
        )
      })}
      </div>
      </div>
    </>
  )
}

/* -------------------------------------------------------------- Arquivo */

function VistaArquivo({
  recibos,
  ano,
  fotos,
  onAbrir,
  onAnexar,
}: {
  recibos: Recibo[]
  ano: string
  fotos: Record<string, string>
  onAbrir: (r: Recibo) => void
  onAnexar: (arquivos: File[], progresso: (feitas: number, total: number) => void) => Promise<{ anexadas: number; semRecibo: string[]; falhas: string[] }>
}) {
  const pasta = useRef<HTMLInputElement>(null)
  const [andamento, setAndamento] = useState<string | null>(null)
  const [resultado, setResultado] = useState<string | null>(null)
  const semFoto = recibos.filter((r) => !r.foto_path).length

  async function anexar(lista: FileList | null) {
    if (!lista?.length) return
    setResultado(null)
    try {
      const r = await onAnexar([...lista], (f, t) => setAndamento(`Enviando fotos… ${f} de ${t}`))
      setResultado(
        `${r.anexadas} foto${r.anexadas === 1 ? '' : 's'} anexada${r.anexadas === 1 ? '' : 's'}.` +
          (r.semRecibo.length ? ` ${r.semRecibo.length} sem recibo correspondente (data e valor).` : '') +
          (r.falhas.length ? ` ${r.falhas.length} com erro: ${r.falhas[0]}` : ''),
      )
    } catch (e) {
      setResultado(e instanceof Error ? e.message : 'Não foi possível enviar as fotos.')
    } finally {
      setAndamento(null)
      if (pasta.current) pasta.current.value = ''
    }
  }

  const lista = recibos.filter((r) => r.data.startsWith(ano)).sort((a, b) => b.data.localeCompare(a.data))
  const grupos: { mes: string; itens: Recibo[] }[] = []
  for (const r of lista) {
    const k = r.data.slice(0, 7)
    if (grupos[grupos.length - 1]?.mes !== k) grupos.push({ mes: k, itens: [] })
    grupos[grupos.length - 1].itens.push(r)
  }
  return (
    <>
      <div className="rec__hero rec__hero--claro">
        <b>{dinheiro(soma(lista))}</b>
        <span>{lista.length ? `${lista.length} recibo${lista.length > 1 ? 's' : ''} em ${ano}` : `Nenhum recibo em ${ano}`}</span>
      </div>
      <div className="rec__ferramentas">
        <button className="btn btn-primary" disabled={!lista.length} onClick={() => baixarArquivo(`recibos-${ano}.csv`, csvRecibos([...lista].reverse()))}>
          <Download size={18} /> Baixar lista do ano (Excel)
        </button>
        {semFoto > 0 && (
          <>
            <button className="btn" disabled={!!andamento} onClick={() => pasta.current?.click()}>
              {andamento ? <Loader size={18} className="spin" /> : <Upload size={18} />} {andamento ?? `Anexar fotos antigas (${semFoto} recibos sem foto)`}
            </button>
            <input
              ref={pasta}
              type="file"
              accept="image/jpeg"
              multiple
              hidden
              // @ts-expect-error atributo não padrão: permite escolher a pasta inteira
              webkitdirectory=""
              onChange={(e) => void anexar(e.target.files)}
            />
          </>
        )}
      </div>
      {resultado && (
        <p className="rec__aviso" role="status">
          {resultado}
        </p>
      )}
      {grupos.map((g) => (
        <div key={g.mes}>
          <div className="rec__dia">{nomeDoMes(g.mes)}</div>
          <div className="rec__galeria">
            {g.itens.map((r) => (
              <button key={r.id} className="rec__foto" onClick={() => onAbrir(r)}>
                <Miniatura r={r} fotos={fotos} />
                <span>
                  <b>{r.loja}</b>
                  {formatarData(r.data)} · {dinheiro(r.valor)}
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  )
}

/* -------------------------------------------------------------- Planilha */

interface Transacao {
  date: string
  desc: string
  amount: number
}

function VistaPlanilha({
  recibos, faturamento, ym, setYm, accessToken, onLancar, onApagarFat, onAdicionarDoExtrato, onAbrir,
}: {
  recibos: Recibo[]
  faturamento: { id: string; data: string; descricao: string; valor: number }[]
  ym: string
  setYm: (v: string) => void
  accessToken: string
  onLancar: (data: string, descricao: string, valor: number) => Promise<void>
  onApagarFat: (id: string) => Promise<void>
  onAdicionarDoExtrato: (i: Partial<ReciboInput>) => void
  onAbrir: (r: Recibo) => void
}) {
  const ano = ym.slice(0, 4)
  const despesas = recibos.filter((r) => r.data.startsWith(ym)).sort((a, b) => a.data.localeCompare(b.data) || a.created_at.localeCompare(b.created_at))
  const receitas = faturamento.filter((f) => f.data.startsWith(ym)).sort((a, b) => a.data.localeCompare(b.data))
  const te = soma(despesas)
  // Faturamento = vendas reais do totem (as mesmas de Relatórios, sem gorjeta)
  // + o que for lançado à mão (dinheiro fora do totem, transferências...).
  const vendas = useVendasMes(ym)
  const lancadoMao = soma(receitas)
  const ti = vendas.liquido + lancadoMao
  const linhasFat = [
    ...vendas.dias.map((d) => ({ tipo: 'venda' as const, chave: 'v' + d.data, data: d.data, pedidos: d.pedidos, valor: d.liquido })),
    ...receitas.map((f) => ({ tipo: 'mao' as const, chave: f.id, data: f.data, descricao: f.descricao, valor: f.valor })),
  ].sort((a, b) => a.data.localeCompare(b.data))

  const [fData, setFData] = useState(ym === hoje().slice(0, 7) ? hoje() : ym + '-01')
  const [fDesc, setFDesc] = useState('')
  const [fValor, setFValor] = useState('')
  const [erro, setErro] = useState<string | null>(null)

  const [extrato, setExtrato] = useState<Transacao[] | null>(null)
  const [lendoExtrato, setLendoExtrato] = useState(false)
  const [msgExtrato, setMsgExtrato] = useState('')
  const arquivo = useRef<HTMLInputElement>(null)

  async function enviarExtrato(files: FileList | null) {
    const fs = [...(files ?? [])]
    if (!fs.length) return
    setLendoExtrato(true)
    setMsgExtrato('Lendo o extrato…')
    try {
      const fotos = await Promise.all(fs.map((f) => reduzirFoto(f)))
      const v = await lerFoto<{ items?: { date: string; desc: string; amount: number }[] }>('extrato', fotos, accessToken)
      const itens = (v?.items ?? [])
        .filter((t) => t && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && !isNaN(+t.amount) && +t.amount !== 0)
        .map((t) => ({ date: t.date, desc: String(t.desc || 'Sem descrição').slice(0, 80), amount: Math.abs(Math.round(+t.amount * 100) / 100) }))
      setExtrato(itens)
      setMsgExtrato('')
    } catch (e) {
      setExtrato(null)
      setMsgExtrato(e instanceof Error ? e.message : 'Não consegui ler o extrato. Tente uma foto mais nítida.')
    } finally {
      setLendoExtrato(false)
      if (arquivo.current) arquivo.current.value = ''
    }
  }

  const conferido = useMemo(() => {
    if (!extrato) return null
    const usados = new Set<string>()
    return extrato
      .map((t) => {
        const r = recibos.find((x) => !usados.has(x.id) && Math.abs(x.valor - t.amount) < 0.01 && Math.abs(lerData(x.data).getTime() - lerData(t.date).getTime()) <= 5 * 864e5)
        if (r) usados.add(r.id)
        return { ...t, r }
      })
      .sort((a, b) => Number(!!a.r) - Number(!!b.r) || a.date.localeCompare(b.date))
  }, [extrato, recibos])

  const matriz = useMemo(() => {
    const doAno = recibos.filter((r) => r.data.startsWith(ano))
    const m: Record<string, number[]> = {}
    CATEGORIAS_RECIBO.forEach((c) => (m[c.id] = Array(12).fill(0)))
    doAno.forEach((r) => (m[categoriaDe(r.categoria).id][+r.data.slice(5, 7) - 1] += r.valor))
    return m
  }, [recibos, ano])
  const totMes = Array.from({ length: 12 }, (_, i) => CATEGORIAS_RECIBO.reduce((a, c) => a + matriz[c.id][i], 0))

  async function lancar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseFloat(fValor)
    if (!fData || !fDesc.trim() || isNaN(v)) return
    try {
      await onLancar(fData, fDesc.trim(), Math.round(v * 100) / 100)
      setFDesc('')
      setFValor('')
      setErro(null)
      setYm(fData.slice(0, 7))
    } catch (err) {
      setErro('Não foi possível salvar o faturamento: ' + (err instanceof Error ? err.message : 'erro'))
    }
  }

  return (
    <>
      <div className="rec__cab no-print">
        <h3 className="rec__sec">Relatório de {nomeDoMes(ym)}</h3>
        <select value={ym} onChange={(e) => setYm(e.target.value)} aria-label="Mês do relatório">
          {Array.from({ length: 12 }, (_, i) => `${ano}-${pad(i + 1)}`).map((k) => (
            <option key={k} value={k}>{nomeDoMes(k)}</option>
          ))}
        </select>
        <button className="btn btn-outline" onClick={() => window.print()}>
          <Printer size={18} /> Imprimir
        </button>
      </div>

      <div className="rec__cards">
        <div><small>Faturamento</small><b>{dinheiro(ti)}</b><span>{vendas.loading ? 'Carregando as vendas…' : vendas.error ? 'Não consegui ler as vendas' : `${vendas.pedidos} pedido${vendas.pedidos === 1 ? '' : 's'} do totem + ${receitas.length} lançamento${receitas.length === 1 ? '' : 's'}`}</span></div>
        <div><small>Despesas</small><b>{dinheiro(te)}</b><span>{despesas.length} recibo{despesas.length === 1 ? '' : 's'}</span></div>
        <div>
          <small>Resultado do mês</small>
          <b>{dinheiro(ti - te)}</b>
          <span>{ti - te >= 0 ? 'Faturamento menos despesas' : 'Despesas maiores que o faturamento'}</span>
        </div>
      </div>

      <h3 className="rec__sec">Faturamento do mês</h3>
      <p className="rec__nota">
        As vendas do totem entram sozinhas, dia a dia, sem as gorjetas (é o valor que vai para a contabilidade).
        {vendas.pedidos > 0 && ` Com gorjetas, Relatórios mostra ${dinheiro(vendas.bruto + lancadoMao)}.`} Use o formulário só para o que não passou pelo totem.
      </p>
      <form className="rec__form no-print" onSubmit={lancar}>
        <input type="date" value={fData} onChange={(e) => setFData(e.target.value)} required aria-label="Data" />
        <input value={fDesc} onChange={(e) => setFDesc(e.target.value)} required placeholder="Cliente ou descrição" aria-label="Cliente ou descrição" />
        <input type="number" step="0.01" min="0" inputMode="decimal" value={fValor} onChange={(e) => setFValor(e.target.value)} required placeholder="Valor (CHF)" aria-label="Valor (CHF)" />
        <button type="submit" className="btn btn-primary">Adicionar</button>
      </form>
      {erro && <p className="equipe-app__error">{erro}</p>}
      {vendas.error && <p className="equipe-app__error">Não foi possível carregar as vendas: {vendas.error}</p>}
      <div className="rec__tabela">
        <table>
          <thead><tr><th>Data</th><th>Cliente ou descrição</th><th className="n">Valor (CHF)</th><th className="no-print" /></tr></thead>
          <tbody>
            {linhasFat.length ? (
              <>
                {linhasFat.map((l) =>
                  l.tipo === 'venda' ? (
                    <tr key={l.chave}>
                      <td>{formatarData(l.data)}</td><td>Vendas do totem · {l.pedidos} pedido{l.pedidos === 1 ? '' : 's'}</td><td className="n">{numero(l.valor)}</td>
                      <td className="no-print" />
                    </tr>
                  ) : (
                    <tr key={l.chave}>
                      <td>{formatarData(l.data)}</td><td>{l.descricao}</td><td className="n">{numero(l.valor)}</td>
                      <td className="no-print n"><button className="rec__apagar" onClick={() => onApagarFat(l.chave)}>Apagar</button></td>
                    </tr>
                  ),
                )}
                <tr className="fin"><td>Total</td><td /><td className="n">{numero(ti)}</td><td className="no-print" /></tr>
              </>
            ) : (
              <tr><td colSpan={4} className="vazio">{vendas.loading ? 'Carregando as vendas…' : 'Nenhuma venda nem lançamento neste mês.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <h3 className="rec__sec">Despesas com recibo</h3>
      <div className="rec__tabela">
        <table>
          <thead><tr><th>Nº</th><th>Data</th><th>Loja</th><th>Categoria</th><th>Observação</th><th className="n">Valor (CHF)</th></tr></thead>
          <tbody>
            {despesas.length ? (
              <>
                {despesas.map((r, i) => (
                  <tr key={r.id} onClick={() => onAbrir(r)} className="clicavel">
                    <td>{i + 1}</td><td>{formatarData(r.data)}</td><td>{r.loja}</td><td>{categoriaDe(r.categoria).nome}</td>
                    <td className="ob">{r.observacao ?? ''}</td><td className="n">{numero(r.valor)}</td>
                  </tr>
                ))}
                <tr className="fin"><td>Total</td><td /><td /><td /><td /><td className="n">{numero(te)}</td></tr>
              </>
            ) : (
              <tr><td colSpan={6} className="vazio">Nenhum recibo neste mês.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="no-print">
        <h3 className="rec__sec">Conferir extrato bancário</h3>
        <p className="rec__nota">Envie fotos ou capturas de tela do extrato do mês. O painel mostra quais compras do extrato ainda não têm recibo guardado.</p>
        <div className="rec__ferramentas">
          <button className="btn btn-primary" onClick={() => arquivo.current?.click()} disabled={lendoExtrato}>
            {lendoExtrato && <Loader size={18} className="admin-spin" />} Enviar extrato
          </button>
          <input ref={arquivo} type="file" accept="image/*" multiple hidden onChange={(e) => enviarExtrato(e.target.files)} />
        </div>
        {msgExtrato && <p className="rec__nota" role="status">{msgExtrato}</p>}
        {conferido && (
          <>
            <p className="rec__nota">
              {!conferido.length
                ? 'Não encontrei compras nessa imagem do extrato.'
                : conferido.some((x) => !x.r)
                  ? `${conferido.filter((x) => !x.r).length} de ${conferido.length} compras do extrato estão sem recibo guardado.`
                  : `Todas as ${conferido.length} compras do extrato têm recibo guardado.`}
            </p>
            {conferido.length > 0 && (
              <div className="rec__tabela">
                <table>
                  <thead><tr><th>Data</th><th>Extrato</th><th className="n">Valor (CHF)</th><th>Recibo</th></tr></thead>
                  <tbody>
                    {conferido.map((x, i) => (
                      <tr key={i}>
                        <td>{formatarData(x.date)}</td><td className="ob">{x.desc}</td><td className="n">{numero(x.amount)}</td>
                        {x.r ? (
                          <td>Guardado: {x.r.loja}</td>
                        ) : (
                          <td className="falta">
                            Falta recibo{' '}
                            <button className="rec__apagar rec__apagar--ok" onClick={() => onAdicionarDoExtrato({ loja: x.desc, valor: x.amount, data: x.date })}>Adicionar</button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      <h3 className="rec__sec">Gastos por categoria e mês · {ano}</h3>
      <div className="rec__ferramentas no-print">
        <button
          className="btn btn-outline"
          onClick={() =>
            baixarArquivo(
              `planilha-financeira-${ano}.csv`,
              '\ufeff' +
                [
                  ['Categoria', ...Array.from({ length: 12 }, (_, i) => mesCurto(i)), 'Total'].join(';'),
                  ...CATEGORIAS_RECIBO.map((c) =>
                    [`"${c.nome}"`, ...matriz[c.id].map((v) => v.toFixed(2).replace('.', ',')), matriz[c.id].reduce((a, b) => a + b, 0).toFixed(2).replace('.', ',')].join(';'),
                  ),
                  ['Total do mês', ...totMes.map((v) => v.toFixed(2).replace('.', ',')), totMes.reduce((a, b) => a + b, 0).toFixed(2).replace('.', ',')].join(';'),
                ].join('\r\n'),
            )
          }
        >
          <Download size={18} /> Baixar planilha (Excel)
        </button>
      </div>
      <div className="rec__tabela rec__tabela--larga">
        <table>
          <thead>
            <tr><th>Categoria</th>{Array.from({ length: 12 }, (_, i) => <th key={i} className="n">{mesCurto(i)}</th>)}<th className="n">Total</th></tr>
          </thead>
          <tbody>
            {CATEGORIAS_RECIBO.map((c) => (
              <tr key={c.id}>
                <td><i className="rec__ponto" style={{ background: c.cor }} />{c.nome}</td>
                {matriz[c.id].map((v, i) => <td key={i} className={`n${v ? '' : ' z'}`}>{v ? numero(v) : '–'}</td>)}
                <td className="n tc">{numero(matriz[c.id].reduce((a, b) => a + b, 0))}</td>
              </tr>
            ))}
            <tr className="fin"><td>Total do mês</td>{totMes.map((v, i) => <td key={i} className="n">{numero(v)}</td>)}<td className="n">{numero(totMes.reduce((a, b) => a + b, 0))}</td></tr>
          </tbody>
        </table>
      </div>
    </>
  )
}

/* --------------------------------------------------------------- Pedidos */

function VistaPedidos({
  pedidos, ano, fotos, accessToken, onLancar, onApagar, onAviso,
}: {
  pedidos: PedidoFornecedor[]
  ano: string
  fotos: Record<string, string>
  accessToken: string
  onLancar: (data: string, fornecedor: string, descricao: string, foto: Blob | null) => Promise<void>
  onApagar: (p: PedidoFornecedor) => Promise<void>
  onAviso: (s: string) => void
}) {
  const [data, setData] = useState(hoje())
  const [forn, setForn] = useState('')
  const [desc, setDesc] = useState('')
  const [msg, setMsg] = useState('Envie a foto do pedido: o painel reconhece fornecedor, itens, quantidades e data e lança sozinho. Ou lance à mão abaixo.')
  const [lendo, setLendo] = useState(false)
  const [confirmar, setConfirmar] = useState<string | null>(null)
  const arquivo = useRef<HTMLInputElement>(null)

  const lista = pedidos.filter((p) => p.data.startsWith(ano)).sort((a, b) => b.data.localeCompare(a.data) || b.created_at.localeCompare(a.created_at))
  const fornecedores = [...new Set(pedidos.map((p) => p.fornecedor))].sort()
  const porForn: Record<string, string[]> = {}
  lista.forEach((p) => (porForn[p.fornecedor] = [...(porForn[p.fornecedor] ?? []), p.data]))

  async function lerPedido(f: File | undefined) {
    if (!f) return
    setLendo(true)
    setMsg('Lendo o pedido…')
    try {
      const foto = await reduzirFoto(f)
      const v = await lerFoto<{ sup: string | null; date: string | null; items?: { qty?: string | null; desc?: string | null }[] }>('pedido', [foto], accessToken)
      const sup = String(v?.sup ?? '').trim().slice(0, 80)
      const dataOk = /^\d{4}-\d{2}-\d{2}$/.test(v?.date ?? '')
      const d = dataOk ? v.date! : hoje()
      const itens = (Array.isArray(v?.items) ? v.items : [])
        .filter((i) => i && i.desc)
        .map((i) => (i.qty != null && String(i.qty).trim() ? String(i.qty).trim() + ' × ' : '') + String(i.desc).trim())
        .join('; ')
        .slice(0, 500)
      if (!sup) {
        setData(d)
        setDesc(itens.slice(0, 200))
        setMsg('Não reconheci o fornecedor. Escreva o nome abaixo e toque em Adicionar.')
        return
      }
      await onLancar(d, sup, itens, foto)
      setMsg(`Pedido de ${sup} lançado em ${formatarData(d)}.${dataOk ? '' : ' A data não aparecia na foto, então usei hoje.'} Confira na lista; se algo estiver errado, apague e lance à mão.`)
    } catch (e) {
      setMsg((e instanceof Error ? e.message : 'Não consegui ler a foto.') + ' Lance o pedido à mão abaixo.')
    } finally {
      setLendo(false)
      if (arquivo.current) arquivo.current.value = ''
    }
  }

  async function lancar(e: React.FormEvent) {
    e.preventDefault()
    if (!data || !forn.trim()) return
    try {
      await onLancar(data, forn.trim().slice(0, 80), desc.trim().slice(0, 200), null)
      setForn('')
      setDesc('')
      onAviso('Pedido lançado.')
    } catch (err) {
      setMsg('Não foi possível salvar o pedido: ' + (err instanceof Error ? err.message : 'erro'))
    }
  }

  let mesAtual = ''
  return (
    <>
      <h3 className="rec__sec">Pedidos aos fornecedores · {ano}</h3>
      <div className="rec__ferramentas">
        <button className="btn btn-primary" onClick={() => arquivo.current?.click()} disabled={lendo}>
          {lendo && <Loader size={18} className="admin-spin" />} Enviar foto do pedido
        </button>
        <input ref={arquivo} type="file" accept="image/*" hidden onChange={(e) => lerPedido(e.target.files?.[0])} />
      </div>
      <p className="rec__nota" role="status">{msg}</p>
      <form className="rec__form" onSubmit={lancar}>
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} required aria-label="Data do pedido" />
        <input value={forn} onChange={(e) => setForn(e.target.value)} required placeholder="Fornecedor" aria-label="Fornecedor" list="rec-forn" />
        <datalist id="rec-forn">{fornecedores.map((s) => <option key={s} value={s} />)}</datalist>
        <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="O que foi pedido (opcional)" aria-label="O que foi pedido" />
        <button type="submit" className="btn btn-primary">Adicionar</button>
      </form>

      {lista.length === 0 && <p className="rec__vazio">Nenhum pedido lançado em {ano}.</p>}
      {lista.map((p) => {
        const k = p.data.slice(0, 7)
        const cab = k !== mesAtual
        mesAtual = k
        const itens = String(p.descricao ?? '').split(/;\s*/).filter(Boolean)
        const url = p.foto_path ? fotos[p.foto_path] : null
        return (
          <div key={p.id}>
            {cab && <div className="rec__dia">{nomeDoMes(k)} · {lista.filter((x) => x.data.startsWith(k)).length} pedido(s)</div>}
            <div className="rec__pedido">
              <div className="rec__pedido-cab">
                <div><b>{p.fornecedor}</b><small>{formatarData(p.data)}</small></div>
                <button
                  className="rec__apagar"
                  onClick={async () => {
                    if (confirmar !== p.id) return setConfirmar(p.id)
                    setConfirmar(null)
                    try { await onApagar(p); onAviso('Pedido apagado.') } catch { onAviso('Não foi possível apagar o pedido.') }
                  }}
                >
                  {confirmar === p.id ? 'Confirmar' : 'Apagar'}
                </button>
              </div>
              {url && <a href={url} target="_blank" rel="noopener noreferrer"><img className="rec__pedido-foto" src={url} alt={`Foto do pedido de ${p.fornecedor}`} loading="lazy" /></a>}
              {itens.length > 0 && <ul>{itens.map((i, n) => <li key={n}>{i}</li>)}</ul>}
            </div>
          </div>
        )
      })}

      <h3 className="rec__sec">Por fornecedor</h3>
      <div className="rec__tabela">
        <table>
          <thead><tr><th>Fornecedor</th><th className="n">Pedidos</th><th>Datas</th></tr></thead>
          <tbody>
            {Object.keys(porForn).length ? (
              Object.keys(porForn).sort((a, b) => a.localeCompare(b)).map((s) => (
                <tr key={s}><td>{s}</td><td className="n">{porForn[s].length}</td><td className="ob">{[...porForn[s]].sort().map(formatarData).join(', ')}</td></tr>
              ))
            ) : (
              <tr><td colSpan={3} className="vazio">Os fornecedores aparecem aqui quando você lançar pedidos.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
