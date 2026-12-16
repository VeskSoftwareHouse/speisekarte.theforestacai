import type { VercelRequest, VercelResponse } from './_http'
import { requireCaller } from './_auth.js'
import { falhasDoServidor } from './_errorLog.js'

/**
 * Estado das maquininhas para a aba "Conexão" do painel. Só para a equipe
 * logada; a chave da SumUp fica no servidor e o ID do leitor vai cortado.
 */

async function sumup<T>(path: string): Promise<{ ok: boolean; status: number; body: T | null }> {
  const r = await fetch(`https://api.sumup.com/v0.1/merchants/${process.env.SUMUP_MERCHANT_CODE}${path}`, {
    headers: { Authorization: `Bearer ${process.env.SUMUP_API_KEY}` },
    signal: AbortSignal.timeout(8000),
  })
  return { ok: r.ok, status: r.status, body: (await r.json().catch(() => null)) as T | null }
}

interface ReaderInfo {
  name?: string
  status?: string
  device?: { identifier?: string; model?: string }
}

interface ReaderStatus {
  data?: {
    status?: string
    state?: string
    battery_level?: number
    connection_type?: string
    firmware_version?: string
    last_activity?: string
  }
}

async function describe(papel: 'totem' | 'balanca', readerId: string) {
  const base = { papel, idFinal: readerId.slice(-6) }
  try {
    const [info, status] = await Promise.all([
      sumup<ReaderInfo>(`/readers/${readerId}`),
      sumup<ReaderStatus>(`/readers/${readerId}/status`),
    ])
    if (!status.ok) return { ...base, erro: `A SumUp não reconheceu esta maquininha (HTTP ${status.status}).` }
    const d = status.body?.data ?? {}
    return {
      ...base,
      nome: info.body?.name ?? null,
      modelo: info.body?.device?.model ?? null,
      serie: info.body?.device?.identifier ?? null,
      pareamento: info.body?.status ?? null,
      online: d.status === 'ONLINE',
      estado: d.state ?? null,
      bateria: typeof d.battery_level === 'number' ? Math.round(d.battery_level) : null,
      rede: d.connection_type ?? null,
      firmware: d.firmware_version ?? null,
      ultimaAtividade: d.last_activity ?? null,
    }
  } catch {
    return { ...base, erro: 'A SumUp não respondeu a tempo.' }
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Método não permitido.' })
    return
  }
  if (!(await requireCaller(req))) {
    res.status(401).json({ error: 'Faça login no painel.' })
    return
  }

  const readers: Awaited<ReturnType<typeof describe>>[] = []
  if (process.env.SUMUP_API_KEY && process.env.SUMUP_MERCHANT_CODE) {
    if (process.env.SUMUP_READER_ID) readers.push(await describe('totem', process.env.SUMUP_READER_ID))
    if (process.env.SUMUP_READER_ID_BALANCA) {
      readers.push(await describe('balanca', process.env.SUMUP_READER_ID_BALANCA))
    }
  }

  res.setHeader('Cache-Control', 'no-store')
  res.status(200).json({ readers, falhas: falhasDoServidor(), consultadoEm: new Date().toISOString() })
}
