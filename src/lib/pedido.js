import { diaDe, diaDaSemana } from './tempo.js'
import { categoriaDe, categoriasDe } from './config.js'

// Mesmas regras do criar_pedido no banco. A vitrine usa para mostrar o total;
// o modo demonstração usa para gravar. Com Supabase, o banco recalcula tudo.

export function valeHoje(promo, agora = new Date()) {
  const hoje = diaDe(agora)
  if (!promo.ativa) return false
  if (promo.data && promo.data !== hoje) return false
  return !promo.dias?.length || promo.dias.includes(diaDaSemana(hoje))
}

export const promocoesDeHoje = (promocoes, agora) =>
  promocoes.filter((p) => valeHoje(p, agora)).sort((a, b) => a.ordem - b.ordem)

// O que a vitrine anuncia sem vender: data marcada que ainda não chegou e
// promoção semanal marcada para avisar nos outros dias ("Toda quarta").
export const promocoesFuturas = (promocoes, agora = new Date()) => {
  const hoje = diaDe(agora)
  return promocoes
    .filter((p) => p.ativa && ((p.data && p.data > hoje) || (p.avisar && !p.data && p.dias?.length && !valeHoje(p, agora))))
    .sort((a, b) => (a.data ?? '9').localeCompare(b.data ?? '9') || a.ordem - b.ordem)
}

// ---------------------------------------------------------------
// Promoção de preço: muda o valor de itens que já estão no cardápio.
// A mesma regra roda no banco (função preco_promocional) na hora do pedido.
// ---------------------------------------------------------------
const centavos = (v) => Math.round(v * 100) / 100

export const afeta = (promo, produto) =>
  promo.tipo === 'preco' && Boolean(
    promo.alvo?.produtos?.includes(produto.id) || promo.alvo?.categorias?.includes(produto.categoria))

export function aplicarRegra(regra, base) {
  const v = Number(regra.valor) || 0
  if (regra.modo === 'percentual') return centavos(base * (1 - Math.min(v, 100) / 100))
  if (regra.modo === 'valor') return centavos(Math.max(0, base - v))
  return Math.min(base, v)
}

// Menor preço entre as promoções de preço que valem hoje para o produto.
export const comDesconto = (produto, base, promosHoje) =>
  promosHoje.filter((p) => afeta(p, produto)).reduce((menor, p) => Math.min(menor, aplicarRegra(p.regra, base)), base)

// Produto com os preços de hoje e, se mudou, o preço cheio em "original" para mostrar riscado.
export function comPromocao(produto, promosHoje) {
  if (!promosHoje.some((p) => afeta(p, produto))) return produto
  const original = { preco: produto.preco, tamanhos: produto.tamanhos }
  return {
    ...produto,
    original,
    preco: produto.preco === null ? null : comDesconto(produto, produto.preco, promosHoje),
    tamanhos: produto.tamanhos?.map((t) => ({ ...t, preco: comDesconto(produto, t.preco, promosHoje) })) ?? null
  }
}

// O que dá para pedir agora: item com "Tem hoje" marcado, em categoria não bloqueada,
// e só com os sabores e tamanhos que não estão em falta.
export const aVenda = (produtos, categorias) => produtos
  .filter((p) => p.disponivel && !categoriaDe(categorias, p)?.bloqueada)
  .map((p) => ({
    ...p,
    preparo: categoriaDe(categorias, p)?.preparo ?? null,
    tamanhos: p.tamanhos?.filter((t) => !t.em_falta) ?? null,
    sabores: p.sabores && { ...p.sabores, opcoes: p.sabores.opcoes.filter((s) => !p.sabores.em_falta?.includes(s)) }
  }))
  .filter((p) => p.tamanhos?.length !== 0 && p.sabores?.opcoes.length !== 0)

// Procura o nome inteiro do sabor: alguns têm vírgula, como "Mista (calabresa, presunto e frango)".
const entreVirgulas = (texto) => `, ${String(texto ?? '').replace(/\s*[,/]\s*/g, ', ')}, `
const temSaborEmFalta = (produto, detalhe) =>
  Boolean(produto.sabores?.em_falta?.some((s) => entreVirgulas(detalhe).includes(entreVirgulas(s))))

// Salgado de festa vendido também na hora ("Na hora" ligado no painel). Os de forno, só por encomenda.
const festaNaHora = (produto, categorias) =>
  produto.catalogo === 'festa' && produto.na_hora !== false && categoriaDe(categorias, produto)?.preparo !== 'assado'

