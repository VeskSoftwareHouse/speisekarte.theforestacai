-- Uma comanda, um dono. Rode no SQL Editor do Supabase (pode rodar mais de uma vez).
-- Só troca a função do botão "Iniciar preparação".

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
