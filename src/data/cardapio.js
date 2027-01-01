// Catálogo inicial, conforme o folheto da loja (out/2026). Depois da primeira carga
// no banco, preço, disponibilidade e promoção se mudam pelo painel, não aqui.

const comMolho = (s) => `${s}, tomate, cebola e orégano`

const ESPECIAIS = [
  ['Ouro branco', 'Queijo mussarela'],
  ['Três queijos', 'Catupiry, mussarela e coalho'],
  ['Quatro queijos', 'Catupiry, mussarela, coalho e prato'],
  ['Misto', 'Presunto e queijo'],
  ['Mistão', 'Presunto, queijo, milho e azeitona'],
  ['Napolitano', 'Presunto, queijo, azeitona e orégano'],
  ['Salame', 'Salame, queijo e orégano'],
  ['Medalha', 'Calabresa, queijo e orégano'],
  ['Medalhão', 'Calabresa, queijo, milho e orégano'],
  ['Hot dog', 'Carne, batata palha e salsicha'],
  ['Frango'], ['Frango com catupiry'], ['Frango com milho'], ['Frango com ervilha'],
  ['Frango com ovos'], ['Frango com purê'], ['Frango com bacon'], ['Frango com calabresa'],
  ['Frango com queijo'], ['Frango com azeitona'], ['Frango com cheddar'],
  ['Carne'], ['Carne com milho'], ['Carne com ervilha'], ['Carne com catupiry'],
  ['Carne com queijo'], ['Carne com azeitona'], ['Carne com ovos'], ['Carne com purê'],
  ['Carne com bacon'], ['Carne com calabresa'], ['Carne com cheddar'],
  ['Romeu e Julieta', 'Queijo e goiabada'],
  ['Doce de leite'],
  ['Creme', 'Creme de leite com goiabada'],
  ['Banana real', 'Banana, canela e açúcar'],
  ['Banana delícia', 'Banana, queijo e leite condensado'],
  ['Camarão'], ['Camarão com catupiry'], ['Camarão com queijo'], ['Camarão com purê'],
  ['Bacalhau'], ['Bacalhau com catupiry'], ['Bacalhau com queijo'], ['Bacalhau com purê'],
  ['Atum', 'Atum, queijo e orégano'],
  ['Palmito', 'Palmito, queijo e orégano'],
  ['À moda da casa', 'Presunto, queijo, calabresa, catupiry, milho, ervilha, azeitona e orégano'],
  ['Prestígio'],
  ['Charque', 'Charque, queijo e purê'],
  ['Sertanejo', 'Charque, banana e queijo mussarela'],
  ['Pizza', 'Presunto, queijo, azeitona, orégano, tomate e cebola'],
  ['Vegano', 'Palmito, tomate, cebola, milho, ervilha, azeitona e orégano'],
  ['Doce de leite com banana'], ['Brigadeiro'], ['Sonho de valsa']
]

const PIZZAS = {
  'Só queijo': comMolho('Mussarela'),
  'Três queijos': comMolho('Mussarela, prato e catupiry'),
  'Quatro queijos': comMolho('Mussarela, prato, catupiry e cheddar'),
  Portuguesa: comMolho('Mussarela, presunto, ovos, milho, ervilha e azeitona'),
  Calabresa: comMolho('Mussarela e calabresa'),
  'Calabresa com catupiry': comMolho('Mussarela, calabresa e catupiry'),
  'Presunto com catupiry': comMolho('Mussarela, presunto e catupiry'),
  Americana: comMolho('Mussarela, bacon e milho'),
  Bolonhesa: comMolho('Mussarela, carne moída e ovos'),
  Crocante: comMolho('Mussarela, presunto, milho e batata palha'),
  Sertaneja: comMolho('Mussarela e charque'),
  Frango: comMolho('Mussarela e frango'),
  'Frango com catupiry': comMolho('Mussarela, frango e catupiry'),
  'Frango com cheddar': comMolho('Mussarela, frango e cheddar'),
  Caipira: comMolho('Mussarela, frango, milho e azeitona'),
  Palmito: comMolho('Mussarela, palmito e azeitona'),
  Atum: comMolho('Mussarela e atum'),
  'À moda da casa': comMolho('Mussarela, presunto, calabresa, milho, ervilha, azeitona e ovos'),
  Brigadeiro: 'Chocolate e chocolate granulado',
  'Romeu e Julieta': 'Goiabada e queijo',
  Banana: 'Mussarela, banana, açúcar e canela'
}

