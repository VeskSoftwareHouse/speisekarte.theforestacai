/**
 * Limpa as variáveis de ambiente antes de qualquer rota ler. Importado
 * primeiro em server/index.ts: os módulos ES rodam na ordem dos imports, e as
 * rotas leem process.env no carregamento.
 *
 * Valores colados no painel da hospedagem às vezes vêm com espaço, quebra de
 * linha ou entre aspas ("https://..."). O cliente do Supabase recusa a URL
 * assim e toda rota que fala com o banco cai com erro interno.
 */
for (const [key, value] of Object.entries(process.env)) {
  if (typeof value !== 'string') continue
  let clean = value.trim()
  if (clean.length >= 2 && /^(['"]).*\1$/s.test(clean)) clean = clean.slice(1, -1).trim()
  if (/SUPABASE_URL$/.test(key)) {
    clean = clean.replace(/\/+$/, '')
    if (clean && !/^https?:\/\//i.test(clean)) clean = `https://${clean}`
  }
  if (clean !== value) process.env[key] = clean
}

export {}
