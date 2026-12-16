import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Reprecificação de carrinho e conferência de gorjeta, compartilhadas entre
 * todas as rotas que criam um pedido (cartão via sumup-create-checkout.ts,
 * dinheiro via create-cash-order.ts). Nenhuma delas pode confiar no que o
 * totem manda — um pedido forjado poderia declarar qualquer preço ou
 * qualquer gorjeta — então tudo aqui é refeito a partir do banco.
 */

interface SupabaseResult<T> {
  data: T | null
  error: unknown
}

/**
 * Repete uma consulta ao Supabase que falhou, antes de desistir. Existe
 * porque uma falha passageira aqui (a mesma classe de tropeço momentâneo já
 * visto no painel da equipe) derrubava o pedido inteiro com "Pedido
 * inválido" — sem log nenhum, então cada ocorrência virava um cliente parado
 * no totem sem ninguém conseguir dizer o motivo depois.
 */
async function withRetry<T>(label: string, attempt: () => PromiseLike<SupabaseResult<T>>): Promise<SupabaseResult<T>> {
  let result = await attempt()
  for (let i = 0; result.error && i < 2; i++) {
    console.error(`Supabase falhou em ${label} (tentativa ${i + 1}), tentando de novo`, result.error)
    await new Promise((resolve) => setTimeout(resolve, 400 * (i + 1)))
    result = await attempt()
  }
  return result
}

/**
 * Confere a gorjeta que o totem mandou contra as opções cadastradas.
 *
 * O valor vem do cliente, então não pode ser aceito de olhos fechados: um
 * pedido forjado poderia mandar uma gorjeta negativa e reduzir o total. Aqui a
 * lista sai do banco e os valores são recalculados para este subtotal — só
 * passa o que bate com alguma opção ativa. O que não bate vira zero, e o
 * pedido segue: uma gorjeta que não confere não é motivo para perder a venda.
 */
export async function resolveTip(
  supabase: SupabaseClient,
  enviado: unknown,
  subtotal: number,
): Promise<number> {
  if (typeof enviado !== 'number' || !Number.isFinite(enviado) || enviado <= 0) return 0

  const { data, error } = await supabase.from('tip_options').select('tipo, valor').eq('ativo', true)
  if (error || !data) return 0

  const permitidos = data.map((o: { tipo: string; valor: number }) => {
    const bruto = o.tipo === 'fixo' ? Number(o.valor) : (subtotal * Number(o.valor)) / 100
    return Math.round(bruto * 100) / 100
  })

  return permitidos.includes(Math.round(enviado * 100) / 100) ? enviado : 0
}

interface RawSelectedOption {
  option_id?: unknown
  quantidade?: unknown
}

export interface CartItemPayload {
  menu_item_id: string
  quantidade: number
  observacoes: string | null
  modifiers_selecionados: unknown
}

export interface ResolvedItem {
  menu_item_id: string
  nome_item: string
  quantidade: number
  observacoes: string | null
  modifiers_selecionados: unknown[]
  preco_unitario: number
  /** Descrição do produto, só quando `menu_items.descricao_na_comanda` está ligado — vai carimbada pra comanda da cozinha. */
  descricao_item: string | null
}

const MAX_QUANTIDADE_POR_ITEM = 30

/**
 * Reprecifica o carrinho a partir do banco. O totem manda `preco_unitario` só
 * para render otimista — nunca é o que se cobra: um pedido forjado poderia
 * declarar qualquer preço, então cada linha é refeita do zero a partir de
 * `menu_items.preco` mais o `preco_adicional` de cada opção de modifier
 * (também relido do banco, nunca do que o cliente mandou). Um item ou opção
 * que não existe mais, está indisponível, ou uma quantidade fora do razoável
 * derruba o pedido inteiro — não silenciosamente vira zero, como a gorjeta.
 */
