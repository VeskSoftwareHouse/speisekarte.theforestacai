/**
 * Últimas falhas do servidor, em memória: aparecem na aba "Conexão" para a
 * equipe logada. Somem quando o servidor reinicia (o log completo continua no
 * painel da hospedagem).
 */
export interface FalhaServidor {
  em: string
  tipo: 'pagamento' | 'codigo'
  texto: string
}

const falhas: FalhaServidor[] = []

export function registrarFalhaServidor(tipo: FalhaServidor['tipo'], texto: string) {
  falhas.push({ em: new Date().toISOString(), tipo, texto: texto.slice(0, 200) })
  if (falhas.length > 30) falhas.shift()
}

export function falhasDoServidor() {
  return [...falhas]
}