// Tudo que entra nos pastéis do cardápio, para o "À sua escolha".
const INGREDIENTES = [
  'Mussarela', 'Catupiry', 'Coalho', 'Queijo prato', 'Cheddar', 'Presunto', 'Salame', 'Calabresa',
  'Salsicha', 'Bacon', 'Carne', 'Frango', 'Charque', 'Camarão', 'Bacalhau', 'Atum', 'Palmito',
  'Milho', 'Ervilha', 'Azeitona', 'Ovos', 'Purê', 'Batata palha', 'Tomate', 'Cebola', 'Orégano',
  'Banana', 'Goiabada', 'Doce de leite', 'Leite condensado', 'Creme de leite', 'Chocolate', 'Canela e açúcar'
]

const SUCOS = ['Abacaxi', 'Acerola', 'Cacau', 'Caju', 'Cajá', 'Graviola', 'Goiaba', 'Laranja', 'Morango', 'Maracujá', 'Manga', 'Umbu']
const SABORES_TRADICIONAL = ['Carne', 'Queijo', 'Frango', 'Presunto com queijo']

const tamanhos = (lista) => lista.map(([nome, preco]) => ({ nome, preco }))
// max: quantas opções o cliente pode marcar (1 = escolha única).
const sabores = (rotulo, opcoes, { descricoes, max = 1 } = {}) => ({ rotulo, opcoes, max, ...(descricoes && { descricoes }) })
const ATE_DOIS = { max: 2 }

const cardapio = []
const incluir = (categoria, itens) =>
  itens.forEach((item) => cardapio.push({ catalogo: 'cardapio', categoria, ...item }))

incluir('pasteis', [
  { id: 'pastel', nome: 'Pastel tradicional', descricao: 'Frito na hora', preco: 15, sabores: sabores('Sabor', SABORES_TRADICIONAL) },
  { id: 'pastel-vento', nome: 'Pastel de vento', descricao: 'Só a massa, sequinha e crocante', preco: 14 }
])

incluir('especiais', [
  ...ESPECIAIS.map(([nome, descricao], i) => ({
    id: `especial-${i + 1}`,
    numero: i + 1,
    nome,
    descricao,
    preco: i < 37 ? 28 : 32
  })),
  {
    id: 'especial-escolha',
    numero: ESPECIAIS.length + 1,
    nome: 'À sua escolha',
    descricao: 'Monte o seu com até 5 ingredientes.',
    preco: 35,
    sabores: sabores('Ingredientes', INGREDIENTES, { max: 5 })
  }
])

incluir('salgados', [
  { id: 'coxinha', nome: 'Coxinha', preco: 15 },
  { id: 'enroladinho', nome: 'Enroladinho', preco: 15 },
  { id: 'bolinha', nome: 'Bolinha de queijo', preco: 15 },
  { id: 'coxinha-catupiry', nome: 'Coxinha com catupiry', preco: 23 },
  { id: 'coxinha-especial', nome: 'Coxinha especial', descricao: 'Frango, milho, queijo, catupiry e bacon', preco: 28 }
])

