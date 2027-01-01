-- Pastelanches Vitória · banco de dados
-- Rodar no SQL Editor do Supabase. Depois rode seed.sql (gerado por `npm run seed`).

-- ---------------------------------------------------------------
-- Catálogo, editado pela equipe no painel
-- ---------------------------------------------------------------
create table if not exists produtos (
  id text primary key,
  catalogo text not null check (catalogo in ('cardapio', 'festa')),
  categoria text not null,
  numero int,
  nome text not null,
  descricao text,
  preco numeric(8,2),
  tamanhos jsonb,              -- [{ "nome": "Grande", "preco": 60 }]
  sabores jsonb,               -- { "rotulo": "Sabor", "opcoes": [...], "descricoes": {...}, "em_falta": [...] }
  unidade text,                -- "25 un"
  foto text,
  destaque boolean not null default false,
  disponivel boolean not null default true,
  ordem int not null default 0,
  check (preco is not null or tamanhos is not null)
);

-- Dois tipos: 'combo' é um item próprio com preço próprio; 'preco' muda o valor de itens
-- do cardápio (alvo: categorias e/ou produtos; regra: fixo, percentual ou valor).
create table if not exists promocoes (
  id text primary key,
  titulo text not null,
  texto text,
  preco numeric(8,2),
  foto text,
  sabores jsonb,
  dias smallint[],             -- 0 domingo ... 6 sábado; nulo = todo dia
  data date,                   -- só nesse dia; nulo = sem data fixa
  ativa boolean not null default true,
  ordem int not null default 0
);
alter table promocoes alter column preco drop not null;
alter table promocoes add column if not exists tipo text not null default 'combo';
alter table promocoes add column if not exists alvo jsonb;          -- { categorias: [...], produtos: [...] }
alter table promocoes add column if not exists regra jsonb;         -- { modo: 'fixo'|'percentual'|'valor', valor }
alter table promocoes add column if not exists avisar boolean not null default false;

create table if not exists bairros (
  nome text primary key,
  taxa numeric(6,2) not null check (taxa >= 0)
);
alter table bairros add column if not exists ativo boolean not null default true;  -- pausado = fora do delivery por enquanto

-- Uma linha só: estado da loja e regras da agenda de encomendas
create table if not exists loja (
  id int primary key default 1 check (id = 1),
  cozinha_aberta boolean not null default true,
  agenda jsonb not null,       -- { semana: [{on, ini, fim} x7], intervalo, limite }
  banner jsonb                 -- { ativo, titulo, texto, preco }: banner das encomendas no cardápio
);
alter table loja add column if not exists banner jsonb;
alter table loja add column if not exists motoboys jsonb not null default '[]'::jsonb;  -- [{ nome, telefone }]
alter table loja add column if not exists totem jsonb;  -- { modo: 'desligado'|'simulacao'|'tef', agente }
-- Horário dos pedidos normais: { ativo, semana: [{on, ini, fim} x7] }. Sem isso (ou desligado), vale só o botão do painel.
alter table loja add column if not exists horario jsonb;
-- { cardapio: [{ id, nome, dica, preparo, bloqueada, festa }], festa: [...] }. "festa": mostra os salgados de festa vendidos na hora.
alter table loja add column if not exists categorias jsonb;

-- Categorias de fábrica (iguais às do site). Valem até a loja editar as dela no painel.
create or replace function categorias_padrao() returns jsonb language sql immutable as $$
  select '{"cardapio":[{"id":"pasteis","nome":"Pastéis"},{"id":"especiais","nome":"Pastéis especiais","dica":"Peça pelo número. Do 01 ao 37 por R$ 28, do 38 ao 56 por R$ 32."},{"id":"salgados","nome":"Salgados","preparo":"individual"},{"id":"mini-fritos","nome":"Mini salgados fritos","dica":"Porção com 25 unidades do mesmo sabor, frita na hora.","festa":true},{"id":"sanduiches","nome":"Sanduíches"},{"id":"panquecas","nome":"Panquecas"},{"id":"pizzas","nome":"Pizzas"},{"id":"lasanhas","nome":"Lasanhas"},{"id":"bebidas","nome":"Bebidas"},{"id":"congelados","nome":"Congelados","dica":"Para fritar ou assar em casa.","preparo":"congelado"}],"festa":[{"id":"fritura","nome":"Fritos","preparo":"frito"},{"id":"canudos","nome":"Canudinhos","preparo":"frito"},{"id":"f-pasteis","nome":"Pastéis","preparo":"frito"},{"id":"forno","nome":"Salgados de forno","dica":"Empadas, quiches, mini pizzas e assados. Peça com pelo menos 1 dia de antecedência.","preparo":"assado"}]}'::jsonb
