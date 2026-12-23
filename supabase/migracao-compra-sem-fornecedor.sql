-- Compras sem fornecedor: o cadastro da compra passa a pedir só os itens.
-- Rode uma vez no SQL Editor do Supabase. As compras antigas mantêm o fornecedor que já tinham.
alter table pedidos_compra alter column fornecedor_id drop not null;
