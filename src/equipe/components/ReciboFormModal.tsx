import { useRef, useState } from 'react'
import { Camera, ImagePlus, Loader, Plus, Trash2, X } from 'lucide-react'
import { lerFoto, reduzirFoto, type InsumoResumo, type ItemCompraRecibo, type ProdutoLido, type Recibo, type ReciboInput } from '../hooks/useRecibos'
import { CATEGORIAS_RECIBO, ESTOQUE_DESDE, dinheiro, formatarData, normalizar } from './recibosUtil'

interface Props {
  recibo: Recibo | null
  fotoAtual: string | null
  accessToken: string
  /** Recibos já guardados, para avisar de duplicidade (mesma loja, valor e data). */
  existentes: Recibo[]
  /** Insumos do estoque: a IA casa as linhas do recibo com eles e o recibo dá entrada. */
  insumos: InsumoResumo[]
  /** Itens já guardados deste recibo (para conferir e corrigir). */
  produtosIniciais?: ProdutoLido[]
  inicial?: Partial<ReciboInput>
  dataPadrao: string
  onClose: () => void
  onSave: (input: ReciboInput, novaFoto: Blob | null, itens: ItemCompraRecibo[], produtos?: ProdutoLido[]) => Promise<void>
}

interface LinhaLida {
  desc: string
  insumo_id: string
  qty: number
  total: number | null
  /** true = o recibo não mostra a quantidade na unidade do insumo: conferir. */
  check?: boolean
}

/** Linha editável de item de estoque (campos de texto para aceitar digitação parcial). */
interface ItemForm {
  chave: number
  insumo_id: string
  qtd: string
  total: string
  desc: string
  conferir?: boolean
}

interface Leitura {
  store: string | null
  amount: number | string | null
  date: string | null
  cat: string | null
  lines?: LinhaLida[]
  products?: { name: string; desc?: string; total: number | null }[]
}

