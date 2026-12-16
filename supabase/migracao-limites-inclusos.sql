-- Limite de ingredientes INCLUSOS (preço adicional 0) por produto e por grupo.
-- Rode uma vez no SQL Editor do Supabase. Pode rodar de novo sem problema.
alter table menu_item_modifiers add column if not exists max_inclusos int
  check (max_inclusos is null or max_inclusos >= 0);

-- Açaí 300ml: 3 frutas, 2 cremes, 2 toppings. Copo de 500 ml: 4, 3, 3.
update menu_item_modifiers l
   set max_inclusos = case
     when m.nome = 'Früchte'  then case when i.nome ilike '%300%' then 3 else 4 end
     when m.nome = 'Creme'    then case when i.nome ilike '%300%' then 2 else 3 end
     when m.nome = 'Toppings' then case when i.nome ilike '%300%' then 2 else 3 end
   end
  from modifiers m, menu_items i
 where m.id = l.modifier_id
   and i.id = l.menu_item_id
   and i.id in ('2903495a-8442-426a-afce-8399c77ce47f', '595cdaba-136b-449f-8e30-9c433b2f3ffc');

-- Conferência
select i.nome as produto, m.nome as grupo, l.max_inclusos
  from menu_item_modifiers l
  join menu_items i on i.id = l.menu_item_id
  join modifiers m on m.id = l.modifier_id
 where l.max_inclusos is not null
 order by 1, 2;
