-- Integra "Meus recibos" com o estoque: o recibo guarda a compra que gerou, para
-- poder estornar as entradas quando ele for apagado. Rode uma vez no SQL Editor.
alter table recibos add column if not exists pedido_compra_id uuid references pedidos_compra(id) on delete set null;