$$;
update loja set categorias = categorias_padrao() where categorias is null;

-- Só na primeira vez: cria "Mini salgados fritos" depois de "Salgados" e troca "Canudos" por "Canudinhos".
update loja set categorias = jsonb_build_object(
  'cardapio', (
    select jsonb_agg(item order by pos) from (
      select c as item, n * 2 as pos from jsonb_array_elements(categorias->'cardapio') with ordinality x(c, n)
      union all
      select '{"id":"mini-fritos","nome":"Mini salgados fritos","dica":"Porção com 25 unidades do mesmo sabor, frita na hora.","festa":true}'::jsonb,
        coalesce((select n * 2 + 1 from jsonb_array_elements(categorias->'cardapio') with ordinality x(c, n) where c->>'id' = 'salgados'), 9999)
    ) lista),
  'festa', (
    select jsonb_agg(case when c->>'id' = 'canudos' and c->>'nome' = 'Canudos' then c || '{"nome":"Canudinhos"}' else c end order by n)
    from jsonb_array_elements(categorias->'festa') with ordinality x(c, n))
) where not categorias->'cardapio' @> '[{"id":"mini-fritos"}]';

-- Salgado de festa que também sai na hora, no cardápio e no totem. A loja liga e desliga no painel.
do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'produtos' and column_name = 'na_hora') then
    alter table produtos add column na_hora boolean not null default true;
    update produtos set na_hora = false where id = 'festa-f-pasteis-4';  -- Pastel de Romeu e Julieta: só encomenda
  end if;
end $$;

-- Pedido normal pelo site: botão "Recebendo todos os pedidos" ligado e, se houver horário definido, dentro dele.
create or replace function recebendo_agora() returns boolean
language sql stable security definer set search_path = public
as $$
  select l.cozinha_aberta and (
    not coalesce((l.horario->>'ativo')::boolean, false)
    or coalesce((
      select (d->>'on')::boolean and to_char(t.agora, 'HH24:MI') >= d->>'ini' and to_char(t.agora, 'HH24:MI') < d->>'fim'
      from (select now() at time zone 'America/Bahia' as agora) t,
        lateral (select l.horario->'semana'->extract(dow from t.agora)::int as d) dia
    ), false))
  from loja l where l.id = 1
$$;

create table if not exists datas_especiais (
  data date primary key,
  tipo text not null check (tipo in ('fechado', 'aberto')),
  ini time,
  fim time,
  check (tipo = 'fechado' or (ini is not null and fim is not null and fim > ini))
);

-- ---------------------------------------------------------------
-- Pedidos
-- ---------------------------------------------------------------
create table if not exists pedidos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  senha int not null,
  tipo text not null check (tipo in ('mesa', 'delivery', 'retirada', 'encomenda')),
  status text not null default 'novo'
    check (status in ('novo', 'aceito', 'preparo', 'pronto', 'finalizado', 'recusado', 'cancelado')),
  mesa int,
  cliente jsonb not null,
  entrega jsonb,
  itens jsonb not null,
  totais jsonb not null,
  retirada_em timestamptz,
  observacoes text,
  motivo_recusa text,
  criado_em timestamptz not null default now()
);

-- Bancos criados antes: forma de pagamento em todo pedido e o status "cancelado".
alter table pedidos add column if not exists pagamento text;
alter table pedidos add column if not exists origem text not null default 'site';  -- 'site' ou 'totem'
-- Pago: cartão aprovado no pinpad do totem, ou a equipe marcou no painel (Pix conferido, caixa).
alter table pedidos add column if not exists pago boolean not null default false;
-- Chave do totem: só quem abre o site com ela manda pedido como totem (sem WhatsApp, pago no cartão).
-- Fica fora da tabela loja porque aquela é pública. O gerente vê o link completo no painel.
create table if not exists totem_acesso (
  id int primary key default 1 check (id = 1),
  chave text not null default md5(gen_random_uuid()::text || gen_random_uuid()::text)
);
insert into totem_acesso (id) values (1) on conflict (id) do nothing;

create or replace function totem_autorizado(p_chave text) returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from totem_acesso where chave = p_chave) $$;

