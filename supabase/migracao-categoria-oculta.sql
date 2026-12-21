-- Permite ocultar uma categoria do cardápio (mesa, totem e consulta) pelo painel da equipe.
-- Rode uma vez no SQL Editor do Supabase. Nada é apagado: só deixa de aparecer para os clientes.
alter table categories add column if not exists oculta boolean not null default false;

-- Ícone da categoria, escolhido numa biblioteca no painel (vazio = ícone padrão pelo nome).
alter table categories add column if not exists icone text;
