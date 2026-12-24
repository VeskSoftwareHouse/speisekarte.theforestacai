import type { VercelRequest, VercelResponse } from './_http'
import { GoogleGenAI } from '@google/genai'
import { requireCaller } from './_auth.js'

const geminiApiKey = process.env.GEMINI_API_KEY
const MODEL = 'gemini-3.6-flash'

/** Chaves de categoria aceitas — precisam bater com CATEGORIAS_RECIBO no painel. */
const CATEGORIAS =
  'comida (Comida e supermercado), restaurante (Restaurante e café), material (Material e loja), ' +
  'eletro (Eletrodomésticos), casa (Casa e contas), transporte (Transporte), saude (Saúde e farmácia), ' +
  'roupa (Roupas), outros (Outros)'

/** Linhas de produto do recibo, com nome genérico para somar o gasto por item (Bananen e Banane bio viram "Banana"). */
const PRODUTOS =
  '"products": uma entrada para cada linha de produto comprado, no formato {"name": nome genérico do produto em português, no singular, ' +
  'com inicial maiúscula e sem marca nem tamanho (ex.: Banana, Morango, Mirtilo, Leite, Pão, Queijo, Sabão), "desc": o texto da linha como está impresso, ' +
  '"total": valor pago por essa linha como número}. Reconheça alemão, francês e italiano (Bananen = Banana, Erdbeeren = Morango, Heidelbeeren = Mirtilo, ' +
  'Himbeeren = Framboesa, Milch = Leite). Não inclua linhas de total, subtotal, IVA/MWST, troco, pagamento ou pontos; ' +
  'um desconto sobre um produto reduz o total dessa linha, e desconto geral não vira linha.'

const PROMPTS: Record<string, string> = {
  itens:
    'Leia este recibo/cupom de compra (pode estar em alemão, francês, italiano, português ou inglês). ' +
    `Responda só com JSON: {${PRODUTOS}}. Se não conseguir ler, devolva {"products": []}.`,
  recibo:
    'Leia este recibo/cupom de compra (pode estar em alemão, francês, italiano, português ou inglês). ' +
    'Identifique a loja pelo nome ou logotipo impresso. Escolha a categoria pelos produtos comprados e pelo tipo de loja. ' +
    'Responda só com JSON: {"store": nome da loja, "amount": valor total pago como número, "date": "AAAA-MM-DD" ou null, ' +
    `"cat": uma destas chaves: ${CATEGORIAS}, ${PRODUTOS}}. Se não souber um campo, use null.`,
  extrato:
    'Leia este extrato bancário ou de cartão (pode estar em alemão, francês, italiano, português ou inglês). ' +
    'Liste só as saídas de dinheiro (compras, pagamentos, débitos), não os créditos nem saldos. ' +
    'Responda só com JSON: {"items":[{"date":"AAAA-MM-DD","desc":nome curto do estabelecimento ou descrição,"amount":valor positivo como número}]}.',
  pedido:
    'Leia esta foto de um pedido a fornecedor (nota de encomenda, confirmação, e-mail, lista ou fatura; pode estar em alemão, ' +
    'francês, italiano, português ou inglês). Identifique o fornecedor pelo nome ou logotipo. ' +
    'Responda só com JSON: {"sup": nome do fornecedor, "date": "AAAA-MM-DD" do pedido ou null, ' +
    '"items":[{"qty": quantidade com unidade como texto, "desc": produto}]}. Se não souber um campo, use null.',
}