alter table pedidos add column if not exists pagamento_detalhe jsonb;  -- { via: 'tef', tipo, nsu, autorizacao, bandeira }
alter table pedidos drop constraint if exists pedidos_status_check;
alter table pedidos add constraint pedidos_status_check
  check (status in ('novo', 'aceito', 'preparo', 'pronto', 'finalizado', 'recusado', 'cancelado'));

create index if not exists pedidos_criado_em_idx on pedidos (criado_em desc);
create index if not exists pedidos_retirada_idx on pedidos (retirada_em) where tipo = 'encomenda';

-- ---------------------------------------------------------------
-- Promoção de preço: menor valor entre as promoções de hoje que pegam o produto.
-- Mesma regra de src/lib/pedido.js (comDesconto).
-- ---------------------------------------------------------------
create or replace function preco_promocional(p_prod produtos, p_base numeric)
returns numeric
language sql
stable
set search_path = public
as $$
  select least(p_base, coalesce(min(
    case regra->>'modo'
      when 'percentual' then round(p_base * (1 - least((regra->>'valor')::numeric, 100) / 100), 2)
      when 'valor' then greatest(0, p_base - (regra->>'valor')::numeric)
      else least(p_base, (regra->>'valor')::numeric)
    end), p_base))
  from promocoes
  where tipo = 'preco' and ativa
    and (dias is null or cardinality(dias) = 0
         or extract(dow from now() at time zone 'America/Bahia')::smallint = any(dias))
    and (data is null or data = (now() at time zone 'America/Bahia')::date)
    and (coalesce(alvo->'produtos', '[]'::jsonb) ? p_prod.id
         or coalesce(alvo->'categorias', '[]'::jsonb) ? p_prod.categoria)
$$;

-- ---------------------------------------------------------------
-- Criação do pedido pelo site
-- O preço vem do banco, nunca do navegador: o cliente manda o que
-- escolheu e o servidor recalcula cada item e o total.
-- ---------------------------------------------------------------
create or replace function criar_pedido(p jsonb)
returns table (codigo text, senha int)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tipo text := p->>'tipo';
  v_item jsonb;
  v_itens jsonb := '[]'::jsonb;
  v_preco numeric;
  v_qtd int;
  v_prod produtos;
  v_promo promocoes;
  v_subtotal numeric := 0;
  v_taxa numeric := 0;
  v_codigo text;
  v_senha int;
  v_retirada timestamptz;
  v_forno boolean := false;
  v_preparo text;
  v_categorias jsonb := coalesce((select categorias from loja where id = 1), categorias_padrao());
  v_cat jsonb;
  -- Totem da loja: só mesa ou retirada.
  v_pago boolean := false;  -- cartão aprovado no pinpad do totem
  v_totem boolean := coalesce(p->>'origem' = 'totem' and p->>'tipo' in ('mesa', 'retirada')
    and totem_autorizado(p->>'chave_totem'), false);
  v_com_entrega boolean := v_tipo = 'delivery' or (v_tipo = 'encomenda' and jsonb_typeof(p->'entrega') = 'object');