// Cardápio do dia, igual no site e no totem: produtos com o preço de hoje e a aba onde aparecem.
export function montarCardapio({ produtos, promocoes, loja }) {
  const categorias = categoriasDe(loja)
  const abaFesta = categorias.cardapio.find((c) => c.festa)
  const promosHoje = promocoesDeHoje(promocoes)
  const lista = aVenda(produtos, categorias)
    .filter((p) => p.catalogo === 'cardapio' || (abaFesta && festaNaHora(p, categorias)))
    .map((p) => {
      const daFesta = p.catalogo === 'festa'
      return {
        ...comPromocao(p, promosHoje),
        aba: daFesta ? abaFesta.id : p.categoria,
        grupo: daFesta ? categoriaDe(categorias, p).nome : null,
        foto: p.foto ?? (daFesta ? '/fotos/banner-salgados.webp' : null)
      }
    })
  const abas = categorias.cardapio.filter((c) => !c.bloqueada && lista.some((p) => p.aba === c.id))
  return { categorias: abas, produtos: lista.filter((p) => abas.some((c) => c.id === p.aba)) }
}

export const precoDe = (produto, tamanho) =>
  produto.tamanhos ? produto.tamanhos.find((t) => t.nome === tamanho)?.preco ?? null : produto.preco

export const precoInicial = (produto) =>
  produto.tamanhos ? Math.min(...produto.tamanhos.map((t) => t.preco)) : produto.preco

export const precoInicialOriginal = (produto) => (produto.original ? precoInicial({ ...produto, ...produto.original }) : null)

// Texto do selo de uma promoção de preço: "por R$ 17,50", "20% off", "R$ 5 off".
export function seloRegra(regra, brl) {
  if (regra.modo === 'percentual') return `${regra.valor}% off`
  if (regra.modo === 'valor') return `${brl(regra.valor)} off`
  return brl(regra.valor)
}

export function somar(itens, taxa = 0) {
  const subtotal = itens.reduce((s, it) => s + it.preco * it.qtd, 0)
  return { subtotal, taxa, total: subtotal + taxa }
}

export function recalcularItens(entrada, tipo, { produtos, promocoes, loja }, agora) {
  const promosHoje = promocoesDeHoje(promocoes, agora)
  const categorias = categoriasDe(loja)
  const festaBloqueada = categorias.cardapio.some((c) => c.festa && c.bloqueada)
  return entrada.map((item) => {
    const qtd = Math.max(1, Math.min(99, Number(item.qtd) || 1))
    let preco
    let categoria = null
    let preparo = null
    if (item.promocao_id) {
      const promo = promocoes.find((p) => p.id === item.promocao_id)
      if (!promo || promo.tipo !== 'combo' || !valeHoje(promo, agora)) throw new Error('essa promoção não vale hoje')
      preco = promo.preco
    } else {
      const produto = produtos.find((p) => p.id === item.produto_id && p.disponivel)
      if (!produto) throw new Error(`item indisponível: ${item.nome}`)
      const doPedido = (tipo === 'encomenda') === (produto.catalogo === 'festa')
      if (!doPedido && !festaNaHora(produto, categorias)) throw new Error('item fora do cardápio deste pedido')
      const cat = categoriaDe(categorias, produto)
      if (cat?.bloqueada || (tipo !== 'encomenda' && produto.catalogo === 'festa' && festaBloqueada)) throw new Error(`em falta hoje: ${item.nome}`)
      if (produto.tamanhos?.find((t) => t.nome === item.tamanho)?.em_falta) throw new Error(`em falta hoje: ${item.nome} (${item.tamanho})`)
      if (temSaborEmFalta(produto, item.detalhe)) throw new Error(`em falta hoje: ${item.nome} (${item.detalhe})`)
      preco = precoDe(produto, item.tamanho)
      if (preco === null) throw new Error('tamanho inválido')
      preco = comDesconto(produto, preco, promosHoje)
      categoria = produto.categoria
      preparo = cat?.preparo ?? null
    }
    return {
      produto_id: item.produto_id ?? null,
      promocao_id: item.promocao_id ?? null,
      categoria,
      preparo,
      nome: String(item.nome).slice(0, 80),
      detalhe: item.detalhe ? String(item.detalhe).slice(0, 120) : null,
      obs: item.obs ? String(item.obs).slice(0, 200) : null,
      preco,
      qtd
    }
  })
}
