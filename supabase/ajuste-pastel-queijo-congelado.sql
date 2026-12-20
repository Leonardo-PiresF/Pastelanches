-- Pastel de queijo frito (R$ 20, 25 un) nos Congelados, logo depois do Pastel de camarão frito.
-- Rodar uma vez no SQL Editor do Supabase. Pode rodar de novo sem duplicar.
-- Se o item já existir (versão anterior, chamada "Pastel de queijo"), só acerta o nome.
-- Itens novos também dá para criar pelo painel (Cardápio e preços > Novo item).
do $$
declare v_ordem int;
begin
  if exists (select 1 from produtos where id = 'congelado-pastel-queijo') then
    update produtos set nome = 'Pastel de queijo frito' where id = 'congelado-pastel-queijo';
    return;
  end if;

  select ordem + 1 into v_ordem from produtos where id = 'congelado-16';
  if v_ordem is null then
    select coalesce(max(ordem), 0) + 1 into v_ordem from produtos;
  else
    -- abre espaço: quem vinha depois desce uma posição, sem empatar com o item novo
    update produtos set ordem = ordem + 1 where ordem >= v_ordem;
  end if;

  insert into produtos (id, catalogo, categoria, nome, preco, unidade, foto, destaque, disponivel, ordem)
  values ('congelado-pastel-queijo', 'cardapio', 'congelados', 'Pastel de queijo frito', 20, '25 un',
          '/fotos/banner-congelados.webp', false, true, v_ordem);
end $$;