begin
  -- Privacidade: pedidos com mais de 6 meses perdem nome, WhatsApp, endereço e observação.
  -- Ficam itens, valores, tipo e bairro, que é o que o painel de vendas usa.
  update pedidos set
    cliente = '{"nome": "Cliente"}'::jsonb,
    entrega = case when entrega is null then null
                   else jsonb_build_object('bairro', entrega->>'bairro', 'pagamento', entrega->>'pagamento') end,
    observacoes = null
  where criado_em < now() - interval '6 months' and cliente ? 'telefone';

  if v_tipo not in ('mesa', 'delivery', 'retirada', 'encomenda') then
    raise exception 'tipo de pedido inválido';
  end if;
  if coalesce(char_length(p->'cliente'->>'nome'), 0) not between 1 and 60 then
    raise exception 'informe o nome';
  end if;
  if p->>'pago' = 'true' then
    if not v_totem or coalesce(p->'pagamento_detalhe'->>'nsu', '') = '' then
      raise exception 'totem não autorizado a registrar pagamento';
    end if;
    v_pago := true;
    -- A mesma cobrança enviada de novo (a internet caiu na resposta) devolve o pedido já gravado.
    perform pg_advisory_xact_lock(hashtext(p->'pagamento_detalhe'->>'nsu'));
    return query select pd.codigo, pd.senha from pedidos pd
      where pd.origem = 'totem' and pd.criado_em > now() - interval '1 day'
        and pd.pagamento_detalhe->>'nsu' = left(p->'pagamento_detalhe'->>'nsu', 40);
    if found then return; end if;
  end if;
  if p->>'origem' = 'totem' and not v_totem then
    raise exception 'totem não autorizado. Chame um atendente';
  end if;
  if char_length(regexp_replace(coalesce(p->'cliente'->>'telefone', ''), '\D', '', 'g')) < 10 then
    raise exception 'informe um WhatsApp válido';
  end if;
  if jsonb_array_length(coalesce(p->'itens', '[]'::jsonb)) not between 1 and 60 then
    raise exception 'pedido sem itens';
  end if;
  if coalesce(p->>'pagamento', p->'entrega'->>'pagamento', '') not in ('Pix', 'Dinheiro', 'Cartão') then
    raise exception 'escolha a forma de pagamento';
  end if;
  -- "Só encomendas" fecha o site, não o totem: se ele está ligado na loja, aceita pedido.
  if not v_totem and v_tipo <> 'encomenda' and not recebendo_agora() then
    raise exception 'agora a loja está recebendo só encomendas';
  end if;

  for v_item in select * from jsonb_array_elements(p->'itens') loop
    v_qtd := greatest(1, least(99, coalesce((v_item->>'qtd')::int, 1)));

    if v_item ? 'promocao_id' then
      select * into v_promo from promocoes
        where id = v_item->>'promocao_id' and ativa and tipo = 'combo'
          and (dias is null or cardinality(dias) = 0
               or extract(dow from now() at time zone 'America/Bahia')::smallint = any(dias))
          and (data is null or data = (now() at time zone 'America/Bahia')::date);
      if not found then raise exception 'essa promoção não vale hoje'; end if;
      v_preco := v_promo.preco;
    else
      select * into v_prod from produtos where id = v_item->>'produto_id' and disponivel;
      if not found then raise exception 'item indisponível: %', v_item->>'nome'; end if;
      -- Salgado de festa é de encomenda; os marcados "Na hora" também saem no pedido normal, menos os de forno (abaixo).
      if (v_tipo = 'encomenda') <> (v_prod.catalogo = 'festa') and not (v_prod.catalogo = 'festa' and v_prod.na_hora) then
        raise exception 'item fora do cardápio deste pedido';
      end if;
      select c into v_cat from jsonb_array_elements(v_categorias->v_prod.catalogo) c where c->>'id' = v_prod.categoria;
      if coalesce((v_cat->>'bloqueada')::boolean, false)
         or (v_tipo <> 'encomenda' and v_prod.catalogo = 'festa'
             and v_categorias->'cardapio' @> '[{"festa": true, "bloqueada": true}]') then
        raise exception 'em falta hoje: %', v_item->>'nome';
      end if;
      -- Procura o nome inteiro do sabor: alguns têm vírgula, como "Mista (calabresa, presunto e frango)".
      if exists (select 1 from jsonb_array_elements_text(coalesce(v_prod.sabores->'em_falta', '[]'::jsonb)) s
                 where position(', ' || regexp_replace(s, '\s*[,/]\s*', ', ', 'g') || ', '
                   in ', ' || regexp_replace(coalesce(v_item->>'detalhe', ''), '\s*[,/]\s*', ', ', 'g') || ', ') > 0) then
        raise exception 'em falta hoje: % (%)', v_item->>'nome', v_item->>'detalhe';
      end if;
      if v_prod.tamanhos is not null then
        select (t->>'preco')::numeric into v_preco
          from jsonb_array_elements(v_prod.tamanhos) t
          where t->>'nome' = v_item->>'tamanho' and not coalesce((t->>'em_falta')::boolean, false);
        if v_preco is null then raise exception 'em falta hoje: % (%)', v_item->>'nome', v_item->>'tamanho'; end if;
      else
        v_preco := v_prod.preco;
      end if;
      v_preco := preco_promocional(v_prod, v_preco);
      -- Selo de preparo vem da categoria. Em encomenda, item assado só a partir de amanhã.
      v_preparo := v_cat->>'preparo';
      if v_prod.catalogo = 'festa' and v_preparo = 'assado' then
        if v_tipo <> 'encomenda' then raise exception 'salgado de forno só por encomenda'; end if;
        v_forno := true;
      end if;
    end if;

    v_subtotal := v_subtotal + v_preco * v_qtd;
    v_itens := v_itens || jsonb_build_object(
      'produto_id', v_item->>'produto_id',
      'promocao_id', v_item->>'promocao_id',
      'categoria', case when v_item ? 'promocao_id' then null else v_prod.categoria end,
      'preparo', case when v_item ? 'promocao_id' then null else v_preparo end,
      'nome', left(v_item->>'nome', 80),
      'detalhe', left(v_item->>'detalhe', 120),
      'obs', left(v_item->>'obs', 200),
      'preco', v_preco,
      'qtd', v_qtd
    );
  end loop;

  if v_pago and (p->'pagamento_detalhe'->>'valor')::numeric is distinct from v_subtotal then
    raise exception 'o valor cobrado não bate com o pedido';
  end if;

  -- Delivery e encomenda com entrega pagam a taxa do bairro.
  if v_com_entrega then
    select taxa into v_taxa from bairros where nome = p->'entrega'->>'bairro' and ativo;
    if v_taxa is null then raise exception 'bairro fora da área de entrega'; end if;
  end if;

  if v_tipo = 'encomenda' then
    v_retirada := (p->>'retirada_em')::timestamptz;
    -- Fritos podem ser no mesmo dia, com meia hora de folga; salgados de forno só a partir de amanhã.
    if v_retirada is null or v_retirada < now() + interval '30 minutes' then
      raise exception 'escolha um horário de retirada';
    end if;
    if v_forno and (v_retirada at time zone 'America/Bahia')::date <= (now() at time zone 'America/Bahia')::date then
      raise exception 'salgados de forno só a partir de amanhã';
    end if;
    if (select count(*) from pedidos
        where tipo = 'encomenda' and status not in ('recusado', 'cancelado') and retirada_em = v_retirada)
       >= ((select agenda->>'limite' from loja where id = 1))::int then
      raise exception 'esse horário acabou de lotar, escolha outro';
    end if;
  end if;

  select coalesce(max(pedidos.senha), 0) + 1 into v_senha
    from pedidos where criado_em >= date_trunc('day', now() at time zone 'America/Bahia') at time zone 'America/Bahia';

  v_codigo := 'PL' || upper(substr(md5(gen_random_uuid()::text), 1, 5));

  insert into pedidos (codigo, senha, tipo, mesa, cliente, entrega, itens, totais, retirada_em, observacoes, pagamento, origem, pago, pagamento_detalhe)
  values (
    v_codigo, v_senha, v_tipo,
    null,  -- mesas sem numeração: o cliente retira no balcão pela senha
    jsonb_strip_nulls(jsonb_build_object('nome', left(p->'cliente'->>'nome', 60), 'telefone', left(p->'cliente'->>'telefone', 20))),
    case when v_com_entrega then jsonb_build_object(
      'bairro', p->'entrega'->>'bairro',
      'endereco', left(p->'entrega'->>'endereco', 160),
      'pagamento', p->'entrega'->>'pagamento',
      'troco', left(p->'entrega'->>'troco', 10)) end,
    v_itens,
    jsonb_build_object('subtotal', v_subtotal, 'taxa', v_taxa, 'total', v_subtotal + v_taxa),
    v_retirada,
    left(p->>'observacoes', 300),
    coalesce(p->>'pagamento', p->'entrega'->>'pagamento'),
    case when v_totem then 'totem' else 'site' end,
    -- Só o totem informa cartão aprovado no pinpad. O NSU fica no pedido para conferir no extrato da Stone.
    v_pago,
    case when v_pago then jsonb_build_object(
      'via', 'tef',
      'tipo', left(p->'pagamento_detalhe'->>'tipo', 10),
      'nsu', left(p->'pagamento_detalhe'->>'nsu', 40),
      'autorizacao', left(p->'pagamento_detalhe'->>'autorizacao', 20),
      'bandeira', left(p->'pagamento_detalhe'->>'bandeira', 30)) end
  );

  return query select v_codigo, v_senha;
