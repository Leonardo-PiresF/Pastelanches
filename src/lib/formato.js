import { LOJA, TIPO_DO_ITEM, pagamentoDe, preparoDe, temEntrega } from './config.js'
import { diaDe, horaDe, rotuloDia } from './tempo.js'

export const brl = (v) =>
  (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export const somenteDigitos = (s) => String(s || '').replace(/\D/g, '')

export function mascaraTelefone(s) {
  const d = somenteDigitos(s).slice(0, 11)
  if (d.length <= 2) return d
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

export const linkWhatsApp = (numero, texto) => {
  const d = somenteDigitos(numero)
  return `https://wa.me/${d.startsWith('55') ? d : `55${d}`}?text=${encodeURIComponent(texto)}`
}

export function quando(iso) {
  const dia = diaDe(new Date(iso))
  const { semana, data } = rotuloDia(dia)
  return `${semana} ${data} às ${horaDe(iso)}`
}

export const TIPO = { mesa: 'Mesa', delivery: 'Delivery', retirada: 'Retirada', encomenda: 'Encomenda' }

// Pedido do totem: "Totem · Comer aqui" ou "Totem · Para levar".
export const tituloPedido = (p) =>
  p.origem === 'totem' ? `Totem · ${p.tipo === 'mesa' ? 'Comer aqui' : 'Para levar'}` : TIPO[p.tipo]

// Senha sempre com 3 dígitos: 5 vira 005. Pedido ainda sem senha ("-", no plano B do WhatsApp) fica como está.
export const senhaDe = (p) => (/^\d+$/.test(String(p.senha)) ? String(p.senha).padStart(3, '0') : String(p.senha))

const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// "Queijo" vira "Sanduíche Queijo" e "04 Misto" vira "Pastel 04 Misto". Nome que já diz o tipo fica como está.
export function nomeComTipo({ nome, categoria }) {
  const tipo = TIPO_DO_ITEM[categoria]
  return !tipo || semAcento(nome).includes(semAcento(tipo)) ? nome : `${tipo} ${nome}`
}

export const nomeItem = (it) => (it.detalhe ? `${nomeComTipo(it)} (${it.detalhe})` : nomeComTipo(it))

const LARGURA = 32

function linhaValor(rotulo, valor) {
  const espaco = Math.max(1, LARGURA - rotulo.length - valor.length - 2)
  return `${rotulo} ${'.'.repeat(espaco)} ${valor}`
}

// Texto em formato de nota: vai para o WhatsApp da loja (plano B da impressão)
// e para o motoboy. Bloco monoespaçado para alinhar os valores.
export function notaPedido(p) {
  const L = [`*${LOJA.nome.toUpperCase()}*`, `*SENHA ${senhaDe(p)}* · ${tituloPedido(p)} · ${p.codigo}`]
  if (p.criado_em) L.push(quando(p.criado_em))
  L.push('', `*${p.cliente.nome}*`)
  if (p.cliente.telefone) L.push(p.cliente.telefone)
  if (p.entrega) L.push(`${p.entrega.endereco}, ${p.entrega.bairro}`)
  if (pagamentoDe(p)) L.push(`Pagamento: ${pagamentoDe(p)}${p.entrega?.troco ? `, troco para ${p.entrega.troco}` : ''}`)
  if (p.retirada_em) L.push(`${p.entrega ? 'Entrega' : 'Retirada'}: ${quando(p.retirada_em)}`)
  L.push('', '```')
  p.itens.forEach((it) => {
    L.push(`${it.qtd}x ${nomeItem(it)}${preparoDe(it) ? ` (${preparoDe(it).nome.toUpperCase()})` : ''}`)
    if (it.obs) L.push(`   obs: ${it.obs}`)
    L.push(linhaValor('', brl(it.preco * it.qtd)))
  })
  L.push('-'.repeat(LARGURA))
  if (p.totais.taxa) L.push(linhaValor('Entrega', brl(p.totais.taxa)))
  L.push(linhaValor('TOTAL', brl(p.totais.total)))
  L.push('```')
  if (p.observacoes) L.push('', `Obs.: ${p.observacoes}`)
  return L.join('\n')
}

// Link de busca do Google Maps; abre direto no app de mapas do celular.
export const linkMapa = (entrega) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${entrega.endereco}, ${entrega.bairro}, Paulo Afonso - BA`)}`

export function mensagemMotoboy(p) {
  const pagar = pagamentoDe(p) === 'Dinheiro' && p.entrega.troco
    ? `Dinheiro, levar troco para ${p.entrega.troco}`
    : pagamentoDe(p)
  return [
    `*Entrega · senha ${senhaDe(p)}*`,
    `${p.cliente.nome} · ${p.cliente.telefone}`,
    `${p.entrega.endereco}, ${p.entrega.bairro}`,
    `Mapa: ${linkMapa(p.entrega)}`,
    `Cobrar ${brl(p.totais.total)} (${pagar})`
  ].join('\n')
}

// Mensagem do "Avisar cliente", conforme o tipo e a etapa do pedido.
export function mensagemCliente(p) {
  const oi = `Olá, ${p.cliente.nome.split(' ')[0]}. Aqui é da ${LOJA.nome}.`
  if (p.status === 'recusado') return `${oi} Não conseguimos atender o pedido ${p.codigo}: ${p.motivo_recusa}. ${p.pago ? 'Vamos combinar a devolução do valor pago.' : 'Nada foi cobrado.'}`
  if (p.status === 'cancelado') return `${oi} Seu pedido ${p.codigo} foi cancelado: ${p.motivo_recusa}.`
  if (p.tipo === 'encomenda') {
    if (p.status === 'pronto') return temEntrega(p)
      ? `${oi} Sua encomenda ${p.codigo} saiu para entrega. Total ${brl(p.totais.total)}.`
      : `${oi} Sua encomenda ${p.codigo} está pronta para retirar. Total ${brl(p.totais.total)}.`
    if (p.status === 'novo') return `${oi} Recebemos sua encomenda ${p.codigo} para ${quando(p.retirada_em)}. Já já confirmamos.`
    return `${oi} Sua encomenda ${p.codigo} está confirmada para ${quando(p.retirada_em)}. Total ${brl(p.totais.total)}, pago na ${temEntrega(p) ? 'entrega' : 'retirada'} ou por Pix.`
  }
  if (p.status === 'pronto') {
    return p.tipo === 'delivery'
      ? `${oi} Seu pedido (senha ${senhaDe(p)}) saiu para entrega.`
      : `${oi} Seu pedido (senha ${senhaDe(p)}) está pronto. Pode retirar no balcão.`
  }
  if (p.status === 'novo') return `${oi} Recebemos seu pedido (senha ${senhaDe(p)}).`
  return `${oi} Seu pedido (senha ${senhaDe(p)}) já está em produção.`
}

// Ao lado do preço: o valor é de uma unidade ou de uma porção fechada ("porção com 25 un").
export const vendidoPor = (p) => (p.unidade ? `porção com ${p.unidade}` : 'unidade')
