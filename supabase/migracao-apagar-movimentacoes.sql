-- Permite apagar movimentações de estoque pelo painel (aba Movimentações).
-- O saldo de cada insumo é a soma das movimentações, então se recalcula sozinho.
-- Rode uma vez no SQL Editor do Supabase.
drop policy if exists "authenticated delete movimentacoes_estoque" on movimentacoes_estoque;
create policy "authenticated delete movimentacoes_estoque" on movimentacoes_estoque for delete using (auth.uid() is not null);
