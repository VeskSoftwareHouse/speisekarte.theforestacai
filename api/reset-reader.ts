import type { VercelRequest, VercelResponse } from './_http'
import { requireCaller } from './_auth.js'
import { registrarFalhaServidor } from './_errorLog.js'

/**
 * Botão "Reparar conexão" da aba Conexão: manda a maquininha do totem largar
 * qualquer cobrança pendurada e voltar à tela inicial. Só para a equipe logada.
 * Não mexe em pedido nenhum: o que já foi pago continua pago.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método não permitido.' })
    return
  }
  if (!(await requireCaller(req))) {
    res.status(401).json({ error: 'Faça login no painel.' })
    return
  }

  const { SUMUP_API_KEY, SUMUP_MERCHANT_CODE, SUMUP_READER_ID } = process.env
  if (!SUMUP_API_KEY || !SUMUP_MERCHANT_CODE || !SUMUP_READER_ID) {
    res.status(409).json({ error: 'Nenhuma maquininha configurada no servidor.' })
    return
  }

  try {
    const r = await fetch(
      `https://api.sumup.com/v0.1/merchants/${encodeURIComponent(SUMUP_MERCHANT_CODE)}` +
        `/readers/${encodeURIComponent(SUMUP_READER_ID)}/terminate`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${SUMUP_API_KEY}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
      },
    )
    // Maquininha já livre costuma devolver erro: não é falha de verdade.
    res.status(200).json({ ok: r.ok, status: r.status })
  } catch (err) {
    registrarFalhaServidor('pagamento', `Reparar conexão: a maquininha não respondeu (${err instanceof Error ? err.message : String(err)})`)
    res.status(200).json({ ok: false, status: 0 })
  }
}