incluir('sanduiches', [
  ['queijo', 'Queijo', 15, 'Queijo'],
  ['misto', 'Misto', 18, 'Presunto e queijo'],
  ['bauru', 'Bauru', 20, 'Presunto, queijo e salada'],
  ['americano', 'Americano', 22, 'Presunto, queijo, ovo e salada'],
  ['hamburguer', 'Hambúrguer', 22, 'Carne, presunto, queijo e salada'],
  ['egg-burguer', 'Egg-burguer', 25, 'Carne, presunto, queijo, ovo e salada'],
  ['big-frango', 'Big-frango', 28, 'Carne, frango, presunto, queijo e salada'],
  ['big-frangao', 'Big-frangão', 30, 'Carne, frango, presunto, queijo, ovo e salada'],
  ['x-frango', 'X-frango', 25, 'Frango, presunto, queijo e salada'],
  ['x-frangao', 'X-frangão', 28, 'Frango, presunto, queijo, ovo e salada'],
  ['x-bacon', 'X-bacon', 30, 'Carne, presunto, queijo, bacon, ovo e salada'],
  ['x-calabresa', 'X-calabresa', 30, 'Carne, queijo, presunto, calabresa, ovo e salada'],
  ['x-tudo', 'X-tudo', 35, 'Carne, frango, queijo, presunto, ovo, salsicha, calabresa, bacon, milho, ervilha e salada']
].map(([id, nome, preco, descricao]) => ({ id: `lanche-${id}`, nome, preco, descricao })))

incluir('panquecas', [
  { id: 'panqueca', nome: 'Panqueca', descricao: 'Com molho especial. Escolha até 2 recheios.', preco: 30, sabores: sabores('Recheio', ['Carne', 'Frango'], ATE_DOIS) }
])

incluir('pizzas', [
  {
    id: 'pizza',
    nome: 'Pizza',
    descricao: `${Object.keys(PIZZAS).length} sabores. Escolha até 2.`,
    tamanhos: tamanhos([['Pequena', 48], ['Média', 52], ['Grande', 60]]),
    sabores: sabores('Sabor', Object.keys(PIZZAS), { descricoes: PIZZAS, max: 2 })
  }
])

incluir('lasanhas', [
  {
    id: 'lasanha',
    nome: 'Lasanha',
    descricao: 'Massa, presunto, queijo, parmesão, ervilha e molho. Escolha até 2 sabores.',
    tamanhos: tamanhos([['Pequena', 70], ['Média', 80], ['Grande', 100]]),
    sabores: sabores('Sabor', ['Frango', 'Carne', 'Quatro queijos'], ATE_DOIS)
  }
])

incluir('bebidas', [
  { id: 'suco', nome: 'Suco', tamanhos: tamanhos([['Sem leite', 10], ['Com leite', 12]]), sabores: sabores('Fruta', SUCOS) },
  { id: 'caldo-de-cana', nome: 'Caldo de cana', preco: 10 },
  // Um item por tamanho: as marcas mudam conforme a embalagem.
  ...[
    ['ks', 'Refrigerante KS', 7, ['Coca-Cola']],
    ['lata', 'Refrigerante lata 350 ml', 8, ['Coca-Cola', 'Coca-Cola Zero', 'Fanta', 'Guaraná', 'Guaraná Zero', 'Soda']],
    ['600', 'Refrigerante 600 ml', 10, ['Coca-Cola']],
    ['1l', 'Refrigerante 1 L', 12, ['Coca-Cola', 'Coca-Cola Zero', 'Guaraná', 'Pepsi', 'Sukita']],
    ['2l', 'Refrigerante 2 L', 18, ['Coca-Cola', 'Guaraná']]
  ].map(([id, nome, preco, marcas]) => ({
    id: `refri-${id}`,
    nome,
    preco,
    ...(marcas.length > 1 ? { sabores: sabores('Refrigerante', marcas) } : { descricao: marcas[0] })
  })),
  { id: 'agua', nome: 'Água mineral', tamanhos: tamanhos([['Sem gás', 5], ['Com gás', 5]]) }
])

