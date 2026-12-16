/**
 * Registro de falhas do totem. Fica no próprio aparelho (sobrevive a recarregar
 * a página e a ficar sem internet) e segue junto do sinal de presença para a aba
 * "Conexão". O canal de presença é público: nada de nome de cliente, corpo de
 * requisição ou endereço com parâmetros aqui.
 */
export interface Falha {
  em: string
  tipo: 'internet' | 'servidor' | 'pagamento' | 'codigo'
  texto: string
  /** Quantas vezes seguidas a mesma falha se repetiu. */
  vezes: number
}

const CHAVE = 'totem:log'
const MAXIMO = 20
const REPETIDA_MS = 5 * 60_000

let aoRegistrar: (() => void) | null = null

export function lerFalhas(): Falha[] {
  try {
    const lista = JSON.parse(localStorage.getItem(CHAVE) ?? '[]')
    return Array.isArray(lista) ? lista : []
  } catch {
    return []
  }
}

export function registrarFalha(tipo: Falha['tipo'], texto: string) {
  const lista = lerFalhas()
  const curto = texto.replace(/\?\S+/g, '').slice(0, 160)
  const agora = new Date()
  const ultima = lista[lista.length - 1]
  if (ultima && ultima.texto === curto && agora.getTime() - Date.parse(ultima.em) < REPETIDA_MS) {
    ultima.vezes += 1
    ultima.em = agora.toISOString()
  } else {
    lista.push({ em: agora.toISOString(), tipo, texto: curto, vezes: 1 })
  }
  try {
    localStorage.setItem(CHAVE, JSON.stringify(lista.slice(-MAXIMO)))
  } catch {
    return
  }
  aoRegistrar?.()
}

/** Liga a captura de erros de código, de rede e das chamadas ao servidor. */
export function capturarFalhas(publicar: () => void) {
  aoRegistrar = publicar

  window.addEventListener('error', (e) => {
    if (e.message) registrarFalha('codigo', `Erro na tela: ${e.message}`)
  })
  window.addEventListener('unhandledrejection', (e) => {
    const motivo = e.reason instanceof Error ? e.reason.message : String(e.reason)
    registrarFalha('codigo', `Erro não tratado: ${motivo}`)
  })
  window.addEventListener('offline', () => registrarFalha('internet', 'O totem ficou sem internet'))
  window.addEventListener('online', () => registrarFalha('internet', 'A internet do totem voltou'))

  const original = window.fetch.bind(window)
  window.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    // Só as rotas do nosso servidor (o Supabase também tem caminhos com /api/).
    const alvo = new URL(url, location.href)
    const rota = alvo.origin === location.origin ? /^\/api\/([\w-]+)/.exec(alvo.pathname)?.[1] : undefined
    if (!rota) return original(input, init)
    const tipo = /sumup|order|checkout/.test(rota) ? 'pagamento' : 'servidor'
    try {
      const res = await original(input, init)
      if (!res.ok) {
        const corpo = await res
          .clone()
          .json()
          .catch(() => null)
        const motivo = corpo?.code ?? corpo?.error ?? ''
        registrarFalha(tipo, `/api/${rota} respondeu ${res.status}${motivo ? `: ${motivo}` : ''}`)
      }
      return res
    } catch (err) {
      registrarFalha('internet', `Sem resposta do servidor em /api/${rota}`)
      throw err
    }
  }
}
