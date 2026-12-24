import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@shared/supabaseClient'
import { retryLoad } from '@shared/retryLoad'
import { ESTOQUE_DESDE, normalizar } from '../components/recibosUtil'

export interface Recibo {
  id: string
  loja: string
  valor: number
  data: string
  categoria: string
  observacao: string | null
  foto_path: string | null
  /** Compra de estoque gerada por este recibo (null = só despesa). */
  pedido_compra_id?: string | null
  created_at: string
}

/** Item de insumo lido do recibo (ou lançado à mão) que dá entrada no estoque. */
export interface ItemCompraRecibo {
  insumo_id: string
  quantidade: number
  /** Valor total pago por este item, em CHF (null = desconhecido). */
  total: number | null
}

/** Linha de produto de um recibo (o que foi comprado e quanto custou), lida pela IA e conferida por você. */
export interface ProdutoLido {
  nome: string
  desc: string
  total: number | null
}

export interface ReciboProduto extends ProdutoLido {
  id: string
  recibo_id: string
}

export interface InsumoResumo {
  id: string
  nome: string
  unidade: string
}

export interface Faturamento {
  id: string
  data: string
  descricao: string
  valor: number
  created_at: string
}

export interface PedidoFornecedor {
  id: string
  data: string
  fornecedor: string
  descricao: string | null
  foto_path: string | null
  created_at: string
}

export interface ReciboInput {
  loja: string
  valor: number
  data: string
  categoria: string
  observacao: string | null
}

const BUCKET = 'recibos'

/** Reduz a foto (lado maior 1800 px, JPEG) antes de guardar e de mandar para a leitura. */
export async function reduzirFoto(file: Blob): Promise<Blob> {
  try {
    const bm = await createImageBitmap(file)
    const k = Math.min(1, 1800 / Math.max(bm.width, bm.height))
    const cv = document.createElement('canvas')
    cv.width = Math.round(bm.width * k)
    cv.height = Math.round(bm.height * k)
    cv.getContext('2d')!.drawImage(bm, 0, 0, cv.width, cv.height)
    return await new Promise<Blob>((res) => cv.toBlob((b) => res(b ?? file), 'image/jpeg', 0.82))
  } catch {
    return file
  }
}

export function blobParaBase64(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result).split(',')[1] ?? '')
    r.onerror = () => rej(r.error)
    r.readAsDataURL(blob)
  })
}

/**
 * Lê a foto com o Gemini (servidor) e devolve os campos extraídos. Falha com
 * mensagem legível para o painel mostrar; quem chama preenche à mão nesse caso.
 */
export async function lerFoto<T>(
  modo: 'recibo' | 'extrato' | 'pedido' | 'itens',
  fotos: Blob[],
  accessToken: string,
  insumos?: InsumoResumo[],
): Promise<T> {
  const imagens = await Promise.all(fotos.map(async (f) => ({ base64: await blobParaBase64(f), mimeType: f.type || 'image/jpeg' })))
  const res = await fetch('/api/read-receipt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ modo, imagens, insumos }),
  })
  const corpo = await res.json().catch(() => null)
  if (!res.ok) throw new Error(corpo?.error ?? 'Não consegui ler a foto.')
  return corpo.dados as T
}

/**
 * Dados da aba "Meus recibos": recibos, faturamento lançado à mão e pedidos
 * aos fornecedores. As fotos ficam num bucket privado; cada uma é aberta por
 * um link temporário, renovado a cada carga.
 */
