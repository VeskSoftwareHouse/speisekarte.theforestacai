import type { VercelRequest, VercelResponse } from './_http'
import { createClient } from '@supabase/supabase-js'
import { resolveItems, resolveTip } from './_orderPricing.js'

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

/**
 * Cria um pedido para pagar em dinheiro no caixa. Não fala com a SumUp — só
 * grava o pedido como `aguardando_dinheiro`, no mesmo formato (e com a mesma
 * reprecificação a partir do banco) que sumup-create-checkout.ts usa pro
 * cartão. Quem tira o pedido dessa espera é a equipe, conferindo o troco no
 * painel (update direto na tabela, permitido pela RLS pra quem está logado —
 * ver supabase/schema.sql).
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método não permitido.' })
    return
  }
  // Pagamento em dinheiro desativado a pedido da loja (11/12/2026).
  // Para religar: CASH_ENABLED=1 no ambiente (e devolver o botão no totem).
  if (process.env.CASH_ENABLED !== '1') {
    res.status(410).json({ code: 'cash_disabled', error: 'Pagamento em dinheiro desativado.' })
    return
  }

  if (!supabaseUrl || !serviceRoleKey) {
    res.status(500).json({ error: 'Servidor não configurado (SUPABASE_SERVICE_ROLE_KEY ausente).' })
    return
  }

  const { items, customerName, tip } = req.body ?? {}
  if (typeof customerName !== 'string' || !customerName.trim()) {
    res.status(400).json({ error: 'Nome do pedido é obrigatório.' })
    return
  }
  const cleanCustomerName = customerName.trim().slice(0, 80)

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const cartItems = await resolveItems(supabase, items)
  if (!cartItems) {
    res.status(400).json({ error: 'Pedido inválido.' })
    return
  }
  const subtotal = cartItems.reduce((sum, it) => sum + it.preco_unitario * it.quantidade, 0)
  if (!(subtotal > 0)) {
    res.status(400).json({ error: 'Valor do pedido inválido.' })
    return
  }
  const tipAmount = await resolveTip(supabase, tip, subtotal)
  const total = Number((subtotal + tipAmount).toFixed(2))

  const { data: order, error: orderErr } = await supabase
    .from('orders')
    .insert({
      status: 'aguardando_dinheiro',
      valor_pago: total,
      gorjeta: tipAmount,
      nome_cliente: cleanCustomerName,
    })
    .select()
    .single()
  if (orderErr || !order) {
    console.error('create-cash-order: falha ao inserir em orders', orderErr)
    res.status(400).json({ error: orderErr?.message ?? 'Não foi possível criar o pedido.' })
    return
  }

  const orderItemsPayload = cartItems.map((it) => ({
    order_id: order.id,
    menu_item_id: it.menu_item_id,
    nome_item: it.nome_item,
    quantidade: it.quantidade,
    observacoes: it.observacoes,
    modifiers_selecionados: it.modifiers_selecionados,
    preco_unitario: it.preco_unitario,
    descricao_item: it.descricao_item,
  }))
  const { error: itemsErr } = await supabase.from('order_items').insert(orderItemsPayload)
  if (itemsErr) {
    console.error('create-cash-order: falha ao inserir em order_items', { orderId: order.id, itemsErr })
    await supabase.from('orders').delete().eq('id', order.id)
    res.status(400).json({ error: itemsErr.message })
    return
  }

  res.status(200).json({ orderId: order.id, total })
}