incluir('congelados', [
  ...[
    ['Almofadinha de pizza', 20], ['Churros', 20], ['Coxinha', 20], ['Croquete de presunto', 20],
    ['Medalhão', 20], ['Pérola de queijo', 20], ['Tijolinho', 20], ['Pastel de carne frito', 20],
    ['Pastel de frango frito', 20],
    ['Almofadinha de camarão', 22.5], ['Boliviano de carne', 22.5], ['Bolinho de bacalhau', 22.5],
    ['Enroladinho de salsicha', 22.5], ['Mineirinho', 22.5], ['Quibe', 22.5], ['Pastel de camarão frito', 25]
  ].map(([nome, preco], i) => ({ id: `congelado-${i + 1}`, nome, preco, unidade: '25 un' })),
  { id: 'congelado-pastel-queijo', nome: 'Pastel de queijo frito', preco: 20, unidade: '25 un' },
  { id: 'congelado-esfiha', nome: 'Esfiha fechada', preco: 20, unidade: '25 un', sabores: sabores('Sabor', ['Carne', 'Frango']) },
  { id: 'congelado-pastel-forno', nome: 'Pastel de forno', preco: 22.5, unidade: '25 un', sabores: sabores('Sabor', ['Carne', 'Frango', 'Queijo']) },
  { id: 'congelado-paozinho', nome: 'Pãozinho de salsicha', preco: 20, unidade: '13 un' },
  { id: 'congelado-casquinha', nome: 'Casquinha de canudo', preco: 17.5, unidade: '25 un' },
  { id: 'congelado-minipizza', nome: 'Mini pizza', preco: 20, unidade: '13 un', sabores: sabores('Sabor', ['Mista (calabresa, presunto e frango)', 'Calabresa', 'Frango']) }
])

// A mesma foto vale para a família inteira: todo pastel, todo lanche, toda coxinha.
// Onde não há foto própria, entra o recorte de um banner.
const FOTO_PASTEL = '/fotos/pastel.webp'
const FOTO_SALGADOS = '/fotos/banner-salgados.webp'
const fotoDe = (p) => {
  if (p.id === 'panqueca') return '/fotos/panqueca.webp'
  if (p.id.startsWith('coxinha')) return '/fotos/coxinha.webp'
  return {
    pasteis: FOTO_PASTEL,
    especiais: FOTO_PASTEL,
    salgados: FOTO_SALGADOS,
    sanduiches: '/fotos/hamburguer.webp',
    congelados: '/fotos/banner-congelados.webp'
  }[p.categoria] ?? null
}
const MAIS_PEDIDOS = ['pastel', 'lanche-hamburguer', 'coxinha', 'panqueca']

const FESTA = {
  fritura: [['Almofadinha de pizza', 27.5], ['Almofadinha de camarão', 30], ['Almofadinha de frango', 27.5], ['Boliviano de carne', 30], ['Boliviano de frango', 30], ['Bolinho de bacalhau', 30], ['Camarão encapotado', 90], ['Charutinho misto', 27.5], ['Churros', 27.5], ['Coxinha especial', 27.5], ['Croquete de presunto com queijo', 27.5], ['Enroladinho de salsicha', 27.5], ['Medalhão de calabresa', 27.5], ['Mineirinho de carne seca', 30], ['Pérola de queijo', 27.5], ['Quibe com catupiry', 30], ['Tijolinho de carne com bacon', 27.5], ['Tubinho de cheddar com milho', 27.5]],
  canudos: [['Canudo de frango', 27.5], ['Canudo de carne', 27.5], ['Canudo misto (carne e frango)', 27.5], ['Canudo de doce de leite', 30]],
  'f-pasteis': [['Pastel de carne', 27.5], ['Pastel de camarão', 32.5], ['Pastel de frango', 27.5], ['Pastel de Romeu e Julieta', 30], ['Pastel de queijo', 27.5]],
  empadas: [['Empada de Romeu e Julieta', 27.5], ['Empada de queijo', 27.5], ['Empada de doce de leite condensado', 27.5], ['Empada de frango com catupiry', 30], ['Empada de bacalhau', 32.5], ['Empada de camarão', 32.5], ['Empada de palmito com queijo', 32.5]],
  quiches: [['Quiche de frango com catupiry', 30], ['Quiche de atum', 32.5], ['Quiche de bacalhau', 32.5], ['Quiche de camarão', 32.5], ['Quiche de carne seca', 32.5], ['Quiche de tomate seco com queijo', 32.5], ['Quiche de brigadeiro', 32.5]],
  assados: [['Barquete de frango', 30], ['Barquete de ameixa', 32.5], ['Barquete de camarão', 32.5], ['Barquete de bacalhau', 32.5], ['Pastel de carne de forno', 30], ['Pastel de frango de forno', 30], ['Pastel de queijo de forno', 30], ['Surpresa de azeitona', 30], ['Tortinha nordestina', 32.5], ['Torta tropical', 32.5], ['Pãozinho de salsicha', 32.5], ['Esfiha de frango', 32.5], ['Esfiha de carne', 32.5]],
  minipizza: [['Mini pizza mista (calabresa, presunto e frango)', 42.5], ['Mini pizza de calabresa', 42.5], ['Mini pizza de frango', 42.5]]
}

