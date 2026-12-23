-- Aba "Meus recibos" (Estoque): recibos de compra com foto, faturamento lançado
-- à mão e pedidos aos fornecedores. Rode uma vez no SQL Editor do Supabase.
-- Dados financeiros: só a equipe logada lê e escreve; as fotos ficam num bucket
-- PRIVADO (o painel abre cada uma por um link temporário).

create table if not exists recibos (
  id          uuid primary key default gen_random_uuid(),
  loja        text not null,
  valor       numeric(12,2) not null check (valor >= 0),
  data        date not null,
  categoria   text not null default 'outros',
  observacao  text,
  foto_path   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists recibos_data_idx on recibos (data);

create table if not exists faturamento_manual (
  id          uuid primary key default gen_random_uuid(),
  data        date not null,
  descricao   text not null,
  valor       numeric(12,2) not null check (valor >= 0),
  created_at  timestamptz not null default now()
);
create index if not exists faturamento_manual_data_idx on faturamento_manual (data);

create table if not exists pedidos_fornecedor (
  id          uuid primary key default gen_random_uuid(),
  data        date not null,
  fornecedor  text not null,
  descricao   text,
  foto_path   text,
  created_at  timestamptz not null default now()
);
create index if not exists pedidos_fornecedor_data_idx on pedidos_fornecedor (data);

alter table recibos            enable row level security;
alter table faturamento_manual enable row level security;
alter table pedidos_fornecedor enable row level security;

do $$
declare t text;
begin
  foreach t in array array['recibos', 'faturamento_manual', 'pedidos_fornecedor'] loop
    execute format('drop policy if exists "authenticated all %1$s" on %1$I', t);
    execute format(
      'create policy "authenticated all %1$s" on %1$I for all using (auth.uid() is not null) with check (auth.uid() is not null)',
      t
    );
  end loop;
end $$;

insert into storage.buckets (id, name, public)
values ('recibos', 'recibos', false)
on conflict (id) do nothing;

drop policy if exists "authenticated read recibos"   on storage.objects;
drop policy if exists "authenticated upload recibos" on storage.objects;
drop policy if exists "authenticated update recibos" on storage.objects;
drop policy if exists "authenticated delete recibos" on storage.objects;

create policy "authenticated read recibos"   on storage.objects for select using (bucket_id = 'recibos' and auth.uid() is not null);
create policy "authenticated upload recibos" on storage.objects for insert with check (bucket_id = 'recibos' and auth.uid() is not null);
create policy "authenticated update recibos" on storage.objects for update using (bucket_id = 'recibos' and auth.uid() is not null) with check (bucket_id = 'recibos' and auth.uid() is not null);
create policy "authenticated delete recibos" on storage.objects for delete using (bucket_id = 'recibos' and auth.uid() is not null);
