/**
 * Formato (req, res) dos handlers desta pasta, implementado por
 * server/index.ts. Os nomes são os mesmos dos tipos do antigo `@vercel/node`,
 * que saiu do projeto junto com a Vercel (arrastava dependências vulneráveis).
 */
import type { IncomingMessage, ServerResponse } from 'node:http'

export type VercelRequest = IncomingMessage & {
  query: { [key: string]: string | string[] }
  body: any
}

export type VercelResponse = ServerResponse & {
  status(code: number): VercelResponse
  json(body: unknown): VercelResponse
  send(body: unknown): VercelResponse
}