// Empadas, quiches, assados e mini pizzas vão juntos em "Salgados de forno":
// pedem pelo menos 1 dia de antecedência. Fritos, canudos e pastéis saem no mesmo dia.
const DE_FORNO = ['empadas', 'quiches', 'assados', 'minipizza']

const festa = Object.entries(FESTA).flatMap(([grupo, lista]) =>
  lista.map(([nome, preco], i) => ({
    id: `festa-${grupo}-${i + 1}`,
    catalogo: 'festa',
    categoria: DE_FORNO.includes(grupo) ? 'forno' : grupo,
    nome,
    preco,
    unidade: '25 un',
    na_hora: nome !== 'Pastel de Romeu e Julieta' // só por encomenda
  }))
)

export const PRODUTOS = [...cardapio, ...festa].map((p, ordem) => ({
  numero: null,
  descricao: null,
  preco: null,
  tamanhos: null,
  sabores: null,
  unidade: null,
  foto: fotoDe(p),
  destaque: MAIS_PEDIDOS.includes(p.id),
  disponivel: true,
  na_hora: true,
  ...p,
  ordem
}))

// Dois tipos de promoção:
// - combo: item próprio, com preço próprio (Combo Estudante, Festival do Canudão);
// - preco: muda o preço de itens que já estão no cardápio (por item ou categoria inteira).
//   regra.modo: 'fixo' (todos por um valor), 'percentual' (% de desconto) ou 'valor' (R$ a menos).
// dias: 0 domingo ... 6 sábado. Vazio vale todo dia. avisar: aparece nos outros dias como aviso.
const promo = (p) => ({ texto: null, foto: null, sabores: null, preco: null, alvo: null, regra: null, dias: [], data: null, avisar: false, ativa: true, ...p })

export const PROMOCOES = [
  promo({
    id: 'festival-canudao',
    tipo: 'combo',
    titulo: 'Festival do Canudão',
    texto: 'Toda quarta, a partir das 16h. Monte o seu com os recheios que quiser.',
    preco: 25,
    foto: '/fotos/banner-canudao.webp',
    sabores: sabores('Recheios', ['Creme de camarão', 'Creme de frango', 'Calabresa', 'Bacon', 'Purê', 'Milho', 'Batata palha', 'Azeitona', 'Queijo ralado'], { max: 9 }),
    dias: [3],
    avisar: true,
    ordem: 1
  }),
  promo({
    id: 'combo-estudante',
    tipo: 'combo',
    titulo: 'Combo Estudante',
    texto: '1 salgado tradicional + 1 refri lata. Mostre a carteirinha no caixa.',
    preco: 16,
    foto: '/fotos/banner-combo.webp',
    sabores: sabores('Salgado', ['Coxinha', 'Enroladinho', 'Bolinha de queijo']),
    dias: [1, 2, 3, 4, 5],
    ordem: 2
  }),
  promo({
    id: 'congelados-promo',
    tipo: 'preco',
    titulo: 'Salgados pré-prontos',
    texto: 'Todos os congelados com preço único. Para fritar ou assar em casa.',
    foto: '/fotos/banner-congelados.webp',
    alvo: { categorias: ['congelados'], produtos: [] },
    regra: { modo: 'fixo', valor: 17.5 },
    ativa: false,
    ordem: 3
  }),
  promo({
    id: 'dia-do-pastel',
    tipo: 'preco',
    titulo: 'Dia do Pastel',
    texto: 'Pastel tradicional por R$ 10.',
    alvo: { categorias: [], produtos: ['pastel'] },
    regra: { modo: 'fixo', valor: 10 },
    ativa: false,
    ordem: 4
  })
]

