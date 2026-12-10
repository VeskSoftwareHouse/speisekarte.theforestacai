import type { VercelRequest, VercelResponse } from './_http'

/**
 * Diagnóstico da configuração do servidor, sem expor segredo nenhum: diz só
 * se cada variável existe e tem o formato esperado, e se o banco responde com
 * a chave de serviço. Aberto de propósito, para conferir um deploy pelo
 * navegador; por isso nunca devolve valores, nem pedaços deles.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Método não permitido.' })
    return
  }
  const env = process.env
  const url = env.SUPABASE_URL ?? env.VITE_SUPABASE_URL ?? ''
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY ?? ''

  const urlOk = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)
  // Chave nova (sb_secret_...) ou antiga (JWT com três partes).
  const keyFormatOk = serviceKey.startsWith('sb_secret_') || serviceKey.split('.').length === 3

  let database: string = 'não testado'
  if (urlOk && serviceKey) {
    try {
      const r = await fetch(`${url}/rest/v1/orders?select=id&limit=1`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        signal: AbortSignal.timeout(8000),
      })
      database = r.ok ? 'ok' : `recusou (HTTP ${r.status})`
    } catch (e) {
      database = `sem conexão (${e instanceof Error ? e.message : 'erro'})`
    }
  }

  const has = (k: string) => Boolean(env[k])
  res.setHeader('Cache-Control', 'no-store')
  res.status(200).json({
    supabaseUrl: url ? (urlOk ? 'ok' : 'formato inválido') : 'ausente',
    serviceRoleKey: serviceKey ? (keyFormatOk ? 'ok' : 'formato inesperado') : 'ausente',
    database,
    anonKey: has('VITE_SUPABASE_ANON_KEY') ? 'ok' : 'ausente',
    sumupApiKey: has('SUMUP_API_KEY') ? 'ok' : 'ausente',
    sumupMerchantCode: has('SUMUP_MERCHANT_CODE') ? 'ok' : 'ausente',
    maquininhaTotem: has('SUMUP_READER_ID') && has('SUMUP_AFFILIATE_KEY') ? 'configurada' : 'não (checkout no navegador)',
    gemini: has('GEMINI_API_KEY') ? 'ok' : 'ausente',
  })
}