end $$;

-- Acompanhamento pelo cliente: só quem tem o código vê o próprio pedido.
-- com_entrega diz se a encomenda é entregue (sem expor o endereço).
drop function if exists status_pedido(text);
create function status_pedido(p_codigo text)
returns table (status text, senha int, tipo text, mesa int, itens jsonb, totais jsonb, retirada_em timestamptz, motivo_recusa text, com_entrega boolean, pagamento text)
language sql
security definer
set search_path = public
as $$
  select status, senha, tipo, mesa, itens, totais, retirada_em, motivo_recusa, entrega is not null, pagamento
  from pedidos where codigo = upper(p_codigo)
$$;

-- Horários de encomenda ocupados, sem expor dado de cliente
create or replace function horarios_ocupados(p_de date, p_ate date)
returns table (retirada_em timestamptz, qtd int)
language sql
security definer
set search_path = public
as $$
  select retirada_em, count(*)::int
  from pedidos
  where tipo = 'encomenda' and status not in ('recusado', 'cancelado')
    and retirada_em >= p_de and retirada_em < p_ate + 1
  group by retirada_em
$$;

grant execute on function totem_autorizado(text) to anon, authenticated;
grant execute on function criar_pedido(jsonb), status_pedido(text), horarios_ocupados(date, date) to anon, authenticated;

