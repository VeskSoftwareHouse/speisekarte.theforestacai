-- Itens de cada recibo (o que foi comprado e quanto custou cada linha), para o
-- card "Gasto por item" de Meus recibos. Independe do estoque e vale para
-- qualquer mês. Rode uma vez no SQL Editor do Supabase.

create table if not exists recibo_itens (
  id          uuid primary key default gen_random_uuid(),
  recibo_id   uuid not null references recibos(id) on delete cascade,
  nome        text not null,          -- nome genérico em português (Banana, Morango, Leite...)
  descricao   text,                   -- linha como veio impressa no recibo
  total       numeric(12,2),          -- valor pago pela linha (null = desconhecido)
  created_at  timestamptz not null default now()
);
create index if not exists recibo_itens_recibo_idx on recibo_itens (recibo_id);

alter table recibo_itens enable row level security;
drop policy if exists "authenticated all recibo_itens" on recibo_itens;
create policy "authenticated all recibo_itens" on recibo_itens for all
  using (auth.uid() is not null) with check (auth.uid() is not null);
