-- Copo campeão do mês. Rode no SQL Editor do Supabase (pode rodar mais de uma vez).
-- Só acrescenta uma coluna: o cardápio que já está no ar continua igual.

alter table menu_items add column if not exists campeao_mes boolean not null default false;

-- No máximo um campeão por vez.
create unique index if not exists menu_items_um_campeao on menu_items ((true)) where campeao_mes;

-- Frase do selo do campeão ("Becher des Monats"), editável no painel.
-- Vazia = o cardápio usa a frase padrão de cada idioma.
alter table menu_items add column if not exists campeao_titulo text;
alter table menu_items add column if not exists campeao_titulo_i18n jsonb not null default '{}'::jsonb;