-- ---------------------------------------------------------------
-- Tempo real: o painel acende quando entra pedido, a vitrine
-- atualiza quando muda preço, promoção ou a cozinha fecha
-- ---------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['pedidos', 'produtos', 'promocoes', 'bairros', 'loja'] loop
    begin
      execute format('alter publication supabase_realtime add table %I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ---------------------------------------------------------------
-- Segurança
-- Visitante: lê catálogo, promoções, bairros, loja e agenda. Pedido
-- só pelas funções acima.
-- Equipe: cada login tem um papel em app_metadata.papel (ver equipe.sql).
--   gerente   lê e altera tudo
--   delivery  pedidos de delivery e encomendas
--   balcao    pedidos de mesa e retirada
--   cozinha   todos os pedidos, para preparar
-- Só o gerente altera cardápio, promoções, bairros, agenda e loja.
-- ---------------------------------------------------------------
create or replace function papel() returns text
language sql stable
as $$ select coalesce(auth.jwt() -> 'app_metadata' ->> 'papel', '') $$;

create or replace function ve_pedido(p_tipo text) returns boolean
language sql stable
as $$
  select case papel()
    when 'gerente' then true
    when 'cozinha' then true
    when 'delivery' then p_tipo in ('delivery', 'encomenda')
    when 'balcao' then p_tipo in ('mesa', 'retirada')
    else false
  end
$$;

alter table produtos enable row level security;
alter table promocoes enable row level security;
alter table bairros enable row level security;
alter table loja enable row level security;
alter table datas_especiais enable row level security;
alter table pedidos enable row level security;

do $$
declare t text;
begin
  foreach t in array array['produtos', 'promocoes', 'bairros', 'loja', 'datas_especiais'] loop
    execute format('drop policy if exists "publico le" on %I', t);
    execute format('create policy "publico le" on %I for select to anon, authenticated using (true)', t);
    execute format('drop policy if exists "equipe altera" on %I', t);
    execute format('create policy "equipe altera" on %I for all to authenticated using (papel() = %L) with check (papel() = %L)', t, 'gerente', 'gerente');
  end loop;
end $$;

drop policy if exists "equipe le pedidos" on pedidos;
create policy "equipe le pedidos" on pedidos for select to authenticated using (ve_pedido(tipo));
drop policy if exists "equipe atualiza pedidos" on pedidos;
create policy "equipe atualiza pedidos" on pedidos for update to authenticated using (ve_pedido(tipo)) with check (ve_pedido(tipo));

alter table totem_acesso enable row level security;
revoke all on totem_acesso from anon;
grant select on totem_acesso to authenticated;
drop policy if exists "gerente ve chave" on totem_acesso;
create policy "gerente ve chave" on totem_acesso for select to authenticated using (papel() = 'gerente');

-- Permissões explícitas: não dependem da opção "Grant API access to new tables
-- automatically" do projeto. As políticas acima continuam decidindo o que cada um vê.
grant usage on schema public to anon, authenticated;
grant select on produtos, promocoes, bairros, loja, datas_especiais to anon, authenticated;
grant insert, update, delete on produtos, promocoes, bairros, loja, datas_especiais to authenticated;
grant select, update on pedidos to authenticated;

-- ---------------------------------------------------------------
-- Fotos enviadas pelo painel (Storage). Qualquer um vê; só o gerente envia.
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', true)
on conflict (id) do update set public = true;

drop policy if exists "fotos publicas" on storage.objects;
create policy "fotos publicas" on storage.objects for select to anon, authenticated using (bucket_id = 'fotos');
drop policy if exists "gerente envia fotos" on storage.objects;
create policy "gerente envia fotos" on storage.objects for insert to authenticated with check (bucket_id = 'fotos' and papel() = 'gerente');
