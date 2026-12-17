-- =====================================================================
-- Fila de preparação por copo, com um responsável por copo.
--
-- Rode este arquivo inteiro no SQL Editor do Supabase. Ele só acrescenta
-- coisas (tabela, funções e gatilhos): o site que já está no ar continua
-- funcionando igual. Pode ser rodado mais de uma vez.
-- =====================================================================

-- Um registro por copo físico: um item com quantidade 4 vira 4 copos.
create table if not exists order_cups (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references orders(id) on delete cascade,
  order_item_id    uuid not null references order_items(id) on delete cascade,
  numero           int  not null,
  status           text not null default 'disponivel'
                     check (status in ('disponivel', 'em_preparo', 'pronto')),
  -- Nome e cor são uma cópia do cadastro na hora em que o copo foi pego: o
  -- histórico continua legível mesmo que o funcionário saia da equipe.
  responsavel_id   uuid,
  responsavel_nome text,
  responsavel_cor  text,
  iniciado_em      timestamptz,
  pronto_em        timestamptz,
  unique (order_item_id, numero)
);

create index if not exists idx_order_cups_order on order_cups(order_id);

-- Só a equipe logada lê. Ninguém escreve direto: toda mudança passa pelas
-- funções abaixo, que são o que impede dois funcionários no mesmo copo.
alter table order_cups enable row level security;
drop policy if exists "authenticated read order_cups" on order_cups;
create policy "authenticated read order_cups" on order_cups
  for select using (auth.uid() is not null);

-- ---------------------------------------------------------------------
-- Cria os copos quando o item do pedido é gravado.
-- ---------------------------------------------------------------------
create or replace function criar_copos_do_item()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into order_cups (order_id, order_item_id, numero)
  select new.order_id, new.id, n from generate_series(1, new.quantidade) as n
  on conflict (order_item_id, numero) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_order_items_copos on order_items;
create trigger trg_order_items_copos
  after insert on order_items
  for each row execute function criar_copos_do_item();

-- Se o pedido for marcado como pronto/entregue por outro caminho, os copos
-- acompanham.
create or replace function fechar_copos_do_pedido()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('pronto', 'entregue') and new.status <> old.status then
    update order_cups
       set status = 'pronto', pronto_em = coalesce(pronto_em, now())
     where order_id = new.id and status <> 'pronto';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_fecha_copos on orders;
create trigger trg_orders_fecha_copos
  after update of status on orders
  for each row execute function fechar_copos_do_pedido();

-- Pedidos que já estavam na cozinha quando este arquivo foi rodado.
insert into order_cups (order_id, order_item_id, numero, status)
select i.order_id, i.id, n, case when o.status = 'pronto' then 'pronto' else 'disponivel' end
  from order_items i
  join orders o on o.id = i.order_id
 cross join lateral generate_series(1, i.quantidade) as n
 where o.status not in ('entregue', 'cancelado')
on conflict (order_item_id, numero) do nothing;