export default function ReciboFormModal({ recibo, fotoAtual, accessToken, existentes, insumos, produtosIniciais, inicial, dataPadrao, onClose, onSave }: Props) {
  const [loja, setLoja] = useState(recibo?.loja ?? inicial?.loja ?? '')
  const [valor, setValor] = useState(recibo ? String(recibo.valor) : inicial?.valor != null ? String(inicial.valor) : '')
  const [data, setData] = useState(recibo?.data ?? inicial?.data ?? dataPadrao)
  const [categoria, setCategoria] = useState(recibo?.categoria ?? 'comida')
  const [observacao, setObservacao] = useState(recibo?.observacao ?? '')
  const [foto, setFoto] = useState<Blob | null>(null)
  const [previa, setPrevia] = useState<string | null>(fotoAtual)
  const [msg, setMsg] = useState('')
  const [lendo, setLendo] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [duplicidadeAvisada, setDuplicidadeAvisada] = useState<string | null>(null)
  const [itens, setItens] = useState<ItemForm[]>([])
  const [darEntrada, setDarEntrada] = useState(false)
  const [produtos, setProdutos] = useState<ProdutoLido[]>(() => (produtosIniciais ?? []).map((p) => ({ nome: p.nome, desc: p.desc, total: p.total })))
  /** Só manda os itens para gravar quando foram lidos de novo ou mexidos aqui. */
  const [produtosMexidos, setProdutosMexidos] = useState(false)
  const [detectado, setDetectado] = useState(false)
  const proximaChave = useRef(1)
  const jaDeuEntrada = !!recibo?.pedido_compra_id
  /** Só recibos de dezembro de 2026 em diante podem dar entrada no estoque. */
  const dentroDoPeriodo = data >= ESTOQUE_DESDE
  const podeEstoque = insumos.length > 0 && !jaDeuEntrada && dentroDoPeriodo
  const camera = useRef<HTMLInputElement>(null)
  const biblioteca = useRef<HTMLInputElement>(null)

  function achaDuplicado(l: string, v: number, d: string) {
    const s = normalizar(l)
    if (isNaN(v) || !d) return null
    return (
      existentes.find((r) => {
        if (r.id === recibo?.id || r.data !== d || Math.abs(r.valor - v) >= 0.005) return false
        const o = normalizar(r.loja)
        return !s || !o || o.includes(s) || s.includes(o) || o.slice(0, 4) === s.slice(0, 4)
      }) ?? null
    )
  }

  const textoDuplicado = (r: Recibo) =>
    `Atenção: este recibo parece já estar guardado (${r.loja}, ${dinheiro(r.valor)}, ${formatarData(r.data)}). Se for mesmo outra compra, toque em Salvar para guardar assim mesmo.`

  async function escolher(file: File | undefined) {
    if (!file) return
    setMsg('Preparando a foto…')
    const reduzida = await reduzirFoto(file)
    setFoto(reduzida)
    setPrevia(URL.createObjectURL(reduzida))
    await ler(reduzida)
  }

  /** "Ler de novo": usa a foto recém-escolhida ou, num recibo já guardado, a foto que está salva. */
  async function lerDeNovo() {
    if (foto) return ler(foto)
    if (!fotoAtual) return
    setLendo(true)
    setMsg('Abrindo a foto guardada…')
    try {
      const res = await fetch(fotoAtual)
      if (!res.ok) throw new Error('Não consegui abrir a foto guardada.')
      const blob = await res.blob()
      await ler(blob)
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Não consegui abrir a foto guardada.')
      setLendo(false)
    }
  }

  async function ler(blob: Blob) {
    setLendo(true)
    setMsg('Lendo o recibo e preenchendo os campos…')
    try {
      const v = await lerFoto<Leitura>('recibo', [blob], accessToken, jaDeuEntrada ? undefined : insumos)
      let l = loja
      let val = valor
      let d = data
      if (v?.store) {
        l = String(v.store).slice(0, 80)
        setLoja(l)
      }
      if (v?.amount != null && !isNaN(Number(v.amount))) {
        val = Number(v.amount).toFixed(2)
        setValor(val)
      }
      let extra = ''
      if (v?.date && /^\d{4}-\d{2}-\d{2}$/.test(v.date)) {
        d = v.date
        setData(d)
        extra = ` Este recibo é de ${new Date(d + 'T00:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })} e será guardado nesse mês.`
      }
      if (v?.products) {
        setProdutos(v.products.map((p) => ({ nome: p.name, desc: p.desc ?? '', total: p.total })))
        setProdutosMexidos(true)
        if (v.products.length) extra += ` Li ${v.products.length} produto${v.products.length > 1 ? 's' : ''} para o gasto por item.`
      }
      if (v?.cat && CATEGORIAS_RECIBO.some((c) => c.id === v.cat)) setCategoria(v.cat)
      if (!jaDeuEntrada && v?.lines?.length && (!v.date || v.date >= ESTOQUE_DESDE) && d >= ESTOQUE_DESDE) {
        setItens(
          v.lines.map((l) => ({ chave: proximaChave.current++, insumo_id: l.insumo_id, qtd: String(l.qty), total: l.total != null ? l.total.toFixed(2) : '', desc: l.desc, conferir: l.check === true })),
        )
        setDarEntrada(true)
        setDetectado(true)
        extra += ` Encontrei ${v.lines.length} item${v.lines.length > 1 ? 's' : ''} de insumo: confira abaixo antes de salvar.`
      } else if (!jaDeuEntrada) {
        setItens([])
        setDarEntrada(false)
        setDetectado(false)
      }
      const dup = achaDuplicado(l, parseFloat(val), d)
      if (dup) {
        setDuplicidadeAvisada(`${l}|${val}|${d}`)
        setMsg(textoDuplicado(dup))
      } else {
        setMsg('Preenchido automaticamente. Confira e toque em Salvar.' + extra)
      }
    } catch (e) {
      setMsg(`${e instanceof Error ? e.message : 'Não consegui ler a foto.'} Preencha à mão.`)
    } finally {
      setLendo(false)
    }
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseFloat(valor)
    if (!loja.trim() || isNaN(v) || !data) {
      setMsg('Preencha loja, valor e data.')
      return
    }
    const chave = `${loja.trim()}|${valor}|${data}`
    const dup = achaDuplicado(loja, v, data)
    if (dup && duplicidadeAvisada !== chave) {
      setDuplicidadeAvisada(chave)
      setMsg(textoDuplicado(dup))
      return
    }
    let lancar: ItemCompraRecibo[] = []
    if (podeEstoque && darEntrada) {
      const ok = itens.every((i) => i.insumo_id && parseFloat(i.qtd) > 0)
      if (!itens.length || !ok) {
        setMsg('Escolha o insumo e a quantidade de cada item, ou desligue "Dar entrada no estoque".')
        return
      }
      lancar = itens.map((i) => ({ insumo_id: i.insumo_id, quantidade: Math.round(parseFloat(i.qtd) * 1000) / 1000, total: i.total === '' || isNaN(parseFloat(i.total)) ? null : parseFloat(i.total) }))
    }
    setSalvando(true)
    setMsg('Salvando…')
    try {
      await onSave(
        { loja: loja.trim(), valor: Math.round(v * 100) / 100, data, categoria, observacao: observacao.trim() || null },
        foto,
        lancar,
        produtosMexidos ? produtos : undefined,
      )
      onClose()
    } catch (err) {
      setMsg('Não foi possível salvar: ' + (err instanceof Error ? err.message : 'erro'))
      setSalvando(false)
    }
  }

  return (
    <div className="admin-modal-overlay" onClick={onClose}>
      <div className="admin-modal admin-modal--sm" onClick={(e) => e.stopPropagation()}>
        <header className="admin-modal__header">
          <h2>{recibo ? 'Editar recibo' : 'Novo recibo'}</h2>
          <button className="admin-modal__close" onClick={onClose} aria-label="Fechar">
            <X size={20} strokeWidth={2} />
          </button>
        </header>

        <form className="admin-form" onSubmit={enviar}>
          <div className="rec-foto">
            {previa ? <img src={previa} alt="Foto do recibo" /> : <span>Nenhuma foto ainda</span>}
          </div>
          <div className="rec-foto__botoes">
            <button type="button" className="btn btn-outline" onClick={() => camera.current?.click()} disabled={lendo}>
              <Camera size={18} /> Tirar foto
            </button>
            <button type="button" className="btn btn-outline" onClick={() => biblioteca.current?.click()} disabled={lendo}>
              <ImagePlus size={18} /> Da biblioteca
            </button>
            {/* Só num recibo já guardado: ao subir um novo, a foto já é lida sozinha. */}
            {recibo && (foto || fotoAtual) && (
              <button type="button" className="btn btn-outline" onClick={lerDeNovo} disabled={lendo}>
                {lendo ? <Loader size={18} className="admin-spin" /> : null} Ler de novo
              </button>
            )}
          </div>
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => escolher(e.target.files?.[0])} />
          <input ref={biblioteca} type="file" accept="image/*" hidden onChange={(e) => escolher(e.target.files?.[0])} />
          {msg && (
            <p className="admin-form__hint rec-msg" role="status">
              {lendo && <Loader size={16} className="admin-spin" aria-hidden />}
              {msg}
            </p>
          )}

          <label className="admin-form__field">
            <span>Loja</span>
            <input value={loja} onChange={(e) => setLoja(e.target.value)} placeholder="Ex.: Migros" required />
          </label>
          <div className="rec-duas">
            <label className="admin-form__field">
              <span>Valor (CHF)</span>
              <input type="number" step="0.01" min="0" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} required />
            </label>
            <label className="admin-form__field">
              <span>Data</span>
              <input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
            </label>
          </div>
          <label className="admin-form__field">
            <span>Categoria</span>
            <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              {CATEGORIAS_RECIBO.map((c) => (
                <option key={c.id} value={c.id}>{c.nome}</option>
              ))}
            </select>
          </label>
          <label className="admin-form__field">
            <span>Observação</span>
            <textarea rows={2} value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Opcional" />
          </label>

          {produtos.length > 0 && (
            <section className="rec-prod">
              <h3>Itens do recibo ({produtos.length})</h3>
              <small>Usados no “Gasto por item”. Corrija o nome ou tire o que não for produto.</small>
              {produtos.map((p, i) => (
                <div key={i} className="rec-prod__linha" title={p.desc || undefined}>
                  <input
                    value={p.nome}
                    aria-label="Nome do item"
                    onChange={(e) => {
                      setProdutos(produtos.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)))
                      setProdutosMexidos(true)
                    }}
                  />
                  <em>{p.total != null ? dinheiro(p.total) : '—'}</em>
                  <button
                    type="button"
                    className="rec-compra__x"
                    aria-label={`Tirar ${p.nome}`}
                    onClick={() => {
                      setProdutos(produtos.filter((_, j) => j !== i))
                      setProdutosMexidos(true)
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              <small>Soma dos itens: {dinheiro(produtos.reduce((a, p) => a + (p.total ?? 0), 0))}</small>
            </section>
          )}

          {insumos.length > 0 && !jaDeuEntrada && !dentroDoPeriodo && (
            <p className="admin-form__hint">Só recibos de dezembro de 2026 em diante dão entrada no estoque. Este fica só como despesa.</p>
          )}
          {podeEstoque && (
            <section className="rec-compra">
              <label className="rec-compra__cab">
                <input
                  type="checkbox"
                  checked={darEntrada}
                  onChange={(e) => {
                    setDarEntrada(e.target.checked)
                    if (e.target.checked && itens.length === 0) setItens([{ chave: proximaChave.current++, insumo_id: '', qtd: '', total: '', desc: '' }])
                  }}
                />
                <span>
                  <b>Dar entrada no estoque</b>
                  <small>
                    {detectado
                      ? 'Reconheci itens de insumo neste recibo. Cria a compra e soma nos insumos.'
                      : 'Marque se este recibo é de insumos. Cria a compra e soma nos insumos.'}
                  </small>
                </span>
              </label>
              {darEntrada && (
                <>
                  {itens.map((it) => (
                    <div key={it.chave} className="rec-compra__item">
                      <select
                        value={it.insumo_id}
                        onChange={(e) => setItens(itens.map((x) => (x.chave === it.chave ? { ...x, insumo_id: e.target.value } : x)))}
                        aria-label="Insumo"
                      >
                        <option value="">Escolha o insumo…</option>
                        {insumos.map((i) => (
                          <option key={i.id} value={i.id}>{i.nome}</option>
                        ))}
                      </select>
                      <div className="rec-compra__linha">
                        <label>
                          <input
                            type="number"
                            step="0.001"
                            min="0"
                            inputMode="decimal"
                            placeholder="Qtd"
                            value={it.qtd}
                            onChange={(e) => setItens(itens.map((x) => (x.chave === it.chave ? { ...x, qtd: e.target.value } : x)))}
                          />
                          <em>{insumos.find((i) => i.id === it.insumo_id)?.unidade ?? ''}</em>
                        </label>
                        <label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            inputMode="decimal"
                            placeholder="Total"
                            value={it.total}
                            onChange={(e) => setItens(itens.map((x) => (x.chave === it.chave ? { ...x, total: e.target.value } : x)))}
                          />
                          <em>CHF</em>
                        </label>
                        <button type="button" className="rec-compra__x" aria-label="Tirar item" onClick={() => setItens(itens.filter((x) => x.chave !== it.chave))}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                      {it.conferir && (
                        <small className="rec-compra__alerta">O recibo não mostra o peso: confira se a quantidade está na unidade do insumo.</small>
                      )}
                      {it.desc && <small className="rec-compra__desc">No recibo: {it.desc}</small>}
                    </div>
                  ))}
                  <button type="button" className="btn btn-outline" onClick={() => setItens([...itens, { chave: proximaChave.current++, insumo_id: '', qtd: '', total: '', desc: '' }])}>
                    <Plus size={16} /> Adicionar item
                  </button>
                </>
              )}
            </section>
          )}
          {jaDeuEntrada && (
            <p className="admin-form__hint">Este recibo já deu entrada no estoque. Mudanças aqui não alteram a compra; para desfazer, apague o recibo.</p>
          )}

          <div className="admin-form__actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={salvando || lendo}>Salvar</button>
          </div>
        </form>
      </div>
    </div>
  )
}