export function useRecibos(userId: string, onEstoqueMudou: () => Promise<void>) {
  const [recibos, setRecibos] = useState<Recibo[]>([])
  const [faturamento, setFaturamento] = useState<Faturamento[]>([])
  const [pedidos, setPedidos] = useState<PedidoFornecedor[]>([])
  const [produtos, setProdutos] = useState<ReciboProduto[]>([])
  const [fotos, setFotos] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchAll = useCallback(async () => {
    const [r, f, p, pr] = await Promise.all([
      retryLoad(() => supabase.from('recibos').select('*').order('data', { ascending: false }), (x) => !!x.error),
      retryLoad(() => supabase.from('faturamento_manual').select('*').order('data', { ascending: false }), (x) => !!x.error),
      retryLoad(() => supabase.from('pedidos_fornecedor').select('*').order('data', { ascending: false }), (x) => !!x.error),
      // Tabela nova: se ainda não existe, o resto do painel segue funcionando.
      supabase.from('recibo_itens').select('id, recibo_id, nome, descricao, total'),
    ])
    const falha = r.error ?? f.error ?? p.error
    if (falha) {
      setError(
        /relation .* does not exist|schema cache/i.test(falha.message)
          ? 'As tabelas de recibos ainda não existem no Supabase: rode supabase/migracao-recibos.sql.'
          : falha.message,
      )
      setLoading(false)
      return
    }
    const rs = (r.data ?? []).map((x) => ({ ...x, valor: Number(x.valor) })) as Recibo[]
    const fs = (f.data ?? []).map((x) => ({ ...x, valor: Number(x.valor) })) as Faturamento[]
    const ps = (p.data ?? []) as PedidoFornecedor[]
    setRecibos(rs)
    setFaturamento(fs)
    setPedidos(ps)
    setProdutos(
      pr.error
        ? []
        : (pr.data ?? []).map((x) => ({ id: x.id, recibo_id: x.recibo_id, nome: x.nome, desc: x.descricao ?? '', total: x.total != null ? Number(x.total) : null })),
    )
    setError(null)
    setLoading(false)

    const caminhos = [...rs.map((x) => x.foto_path), ...ps.map((x) => x.foto_path)].filter((x): x is string => !!x)
    if (caminhos.length) {
      const { data } = await supabase.storage.from(BUCKET).createSignedUrls(caminhos, 3600)
      const mapa: Record<string, string> = {}
      for (const s of data ?? []) if (s.path && s.signedUrl) mapa[s.path] = s.signedUrl
      setFotos(mapa)
    }
  }, [])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  async function enviarFoto(foto: Blob): Promise<string> {
    const path = `${crypto.randomUUID()}.jpg`
    const { error: err } = await supabase.storage.from(BUCKET).upload(path, foto, { contentType: 'image/jpeg', upsert: false })
    if (err) {
      throw new Error(/bucket not found/i.test(err.message) ? 'O armazenamento de recibos ainda não foi criado: rode supabase/migracao-recibos.sql.' : err.message)
    }
    return path
  }

  async function apagarFoto(path: string | null) {
    if (path) await supabase.storage.from(BUCKET).remove([path])
  }

  /** Acha o fornecedor pelo nome da loja (sem acento e maiúsculas) ou cadastra um novo. */
  async function fornecedorDaLoja(loja: string): Promise<string> {
    const { data, error: err } = await supabase.from('fornecedores').select('id, nome')
    if (err) throw new Error(err.message)
    const alvo = normalizar(loja)
    const achado =
      (data ?? []).find((f) => normalizar(f.nome) === alvo) ??
      (data ?? []).find((f) => {
        const n = normalizar(f.nome)
        const menor = n.length < alvo.length ? n : alvo
        return menor.length >= 4 && (n.includes(alvo) || alvo.includes(n))
      })
    if (achado) return achado.id
    const { data: novo, error: errNovo } = await supabase.from('fornecedores').insert({ nome: loja, ativo: true }).select('id').single()
    if (errNovo) throw new Error(errNovo.message)
    return novo.id
  }

  /**
   * Compra de estoque a partir do recibo: fornecedor, pedido já recebido e as
   * entradas em movimentacoes_estoque (a última escrita, porque o histórico é
   * imutável). Em qualquer falha antes das entradas, desfaz o que foi criado.
   */
  async function salvarComCompra(input: ReciboInput, foto_path: string | null, itens: ItemCompraRecibo[], reciboExistenteId?: string): Promise<string> {
    if (input.data < ESTOQUE_DESDE) throw new Error('Só recibos de dezembro de 2026 em diante dão entrada no estoque.')
    const fornecedor_id = await fornecedorDaLoja(input.loja)
    const quando = new Date(`${input.data}T12:00:00`).toISOString()
    const { data: pedido, error: errPedido } = await supabase
      .from('pedidos_compra')
      .insert({ fornecedor_id, status: 'recebido', observacoes: 'Criado pelo recibo (Meus recibos)', criado_em: quando, recebido_em: quando })
      .select('id')
      .single()
    if (errPedido) throw new Error(errPedido.message)
    const desfazer = async () => {
      await supabase.from('pedidos_compra').delete().eq('id', pedido.id)
    }
    const { error: errItens } = await supabase.from('pedido_compra_itens').insert(
      itens.map((it) => ({
        pedido_compra_id: pedido.id,
        insumo_id: it.insumo_id,
        quantidade: it.quantidade,
        valor_unitario: it.total != null && it.quantidade > 0 ? Math.round((it.total / it.quantidade) * 100) / 100 : null,
      })),
    )
    if (errItens) {
      await desfazer()
      throw new Error(errItens.message)
    }
    const { data: recibo, error: errRecibo } = reciboExistenteId
      ? await supabase.from('recibos').update({ pedido_compra_id: pedido.id }).eq('id', reciboExistenteId).select('id').single()
      : await supabase
          .from('recibos')
          .insert({ ...input, foto_path, pedido_compra_id: pedido.id, updated_at: new Date().toISOString() })
          .select('id')
          .single()
    if (errRecibo) {
      await desfazer()
      throw new Error(
        /pedido_compra_id/i.test(errRecibo.message)
          ? 'Falta rodar supabase/migracao-recibos-estoque.sql no Supabase (vínculo do recibo com a compra).'
          : errRecibo.message,
      )
    }
    const { error: errMov } = await supabase.from('movimentacoes_estoque').insert(
      itens.map((it) => ({
        insumo_id: it.insumo_id,
        quantidade: it.quantidade,
        tipo: 'entrada_compra' as const,
        origem_tipo: 'pedido_compra',
        origem_id: pedido.id,
        observacoes: `Recibo: ${input.loja}`,
        criado_em: quando,
        criado_por: userId,
      })),
    )
    if (errMov) {
      if (reciboExistenteId) await supabase.from('recibos').update({ pedido_compra_id: null }).eq('id', recibo.id)
      else await supabase.from('recibos').delete().eq('id', recibo.id)
      await desfazer()
      throw new Error(errMov.message)
    }
    return recibo.id as string
  }

  /** Troca os produtos guardados do recibo pelos informados. Devolve um aviso se não foi possível. */
  async function gravarProdutos(reciboId: string, lista: ProdutoLido[]): Promise<string | null> {
    const { error: errDel } = await supabase.from('recibo_itens').delete().eq('recibo_id', reciboId)
    if (errDel) return semTabela(errDel.message)
    const validos = lista.filter((p) => p.nome.trim())
    if (validos.length) {
      const { error: errIns } = await supabase
        .from('recibo_itens')
        .insert(validos.map((p) => ({ recibo_id: reciboId, nome: p.nome.trim(), descricao: p.desc || null, total: p.total })))
      if (errIns) return semTabela(errIns.message)
    }
    return null
  }
  const semTabela = (m: string) =>
    /relation .* does not exist|schema cache/i.test(m)
      ? 'Recibo guardado, mas os itens não: falta rodar supabase/migracao-recibo-itens.sql no Supabase.'
      : 'Recibo guardado, mas não consegui guardar os itens: ' + m

  async function salvarRecibo(
    input: ReciboInput,
    atual: Recibo | null,
    novaFoto: Blob | null,
    itens: ItemCompraRecibo[] = [],
    produtosNovos?: ProdutoLido[],
  ): Promise<string | null> {
    let foto_path = atual?.foto_path ?? null
    if (novaFoto) {
      const novo = await enviarFoto(novaFoto)
      if (foto_path) void apagarFoto(foto_path)
      foto_path = novo
    }
    const comCompra = itens.length > 0 && !atual?.pedido_compra_id
    if (comCompra && !atual) {
      let novoId: string
      try {
        novoId = await salvarComCompra(input, foto_path, itens)
      } catch (e) {
        if (novaFoto && foto_path) void apagarFoto(foto_path)
        throw e
      }
      const aviso = produtosNovos ? await gravarProdutos(novoId, produtosNovos) : null
      await fetchAll()
      await onEstoqueMudou()
      return aviso
    }
    const linha = { ...input, foto_path, updated_at: new Date().toISOString() }
    const { data: salvo, error: err } = atual
      ? await supabase.from('recibos').update(linha).eq('id', atual.id).select('id').single()
      : await supabase.from('recibos').insert(linha).select('id').single()
    if (err) throw new Error(err.message)
    // Recibo já guardado que agora dá entrada no estoque (ex.: os de dezembro importados).
    if (comCompra && atual) {
      await salvarComCompra(input, foto_path, itens, atual.id)
      const aviso = produtosNovos ? await gravarProdutos(atual.id, produtosNovos) : null
      await fetchAll()
      await onEstoqueMudou()
      return aviso
    }
    const aviso = produtosNovos ? await gravarProdutos(salvo.id as string, produtosNovos) : null
    await fetchAll()
    return aviso
  }

  /**
   * Lê as fotos dos recibos que ainda não têm itens e guarda o que foi comprado.
   * Um por vez; para no primeiro erro (por exemplo, cota da IA do dia acabou).
   */
  async function lerItensAntigos(
    accessToken: string,
    progresso: (feitos: number, total: number) => void,
    cancelado: () => boolean,
  ): Promise<{ lidos: number; semItens: number; restantes: number; erro: string | null }> {
    const comItens = new Set(produtos.map((p) => p.recibo_id))
    const fila = recibos.filter((r) => r.foto_path && fotos[r.foto_path] && !comItens.has(r.id))
    const res = { lidos: 0, semItens: 0, restantes: 0, erro: null as string | null }
    for (let i = 0; i < fila.length; i++) {
      if (cancelado()) {
        res.restantes = fila.length - i
        break
      }
      progresso(i, fila.length)
      const r = fila[i]
      try {
        const resp = await fetch(fotos[r.foto_path!])
        if (!resp.ok) throw new Error('Não consegui abrir a foto guardada.')
        const blob = await reduzirFoto(await resp.blob())
        const v = await lerFoto<{ products?: { name: string; desc?: string; total: number | null }[] }>('itens', [blob], accessToken)
        const lista = (v.products ?? []).map((p) => ({ nome: p.name, desc: p.desc ?? '', total: p.total }))
        if (lista.length === 0) {
          res.semItens++
          continue
        }
        const aviso = await gravarProdutos(r.id, lista)
        if (aviso) throw new Error(aviso)
        res.lidos++
      } catch (e) {
        res.erro = e instanceof Error ? e.message : 'erro'
        res.restantes = fila.length - i
        break
      }
    }
    progresso(fila.length, fila.length)
    await fetchAll()
    return res
  }

  /** Apaga o recibo; se ele gerou uma compra, estorna as entradas e cancela a compra. */
  async function apagarRecibo(r: Recibo) {
    if (r.pedido_compra_id) {
      const { data: itens, error: errItens } = await supabase
        .from('pedido_compra_itens')
        .select('insumo_id, quantidade')
        .eq('pedido_compra_id', r.pedido_compra_id)
      if (errItens) throw new Error(errItens.message)
      if (itens?.length) {
        const { error: errMov } = await supabase.from('movimentacoes_estoque').insert(
          itens.map((it) => ({
            insumo_id: it.insumo_id,
            quantidade: -Number(it.quantidade),
            tipo: 'saida_manual' as const,
            origem_tipo: 'estorno_recibo',
            origem_id: r.pedido_compra_id,
            observacoes: `Estorno: recibo apagado (${r.loja})`,
            criado_por: userId,
          })),
        )
        if (errMov) throw new Error(errMov.message)
      }
      await supabase.from('pedidos_compra').update({ status: 'cancelado' }).eq('id', r.pedido_compra_id)
    }
    const { error: err } = await supabase.from('recibos').delete().eq('id', r.id)
    if (err) throw new Error(err.message)
    void apagarFoto(r.foto_path)
    await fetchAll()
    if (r.pedido_compra_id) await onEstoqueMudou()
  }

  /** Anexa fotos antigas (nome: AAAA-MM-DD_loja_valor_n.jpg) ao recibo de mesma data e valor que ainda está sem foto. */
  async function anexarFotos(arquivos: File[], progresso: (feitas: number, total: number) => void) {
    const livres = recibos.filter((r) => !r.foto_path)
    const usados = new Set<string>()
    const res = { anexadas: 0, semRecibo: [] as string[], falhas: [] as string[] }
    const imagens = arquivos.filter((f) => /\.jpe?g$/i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name))
    let feitas = 0
    for (const f of imagens) {
      progresso(feitas, imagens.length)
      const m = f.name.match(/^(\d{4}-\d\d-\d\d)_.+_(\d+(?:\.\d+)?)_\d+\.jpe?g$/i)
      const alvo = m && livres.find((r) => !usados.has(r.id) && r.data === m[1] && Math.abs(r.valor - Number(m[2])) < 0.005)
      if (!alvo) res.semRecibo.push(f.name)
      else {
        usados.add(alvo.id)
        try {
          const path = await enviarFoto(await reduzirFoto(f))
          const { error: err } = await supabase.from('recibos').update({ foto_path: path }).eq('id', alvo.id)
          if (err) throw new Error(err.message)
          res.anexadas++
        } catch (e) {
          res.falhas.push(`${f.name}: ${e instanceof Error ? e.message : 'erro'}`)
        }
      }
      feitas++
    }
    progresso(feitas, imagens.length)
    await fetchAll()
    return res
  }

  async function lancarFaturamento(data: string, descricao: string, valor: number) {
    const { error: err } = await supabase.from('faturamento_manual').insert({ data, descricao, valor })
    if (err) throw new Error(err.message)
    await fetchAll()
  }

  async function apagarFaturamento(id: string) {
    const { error: err } = await supabase.from('faturamento_manual').delete().eq('id', id)
    if (err) throw new Error(err.message)
    await fetchAll()
  }

  async function lancarPedido(data: string, fornecedor: string, descricao: string, foto: Blob | null) {
    const foto_path = foto ? await enviarFoto(foto) : null
    const { error: err } = await supabase.from('pedidos_fornecedor').insert({ data, fornecedor, descricao: descricao || null, foto_path })
    if (err) throw new Error(err.message)
    await fetchAll()
  }

  async function apagarPedido(p: PedidoFornecedor) {
    const { error: err } = await supabase.from('pedidos_fornecedor').delete().eq('id', p.id)
    if (err) throw new Error(err.message)
    void apagarFoto(p.foto_path)
    await fetchAll()
  }

  return {
    recibos,
    faturamento,
    pedidos,
    produtos,
    fotos,
    loading,
    error,
    salvarRecibo,
    lerItensAntigos,
    anexarFotos,
    apagarRecibo,
    lancarFaturamento,
    apagarFaturamento,
    lancarPedido,
    apagarPedido,
  }
}