/**
 * Lê a foto de um recibo, extrato ou pedido a fornecedor e devolve os campos
 * já extraídos, para a aba "Meus recibos" do painel preencher o formulário.
 * Só para a equipe logada: cada chamada gasta cota paga do Gemini.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método não permitido.' })
    return
  }
  if (!geminiApiKey) {
    res.status(500).json({ error: 'Servidor não configurado (GEMINI_API_KEY ausente).' })
    return
  }
  if (!(await requireCaller(req))) {
    res.status(401).json({ error: 'Faça login no painel.' })
    return
  }

  const modo = String(req.body?.modo ?? '')
  let prompt = PROMPTS[modo]
  // Itens de estoque: o painel manda a lista de insumos para a IA casar cada linha do recibo.
  const insumos = (Array.isArray(req.body?.insumos) ? (req.body.insumos as { id?: unknown; nome?: unknown; unidade?: unknown }[]) : [])
    .filter((i) => typeof i?.id === 'string' && typeof i?.nome === 'string' && typeof i?.unidade === 'string')
    .slice(0, 150)
    .map((i) => ({ id: String(i.id), nome: String(i.nome).slice(0, 60), unidade: String(i.unidade).slice(0, 10) }))
  if (modo === 'recibo' && insumos.length > 0) {
    prompt +=
      ' Além disso, devolva também "lines": uma entrada para cada linha de produto do recibo, no formato ' +
      '{"desc": texto da linha, "insumo_id": o id EXATO de um insumo da lista abaixo que seja claramente o mesmo ingrediente ou material, ' +
      'ou null se nenhum corresponder com segurança, "qty": quantidade comprada convertida para a unidade do insumo ' +
      '(ex.: 500 g de um insumo em kg = 0.5; 2 pacotes de 6 de um insumo em unidade = 12), "total": valor total pago por essa linha, ' +
      '"check": true quando a quantidade na unidade do insumo NÃO aparece no recibo (ex.: "6 x 2,99" de morangos sem o peso de cada embalagem): ' +
      'nesse caso ainda associe o insumo e use em qty o número de embalagens/unidades, marcando check true; senão check false}. ' +
      'Reconheça os nomes em alemão, francês e italiano (ex.: Erdbeeren = morango, Heidelbeeren = mirtilo, Bananen = banana, Kiwi = kiwi, ' +
      'Himbeeren = framboesa, Mango = manga, Milch = leite). Não associe por semelhança vaga de produto diferente: mantenha null quando houver dúvida. ' +
      'Insumos (id | nome | unidade): ' +
      insumos.map((i) => `${i.id} | ${i.nome} | ${i.unidade}`).join('; ')
  }
  const imagens = Array.isArray(req.body?.imagens) ? (req.body.imagens as { base64?: string; mimeType?: string }[]) : []
  if (!prompt || imagens.length === 0 || imagens.length > 6) {
    res.status(400).json({ error: 'Envie de 1 a 6 fotos.' })
    return
  }
  const partes = []
  let total = 0
  for (const img of imagens) {
    if (typeof img?.base64 !== 'string' || !img.mimeType?.startsWith('image/')) {
      res.status(400).json({ error: 'Foto inválida.' })
      return
    }
    total += img.base64.length
    partes.push({ inlineData: { data: img.base64, mimeType: img.mimeType } })
  }
  if (total > 12_000_000) {
    res.status(400).json({ error: 'As fotos são grandes demais — tente imagens menores.' })
    return
  }

  try {
    const client = new GoogleGenAI({ apiKey: geminiApiKey })
    const response = await client.models.generateContent({
      model: MODEL,
      contents: [{ role: 'user', parts: [...partes, { text: prompt }] }],
      config: { responseMimeType: 'application/json' },
    })
    const texto = response.text
    if (!texto) {
      res.status(502).json({ error: 'Resposta vazia ao ler a foto.' })
      return
    }
    const dados = JSON.parse(texto)
    if (modo === 'recibo' || modo === 'itens') {
      const brutos = Array.isArray(dados?.products) ? dados.products : []
      dados.products = brutos
        .filter((p: { name?: unknown }) => typeof p?.name === 'string' && p.name.trim())
        .slice(0, 120)
        .map((p: { name: string; desc?: unknown; total?: unknown }) => ({
          name: p.name.trim().slice(0, 60),
          desc: String(p.desc ?? '').slice(0, 100),
          total: p.total != null && !isNaN(Number(p.total)) ? Math.round(Number(p.total) * 100) / 100 : null,
        }))
    }
    if (modo === 'recibo') {
      const ids = new Set(insumos.map((i) => i.id))
      const linhas = Array.isArray(dados?.lines) ? dados.lines : []
      dados.lines = linhas
        .filter((l: { insumo_id?: unknown; qty?: unknown }) => typeof l?.insumo_id === 'string' && ids.has(l.insumo_id) && Number(l.qty) > 0)
        .map((l: { desc?: unknown; insumo_id: string; qty: unknown; total?: unknown; check?: unknown }) => ({
          desc: String(l.desc ?? '').slice(0, 80),
          check: l.check === true,
          insumo_id: l.insumo_id,
          qty: Math.round(Number(l.qty) * 1000) / 1000,
          total: l.total != null && !isNaN(Number(l.total)) ? Math.round(Number(l.total) * 100) / 100 : null,
        }))
    }
    res.status(200).json({ dados })
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Erro ao ler a foto.' })
  }
}
