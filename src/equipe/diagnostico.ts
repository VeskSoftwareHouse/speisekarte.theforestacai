import type { TotemPresence } from '@shared/totemPresence'

export interface Reader {
  papel: 'totem' | 'balanca'
  idFinal: string
  erro?: string
  nome?: string | null
  modelo?: string | null
  serie?: string | null
  pareamento?: string | null
  online?: boolean
  estado?: string | null
  bateria?: number | null
  rede?: string | null
  firmware?: string | null
  ultimaAtividade?: string | null
}

export interface Problema {
  id: string
  grave: boolean
  titulo: string
  causa: string
  fazer: string
}

export interface Verificacao {
  nome: string
  /** Equipamentos e rede ou serviços do sistema: viram dois blocos na tela. */
  grupo: 'loja' | 'sistema'
  ok: boolean | null
}

export interface Entrada {
  online: boolean
  canalOk: boolean
  erroConsulta: string | null
  saude: Record<string, string> | null
  totem: TotemPresence | null
  totemVisto: TotemPresence | null
  telas: number
  readers: Reader[] | null
  /** Última bateria informada pela maquininha do totem enquanto respondia. */
  ultimaBateria: number | null
}

const quando = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

const SERVICOS: [string, string, string, string][] = [
  ['database', 'Banco de dados', 'Sem o banco, nenhum pedido é gravado.', 'Confira se o projeto no Supabase está ativo.'],
  ['serviceRoleKey', 'Chave do banco no servidor', 'O servidor não consegue gravar pedidos.', 'Revise SUPABASE_SERVICE_ROLE_KEY na Hostinger.'],
  ['sumupApiKey', 'Chave da SumUp', 'Pagamentos não funcionam.', 'Revise SUMUP_API_KEY na Hostinger.'],
  ['sumupMerchantCode', 'Código da conta SumUp', 'Pagamentos não funcionam.', 'Revise SUMUP_MERCHANT_CODE na Hostinger.'],
  ['maquininhaTotem', 'Maquininha configurada', 'O totem não envia a cobrança para a maquininha.', 'Revise SUMUP_READER_ID e SUMUP_AFFILIATE_KEY na Hostinger.'],
  ['gemini', 'Assistente Tuco e traduções', 'O Tuco e a tradução automática param.', 'Revise GEMINI_API_KEY na Hostinger.'],
]

const servicoOk = (v: string | undefined) => v === 'ok' || v === 'configurada'

export function diagnosticar(e: Entrada): { problemas: Problema[]; verificacoes: Verificacao[] } {
  const problemas: Problema[] = []
  const add = (id: string, grave: boolean, titulo: string, causa: string, fazer: string) =>
    problemas.push({ id, grave, titulo, causa, fazer })

  if (!e.online) {
    add('rede', true, 'Este aparelho está sem internet', 'O painel não recebe pedidos nem atualizações.', 'Confira o Wi-Fi ou o cabo deste computador ou tablet.')
  } else {
    if (e.erroConsulta) {
      add('servidor', true, 'O servidor do site não respondeu', e.erroConsulta, 'Recarregue o painel. Se continuar, veja se o site abre e se a aplicação está ativa na Hostinger.')
    }
    if (!e.canalOk) {
      add('tempo-real', true, 'Conexão em tempo real caída', 'Pedidos novos podem não aparecer sozinhos e o totem não é monitorado.', 'Recarregue a página. Se continuar, confira a internet da loja e o Supabase.')
    }
  }

  if (e.saude) {
    for (const [chave, nome, causa, fazer] of SERVICOS) {
      const valor = e.saude[chave]
      if (!servicoOk(valor)) add(chave, chave !== 'gemini', `${nome}: ${valor ?? 'sem resposta'}`, causa, fazer)
    }
  }

  // Sem o canal, não dá para afirmar nada sobre o totem.
  if (e.canalOk && !e.totem) {
    add(
      'totem',
      true,
      'Totem sem sinal',
      e.totemVisto
        ? `Último sinal em ${quando(e.totemVisto.enviadoEm)}. Ele foi desligado, perdeu a internet ou a página foi fechada.`
        : 'Está desligado, sem internet, com a página fechada ou fora do modo totem.',
      'Ligue o totem, confira o Wi-Fi dele e abra (ou recarregue) o cardápio.',
    )
  }
  if (e.telas > 1) {
    add('telas', false, `${e.telas} telas em modo totem`, 'Mais de um aparelho ou aba está aberto como totem.', 'Feche o modo totem nos aparelhos que não são o totem.')
  }

  const leitor = e.readers?.find((r) => r.papel === 'totem')
  if (!e.erroConsulta && e.readers) {
    if (!leitor) {
      add('leitor-config', true, 'Nenhuma maquininha configurada', 'O servidor não tem o ID da maquininha do totem.', 'Cadastre SUMUP_READER_ID na Hostinger.')
    } else if (leitor.erro) {
      add('pareamento', true, 'Falha de pareamento ou de consulta', leitor.erro, 'Na Solo, abra Verbindungen → API e pareie de novo. Se trocou de aparelho, atualize SUMUP_READER_ID.')
    } else {
      if (leitor.pareamento && leitor.pareamento !== 'paired') {
        add('pareamento', true, 'Maquininha não pareada', `A SumUp informa o pareamento como "${leitor.pareamento}".`, 'Na Solo, abra Verbindungen → API → Verbinden e refaça o pareamento.')
      }
      if (!leitor.online) {
        const semBateria = e.ultimaBateria !== null && e.ultimaBateria <= 10
        add(
          'leitor-offline',
          true,
          semBateria ? 'Maquininha apagada, provavelmente sem bateria' : 'Maquininha sem conexão',
          semBateria
            ? `A última bateria informada foi ${e.ultimaBateria}%.`
            : 'Está desligada, sem Wi-Fi ou fora da tela API. O pagamento no totem vai falhar.',
          'Ligue-a na tomada, confira o Wi-Fi e abra Verbindungen → API → Verbinden.',
        )
      } else if (leitor.bateria != null && leitor.bateria <= 20) {
        add('bateria', leitor.bateria <= 10, `Bateria da maquininha em ${leitor.bateria}%`, 'Ela pode desligar no meio do atendimento.', 'Deixe a Solo na tomada.')
      }
      if (leitor.estado === 'UPDATING_FIRMWARE') {
        add('atualizando', false, 'Maquininha atualizando o sistema', 'Não aceita cobranças enquanto atualiza.', 'Aguarde terminar sem desligar.')
      }
    }
  }

  const sabeTotem = e.canalOk
  const sabeLeitor = !e.erroConsulta && !!e.readers
  const verificacoes: Verificacao[] = [
    { nome: 'Internet deste aparelho', grupo: 'loja', ok: e.online },
    { nome: 'Servidor do site', grupo: 'sistema', ok: !e.erroConsulta },
    { nome: 'Tempo real', grupo: 'sistema', ok: e.canalOk },
    { nome: 'Totem', grupo: 'loja', ok: sabeTotem ? !!e.totem : null },
    { nome: 'Maquininha', grupo: 'loja', ok: sabeLeitor ? !!leitor && !leitor.erro && !!leitor.online : null },
    ...SERVICOS.map(([chave, nome]) => ({ nome, grupo: 'sistema' as const, ok: e.saude ? servicoOk(e.saude[chave]) : null })),
  ]

  return { problemas: problemas.sort((a, b) => Number(b.grave) - Number(a.grave)), verificacoes }
}
