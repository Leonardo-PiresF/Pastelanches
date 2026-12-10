-- Atualização de dezembro/2026 (ajustes pedidos depois da apresentação).
-- Ordem no SQL Editor do Supabase:
--   1. schema.sql   (novo: promoções de preço, bairros pausados, motoboys, fotos, regras de encomenda)
--   2. este arquivo (limpa o catálogo antigo e ajusta a agenda)
--   3. seed.sql     (novo: cardápio revisado, promoções e os 64 bairros com as taxas certas)
-- Pedidos, usuários, datas especiais e motoboys não são apagados.
-- Atenção: preços e fotos mudados pelo painel antes desta atualização voltam ao padrão.

delete from produtos;
delete from promocoes;
delete from bairros;

-- Retirada de encomendas a partir das 14h e sem a antecedência fixa de 24h:
-- agora fritos podem ser no mesmo dia e salgados de forno a partir do dia seguinte.
update loja set
  agenda = (agenda - 'antecedencia') || jsonb_build_object('semana', (
    select jsonb_agg(case when d->>'ini' < '14:00' then d || '{"ini": "14:00"}'::jsonb else d end order by i)
    from jsonb_array_elements(agenda->'semana') with ordinality as s(d, i)
  )),
  banner = coalesce(banner, '{}'::jsonb) || '{"texto": "Cada sabor sai com 25 unidades. Retire no dia e horário que escolher.", "foto": "/fotos/banner-salgados.webp"}'::jsonb
where id = 1;
