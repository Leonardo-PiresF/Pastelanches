-- Pastel de vento (R$ 14) na categoria Pastéis, logo depois do tradicional.
-- Rodar uma vez no SQL Editor do Supabase. Itens novos daqui em diante dá para criar pelo painel.
insert into produtos (id, catalogo, categoria, nome, descricao, preco, foto, destaque, disponivel, ordem)
select 'pastel-vento', 'cardapio', 'pasteis', 'Pastel de vento', 'Só a massa, sequinha e crocante', 14, foto, false, true, ordem
from produtos where id = 'pastel'
on conflict (id) do nothing;