export async function resolveItems(
  supabase: SupabaseClient,
  raw: unknown,
): Promise<ResolvedItem[] | null> {
  if (!Array.isArray(raw) || raw.length === 0) return null
  const cartItems = raw as CartItemPayload[]

  const menuItemIds = [...new Set(cartItems.map((it) => it.menu_item_id))]
  if (menuItemIds.some((id) => typeof id !== 'string' || !id)) return null

  const optionIds = [
    ...new Set(
      cartItems.flatMap((it) =>
        Array.isArray(it.modifiers_selecionados)
          ? (it.modifiers_selecionados as RawSelectedOption[])
              .map((o) => o.option_id)
              .filter((id): id is string => typeof id === 'string' && id.length > 0)
          : [],
      ),
    ),
  ]

  const [menuItemsRes, optionsRes, linksRes] = await Promise.all([
    withRetry('menu_items', () =>
      supabase
        .from('menu_items')
        .select('id, nome, descricao, preco, disponivel, descricao_na_comanda')
        .in('id', menuItemIds),
    ),
    optionIds.length > 0
      ? withRetry('modifier_options', () =>
          supabase
            .from('modifier_options')
            .select('id, modifier_id, nome, nome_i18n, preco_adicional, quantidade_maxima')
            .in('id', optionIds),
        )
      : Promise.resolve({ data: [], error: null }),
    // `*` de propósito: antes da migração a coluna max_inclusos não existe.
    withRetry('menu_item_modifiers', () =>
      supabase.from('menu_item_modifiers').select('*').in('menu_item_id', menuItemIds),
    ),
  ])
  if (linksRes.error || !linksRes.data) {
    console.error('resolveItems: não deu pra ler menu_item_modifiers', linksRes.error)
    return null
  }
  if (menuItemsRes.error || !menuItemsRes.data || optionsRes.error || !optionsRes.data) {
    console.error('resolveItems: não deu pra ler menu_items/modifier_options', {
      menuItemsError: menuItemsRes.error,
      optionsError: optionsRes.error,
    })
    return null
  }

  const modifierIds = [...new Set(optionsRes.data.map((o: { modifier_id: string }) => o.modifier_id))]
  const modifiersRes =
    modifierIds.length > 0
      ? await withRetry('modifiers', () => supabase.from('modifiers').select('id, nome').in('id', modifierIds))
      : { data: [], error: null }
  if (modifiersRes.error || !modifiersRes.data) {
    console.error('resolveItems: não deu pra ler modifiers', modifiersRes.error)
    return null
  }

  const menuItemById = new Map(menuItemsRes.data.map((m: { id: string }) => [m.id, m]))
  const optionById = new Map(optionsRes.data.map((o: { id: string }) => [o.id, o]))
  const modifierNameById = new Map(
    modifiersRes.data.map((g: { id: string; nome: string }) => [g.id, g.nome]),
  )

  const resolved: ResolvedItem[] = []
  for (const it of cartItems) {
    const quantidade = Number(it.quantidade)
    if (!Number.isInteger(quantidade) || quantidade <= 0 || quantidade > MAX_QUANTIDADE_POR_ITEM) {
      console.error('resolveItems: quantidade fora do razoável', { menu_item_id: it.menu_item_id, quantidade: it.quantidade })
      return null
    }

    const menuItem = menuItemById.get(it.menu_item_id) as
      | {
          id: string
          nome: string
          descricao: string | null
          preco: number
          disponivel: boolean
          descricao_na_comanda: boolean
        }
      | undefined
    if (!menuItem || !menuItem.disponivel) {
      console.error('resolveItems: item inexistente ou indisponível', { menu_item_id: it.menu_item_id })
      return null
    }

    const rawOptions = Array.isArray(it.modifiers_selecionados)
      ? (it.modifiers_selecionados as RawSelectedOption[])
      : []
    const resolvedOptions: unknown[] = []
    let addOnTotal = 0
    for (const raw of rawOptions) {
      if (typeof raw.option_id !== 'string') {
        console.error('resolveItems: option_id ausente/inválido no carrinho', { menu_item_id: it.menu_item_id })
        return null
      }
      const option = optionById.get(raw.option_id) as
        | {
            id: string
            modifier_id: string
            nome: string
            nome_i18n: Record<string, string>
            preco_adicional: number
            quantidade_maxima: number | null
          }
        | undefined
      if (!option) {
        console.error('resolveItems: opção de modifier inexistente', { menu_item_id: it.menu_item_id, option_id: raw.option_id })
        return null
      }
      // Quantas porções desta opção (ex: "3x Granola" — ver
      // ModifierOption.quantidade_maxima). Sem informar, 1 porção — o
      // comportamento de sempre. Um pedido forjado poderia mandar qualquer
      // número, então fica travado entre 1 e o máximo cadastrado da opção.
      const maximoOpcao = option.quantidade_maxima ?? 1
      const optQuantidade = raw.quantidade === undefined ? 1 : Number(raw.quantidade)
      if (!Number.isInteger(optQuantidade) || optQuantidade < 1 || optQuantidade > maximoOpcao) {
        console.error('resolveItems: quantidade de opção fora do permitido', {
          menu_item_id: it.menu_item_id,
          option_id: raw.option_id,
          quantidade: raw.quantidade,
          maximo: maximoOpcao,
        })
        return null
      }
      addOnTotal += Number(option.preco_adicional) * optQuantidade
      resolvedOptions.push({
        modifier_id: option.modifier_id,
        modifier_nome: modifierNameById.get(option.modifier_id) ?? '',
        option_id: option.id,
        option_nome: option.nome,
        option_nome_i18n: option.nome_i18n ?? {},
        preco_adicional: Number(option.preco_adicional),
        quantidade: optQuantidade,
      })
    }

    // Limite de ingredientes inclusos (sem custo) por grupo. Os pagos não contam.
    const inclusos = new Map<string, number>()
    for (const o of resolvedOptions as { modifier_id: string; preco_adicional: number; quantidade: number }[]) {
      if (o.preco_adicional > 0) continue
      inclusos.set(o.modifier_id, (inclusos.get(o.modifier_id) ?? 0) + o.quantidade)
    }
    for (const link of linksRes.data as { menu_item_id: string; modifier_id: string; max_inclusos?: number | null }[]) {
      if (link.menu_item_id !== menuItem.id || link.max_inclusos == null) continue
      if ((inclusos.get(link.modifier_id) ?? 0) > link.max_inclusos) {
        console.error('resolveItems: ingredientes inclusos acima do limite', { menu_item_id: menuItem.id, modifier_id: link.modifier_id })
        return null
      }
    }

    resolved.push({
      menu_item_id: menuItem.id,
      nome_item: menuItem.nome,
      quantidade,
      observacoes: typeof it.observacoes === 'string' ? it.observacoes.trim().slice(0, 500) || null : null,
      modifiers_selecionados: resolvedOptions,
      preco_unitario: Math.round((Number(menuItem.preco) + addOnTotal) * 100) / 100,
      descricao_item: menuItem.descricao_na_comanda && menuItem.descricao ? menuItem.descricao : null,
    })
  }
  return resolved
}
