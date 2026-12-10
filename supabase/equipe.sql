-- Define a estação de cada login do painel. Rode no SQL Editor do Supabase
-- depois de criar os usuários em Authentication > Users.
-- Troque os e-mails pelos que você cadastrou. Papéis: gerente, delivery, cozinha, balcao.
-- Quem estiver logado precisa sair e entrar de novo para a mudança valer.

update auth.users set raw_app_meta_data = raw_app_meta_data || '{"papel": "gerente"}'  where email = 'gerente@exemplo.com';
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"papel": "delivery"}' where email = 'delivery@exemplo.com';
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"papel": "cozinha"}'  where email = 'cozinha@exemplo.com';
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"papel": "balcao"}'   where email = 'balcao@exemplo.com';

-- Conferir:
select email, raw_app_meta_data ->> 'papel' as papel from auth.users order by email;
