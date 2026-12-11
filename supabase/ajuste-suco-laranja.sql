-- Suco de laranja deixa de ser item separado e vira uma das frutas do Suco.
-- Rodar uma vez no SQL Editor do Supabase.
delete from produtos where id = 'suco-laranja';

update produtos
set sabores = jsonb_set(sabores, '{opcoes}',
  '["Abacaxi", "Acerola", "Cacau", "Caju", "Cajá", "Graviola", "Goiaba", "Laranja", "Morango", "Maracujá", "Manga", "Umbu"]'::jsonb)
where id = 'suco';