// Tabela da SóDelivery, empresa de entregas que a loja usa (nov/2026).
// Nova Glória e Vila Matias estão a R$ 20 escritos à mão na tabela; Perpétuo também foi acrescentado à mão.
export const BAIRROS = [
  ['Abel Barbosa', 8], ['Alves de Souza', 7], ['Amaury A. de Menezes', 8], ['Balneário Prainha', 8.5],
  ['Barroca', 11.5], ['Benone Rezende', 13], ['Boa Esperança', 13], ['Boi e a Cobra', 7.5],
  ['Caminho dos Lagos', 8], ['Capuxú', 8], ['Cardeal Brandão Vilela', 15], ['Casquetinho', 8],
  ['Centenário', 8.5], ['Centro', 7], ['Chácara Regina', 9], ['Clériston Andrade', 8.5],
  ['Clube dos Velhinhos', 8], ['CPA', 8], ['Delegacia', 13], ['Dernival Oliveira', 9],
  ['Condomínio Josefino', 16], ['Detran', 8.5], ['Dom Mário Zaneta', 15], ['Fazenda Chesf', 8.5],
  ['General Dutra', 8], ['Jardim Bahia', 8.5], ['Jardim Aeroporto', 9], ['Moxotó', 10.5],
  ['Oliveira Brito', 10.5], ['Panorama', 8], ['Sal Torrado', 8.5], ['Perpétuo', 7],
  ['Vila Nobre', 7], ['Nossa Senhora de Fátima', 7], ['Nova Glória', 20], ['Parque Aquático', 12],
  ['Parque Belvedere', 8], ['Prainha', 8.5], ['Piscicultura', 16], ['Prainha do Candeeiro', 12],
  ['Prainha Ayrton Senna', 8.5], ['Presídio', 16], ['Reciclagem da Barroca', 11.5], ['Dimas', 17],
  ['Rodoviário', 16], ['Santa Inês', 13], ['BNH', 8], ['São Vicente', 8.5],
  ['Senhor do Bonfim', 8.5], ['DNER', 16], ['Siriema 1 e 2', 9], ['Siriema 3', 9.5],
  ['BTN 1', 13], ['BTN 2', 14], ['BTN 3', 15], ['Três Lagoas', 14],
  ['Tropical', 8.5], ['Verde Perto', 11], ['Verdinho', 8], ['Vila Corró', 8],
  ['Vila Matias', 20], ['Vila Militar', 7], ['PA 4 (BTN)', 16], ['Jardim Cordeiro', 27]
]
  .map(([nome, taxa]) => ({ nome, taxa }))
  .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

export const AGENDA_PADRAO = {
  semana: Array.from({ length: 7 }, () => ({ on: true, ini: '14:00', fim: '22:00' })),
  intervalo: 30,
  limite: 3
}

// Banner das encomendas no cardápio. A loja troca título, texto e valor no painel.
export const BANNER_PADRAO = {
  ativo: true,
  titulo: 'Mini salgados',
  texto: 'Cada sabor sai com 25 unidades. Retire na loja ou receba em casa no dia e horário que escolher.',
  preco: 27.5,
  foto: '/fotos/banner-salgados.webp'
}
