// Tudo que é da loja e muda pouco. Confirme com a Pastelanches antes de publicar.

export const LOJA = {
  nome: 'Pastelanches Vitória',
  endereco: 'Rua do Bom Conselho, 09, ao lado da UNEB, Paulo Afonso/BA',
  // Número que RECEBE os pedidos, formato internacional, só dígitos
  whatsapp: '5575988297066',
  whatsappExibicao: '(75) 98829-7066',
  telefone: '(75) 3281-2556',
  // Chave Pix (celular) e dados que vão no QR do Pix
  pix: { chave: '+5575991790050', exibicao: '(75) 99179-0050', nome: 'PASTELANCHES VITORIA', cidade: 'PAULO AFONSO' },
  fechaAs: '22h',
  // Link "Obter mais avaliações" do Perfil da Empresa no Google.
  // PENDENTE: a loja precisa reivindicar a ficha no Google para gerar o link.
  linkAvaliacao: '',
  fuso: 'America/Bahia'
}

// Fotos já no site (pasta public/fotos), para a loja escolher no painel.
export const FOTOS = [
  ['/fotos/pastel.webp', 'Pastéis'],
  ['/fotos/hamburguer.webp', 'Hambúrguer'],
  ['/fotos/coxinha.webp', 'Coxinhas'],
  ['/fotos/panqueca.webp', 'Panqueca'],
  ['/fotos/banner-salgados.webp', 'Mini salgados'],
  ['/fotos/banner-congelados.webp', 'Congelados'],
  ['/fotos/banner-canudao.webp', 'Canudões']
]

// Fotos em formato de banner (3:1, assunto à direita). O tom é a cor do lado vazio da foto,
// usado atrás do texto. "claro" pede texto escuro. Cada uma tem o recorte de celular ao lado, com "-m" no nome.
export const BANNERS = {
  '/fotos/banner-salgados.webp': { nome: 'Banner mini salgados', tom: '#93121A' },
  '/fotos/banner-canudao.webp': { nome: 'Banner canudões', tom: '#F0A008', claro: true },
  '/fotos/banner-combo.webp': { nome: 'Banner combo estudante', tom: '#A8402A' },
  '/fotos/banner-congelados.webp': { nome: 'Banner congelados', tom: '#1C1B1B' }
}

// Arquivos da pasta public são gravados como "/fotos/x.webp". Na tela, viram relativos ao endereço
// do site, para funcionar também quando ele está numa subpasta (GitHub Pages).
export const arquivo = (caminho) =>
  caminho?.startsWith('/') ? `${import.meta.env.BASE_URL}${caminho.slice(1)}` : caminho

// Em miniatura e na capa do item, a foto de banner entra pelo recorte de celular, que centraliza o assunto.
export const recorteDe = (foto) => (BANNERS[foto] ? foto.replace('.webp', '-m.webp') : foto)

export const PAGAMENTOS = ['Pix', 'Dinheiro', 'Cartão']

// Categorias de fábrica. A loja cria e edita as dela no painel (ficam em loja.categorias);
// enquanto não mexer, valem estas. "preparo" põe o selo no pedido; em encomenda, "assado"
// só pode ser pedido a partir do dia seguinte. "festa" mostra os salgados de festa vendidos na hora;
// "bloqueada" (ligada no painel) tira a categoria inteira do site e do totem.
export const CATEGORIAS = {
  cardapio: [
    { id: 'pasteis', nome: 'Pastéis' },
    { id: 'especiais', nome: 'Pastéis especiais', dica: 'Peça pelo número. Do 01 ao 37 por R$ 28, do 38 ao 56 por R$ 32.' },
    { id: 'salgados', nome: 'Salgados', preparo: 'individual' },
    { id: 'mini-fritos', nome: 'Mini salgados fritos', dica: 'Porção com 25 unidades do mesmo sabor, frita na hora.', festa: true },
    { id: 'sanduiches', nome: 'Sanduíches' },
    { id: 'panquecas', nome: 'Panquecas' },
    { id: 'pizzas', nome: 'Pizzas' },
    { id: 'lasanhas', nome: 'Lasanhas' },
    { id: 'bebidas', nome: 'Bebidas' },
    { id: 'congelados', nome: 'Congelados', dica: 'Para fritar ou assar em casa.', preparo: 'congelado' }
  ],
  festa: [
    { id: 'fritura', nome: 'Fritos', preparo: 'frito' },
    { id: 'canudos', nome: 'Canudinhos', preparo: 'frito' },
    { id: 'f-pasteis', nome: 'Pastéis', preparo: 'frito' },
    { id: 'forno', nome: 'Salgados de forno', dica: 'Empadas, quiches, mini pizzas e assados. Peça com pelo menos 1 dia de antecedência.', preparo: 'assado' }
  ]
}