-- ---------------------------------------------------------------------
-- Ações sobre um copo.
--
-- Todas travam primeiro a linha do pedido. Assim dois toques ao mesmo tempo
-- entram em fila: o segundo enxerga o que o primeiro fez.
-- ---------------------------------------------------------------------
create or replace function travar_pedido_do_copo(p_copo uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_pedido uuid;
begin
  if auth.uid() is null then
    raise exception 'Não autenticado.';
  end if;
  select order_id into v_pedido from order_cups where id = p_copo;
  if v_pedido is null then
    return null;
  end if;
  -- Só pedido pago e ainda na cozinha pode ter copo mexido.
  perform 1 from orders
    where id = v_pedido and status in ('recebido', 'em_preparo', 'pronto')
    for update;
  if not found then
    return null;
  end if;
  return v_pedido;
end;
$$;

-- O pedido só fica pronto quando todos os copos estiverem prontos.
create or replace function atualizar_status_do_pedido(p_pedido uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_novo text;
begin
  select case
           when bool_and(status = 'pronto') then 'pronto'
           when bool_or(status <> 'disponivel') then 'em_preparo'
           else 'recebido'
         end
    into v_novo
    from order_cups where order_id = p_pedido;
  update orders set status = v_novo where id = p_pedido and status <> v_novo;
end;
$$;

-- "Iniciar preparação". Devolve false se outra pessoa pegou antes.
create or replace function pegar_copo(p_copo uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_pedido uuid := travar_pedido_do_copo(p_copo);
begin
  if v_pedido is null then
    return false;
  end if;
  -- A comanda é de uma pessoa só: se um colega já está com algum copo deste
  -- pedido, os que sobraram não podem ser pegos por outra.
  if exists (select 1 from order_cups
              where order_id = v_pedido and status = 'em_preparo'
                and responsavel_id is distinct from auth.uid()) then
    return false;
  end if;
  update order_cups c
     set status = 'em_preparo',
         responsavel_id = u.id,
         responsavel_nome = coalesce(nullif(u.raw_user_meta_data->>'nome', ''), split_part(u.email, '@', 1)),
         responsavel_cor = nullif(u.raw_user_meta_data->>'cor', ''),
         iniciado_em = now()
    from auth.users u
   where u.id = auth.uid() and c.id = p_copo and c.status = 'disponivel';
  if not found then
    return false;
  end if;
  perform atualizar_status_do_pedido(v_pedido);
  return true;
end;
$$;

-- Só quem está preparando marca o copo como pronto.
create or replace function concluir_copo(p_copo uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_pedido uuid := travar_pedido_do_copo(p_copo);
begin
  if v_pedido is null then
    return false;
  end if;
  update order_cups set status = 'pronto', pronto_em = now()
   where id = p_copo and status = 'em_preparo' and responsavel_id = auth.uid();
  if not found then
    return false;
  end if;
  perform atualizar_status_do_pedido(v_pedido);
  return true;
end;
$$;

-- Devolver à fila (pego por engano).
create or replace function devolver_copo(p_copo uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_pedido uuid := travar_pedido_do_copo(p_copo);
begin
  if v_pedido is null then
    return false;
  end if;
  update order_cups
     set status = 'disponivel', responsavel_id = null, responsavel_nome = null,
         responsavel_cor = null, iniciado_em = null
   where id = p_copo and status = 'em_preparo';
  if not found then
    return false;
  end if;
  perform atualizar_status_do_pedido(v_pedido);
  return true;
end;
$$;

-- Passar o copo para outro funcionário (ou assumir o de um colega).
create or replace function transferir_copo(p_copo uuid, p_para uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_pedido uuid := travar_pedido_do_copo(p_copo);
begin
  if v_pedido is null then
    return false;
  end if;
  update order_cups c
     set responsavel_id = u.id,
         responsavel_nome = coalesce(nullif(u.raw_user_meta_data->>'nome', ''), split_part(u.email, '@', 1)),
         responsavel_cor = nullif(u.raw_user_meta_data->>'cor', '')
    from auth.users u
   where u.id = p_para and c.id = p_copo and c.status = 'em_preparo';
  return found;
end;
$$;

-- Funções internas não são chamáveis pela API; as quatro ações, só logado.
revoke all on function travar_pedido_do_copo(uuid) from public, anon, authenticated;
revoke all on function atualizar_status_do_pedido(uuid) from public, anon, authenticated;
revoke all on function pegar_copo(uuid) from public, anon;
revoke all on function concluir_copo(uuid) from public, anon;
revoke all on function devolver_copo(uuid) from public, anon;
revoke all on function transferir_copo(uuid, uuid) from public, anon;
grant execute on function pegar_copo(uuid), concluir_copo(uuid), devolver_copo(uuid), transferir_copo(uuid, uuid)
  to authenticated;

-- Tempo real entre os tablets.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'order_cups'
  ) then
    alter publication supabase_realtime add table order_cups;
  end if;
end $$;