export const ETAPAS = {
  mesa: [['novo', 'Recebido'], ['preparo', 'Em produção'], ['pronto', 'Retire no balcão'], ['finalizado', 'Retirado']],
  retirada: [['novo', 'Recebido'], ['preparo', 'Em produção'], ['pronto', 'Retire no balcão'], ['finalizado', 'Retirado']],
  delivery: [['novo', 'Recebido'], ['preparo', 'Em produção'], ['pronto', 'Saiu para entrega'], ['finalizado', 'Entregue']],
  encomenda: [['novo', 'Recebida'], ['aceito', 'Confirmada'], ['preparo', 'Em produção'], ['pronto', 'Pronta para retirar'], ['finalizado', 'Retirada']],
  encomendaEntrega: [['novo', 'Recebida'], ['aceito', 'Confirmada'], ['preparo', 'Em produção'], ['pronto', 'Saiu para entrega'], ['finalizado', 'Entregue']]
}

export const MOTIVOS_RECUSA = [
  'Item em falta',
  'Horário lotado',
  'Fora da área de entrega',
  'Loja fechando',
  'Outro motivo'
]

export const MOTIVOS_CANCELAMENTO = [
  'Cliente desistiu',
  'Pedido duplicado',
  'Item em falta',
  'Cliente não atendeu',
  'Outro motivo'
]

// Recusado e cancelado não contam como venda nem ocupam horário da agenda.
export const NAO_CONTAM = ['recusado', 'cancelado']
export const ENCERRADOS = ['finalizado', ...NAO_CONTAM]
export const valePedido = (p) => !NAO_CONTAM.includes(p.status)

// Como cada item é feito, para a equipe separar a produção de bater o olho.
export const TIPOS_PREPARO = {
  congelado: { nome: 'Congelado', classe: 'congelado' },
  assado: { nome: 'Assado', classe: 'assado' },
  frito: { nome: 'Frito', classe: 'frito' },
  individual: { nome: 'Salgado individual', classe: 'individual' }
}

// Nestas categorias o nome do item não diz o que ele é ("Queijo", "Misto"), então o pedido leva o tipo na frente.
export const TIPO_DO_ITEM = { pasteis: 'Pastel', especiais: 'Pastel', sanduiches: 'Sanduíche' }

export const categoriasDe = (loja) => loja?.categorias ?? CATEGORIAS
export const categoriaDe = (categorias, produto) => categorias[produto.catalogo]?.find((c) => c.id === produto.categoria)

// O pedido guarda o preparo de cada item. Pedidos feitos antes disso só têm a categoria.
const PREPARO_ANTIGO = Object.fromEntries([...CATEGORIAS.cardapio, ...CATEGORIAS.festa].map((c) => [c.id, c.preparo]))
// Pedido feito antes do preparo ser gravado no item: descobre pelo produto, no catálogo atual.
export function completarPreparo(pedido, catalogo) {
  if (!catalogo) return pedido
  const categorias = categoriasDe(catalogo.loja)
  return {
    ...pedido,
    itens: pedido.itens.map((it) => {
      if (it.preparo || !it.produto_id) return it
      const produto = catalogo.produtos.find((p) => p.id === it.produto_id)
      const preparo = produto && categoriaDe(categorias, produto)?.preparo
      return preparo ? { ...it, preparo } : it
    })
  }
}

export const preparoDe = (item) => TIPOS_PREPARO[item.preparo ?? PREPARO_ANTIGO[item.categoria]] ?? null

// Pedidos antigos guardavam o pagamento só na entrega.
export const pagamentoDe = (p) => p.pagamento ?? p.entrega?.pagamento ?? null

// Encomenda pode ser retirada ou entregue. No painel o pedido traz "entrega";
// na página do cliente, o banco devolve só "com_entrega".
export const temEntrega = (p) => Boolean(p.entrega || p.com_entrega)
export const etapasDe = (p) => (p.tipo === 'encomenda' && temEntrega(p) ? ETAPAS.encomendaEntrega : ETAPAS[p.tipo])
