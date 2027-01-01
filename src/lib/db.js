import { supabase, temSupabase } from './supabase.js'
import { AGENDA_PADRAO, BANNER_PADRAO, BAIRROS, PRODUTOS, PROMOCOES } from '../data/cardapio.js'
import { recebimento } from './agenda.js'
import { recalcularItens, somar } from './pedido.js'
import { atrasada, diaDe, momento, somarDias } from './tempo.js'
import { ENCERRADOS, PAGAMENTOS, valePedido } from './config.js'

// Camada única de dados. Com as variáveis do Supabase, usa o banco.
// Sem elas, roda em modo demonstração com tudo guardado no navegador.
export const modoDemo = !temSupabase

const CHAVE = 'pastelanches:demo-v7'
const CHAVE_TOTEM_DEMO = 'demo'
const EVENTO = 'pastelanches:mudou'

function lerDemo() {
  try {
    const salvo = JSON.parse(window.localStorage.getItem(CHAVE))
    if (salvo) return salvo
  } catch {
    // dado corrompido: recomeça do catálogo inicial
  }
  return {
    produtos: PRODUTOS,
    promocoes: PROMOCOES,
    bairros: BAIRROS,
    loja: { id: 1, cozinha_aberta: true, agenda: AGENDA_PADRAO, banner: BANNER_PADRAO },
    datas_especiais: [],
    pedidos: []
  }
}

function gravarDemo(mudar, tabela) {
  const dados = lerDemo()
  mudar(dados)
  window.localStorage.setItem(CHAVE, JSON.stringify(dados))
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: tabela }))
  return dados
}

// Grava no banco ou, na demonstração, no navegador. Nos dois casos avisa a própria aba na hora:
// o painel atualiza sem depender do tempo real chegar (ex.: ligar e desligar promoção).
async function gravar(tabela, demo, consulta) {
  if (modoDemo) return void gravarDemo(demo, tabela)
  falhou((await consulta()).error)
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: tabela }))
}

function falhou(error) {
  if (!error) return
  const msg = error.message || ''
  if (/fetch|network/i.test(msg)) throw new Error('Sem conexão com a loja agora. Tente de novo em instantes.')
  throw new Error(msg)
}

// ---------------------------------------------------------------
// Catálogo e configuração da loja
// ---------------------------------------------------------------
export async function carregarCatalogo() {
  if (modoDemo) {
    const { produtos, promocoes, bairros, loja, datas_especiais } = lerDemo()
    return { produtos, promocoes, bairros, loja, especiais: datas_especiais }
  }
  const [produtos, promocoes, bairros, loja, especiais] = await Promise.all([
    supabase.from('produtos').select('*').order('ordem'),
    supabase.from('promocoes').select('*').order('ordem'),
    supabase.from('bairros').select('*').order('nome'),
    supabase.from('loja').select('*').eq('id', 1).single(),
    supabase.from('datas_especiais').select('*').gte('data', diaDe()).order('data')
  ])
  ;[produtos, promocoes, bairros, loja, especiais].forEach((r) => falhou(r.error))
  return {
    produtos: produtos.data,
    promocoes: promocoes.data,
    bairros: bairros.data,
    loja: loja.data,
    especiais: especiais.data
  }
}

const trocarNaLista = (lista, chave, valor, novo) => {
  const i = lista.findIndex((x) => x[chave] === valor)
  if (i >= 0) lista[i] = { ...lista[i], ...novo }
  else lista.push(novo)
}

export async function salvarProduto(id, campos) {
  return gravar('produtos', (d) => trocarNaLista(d.produtos, 'id', id, campos), () => supabase.from('produtos').update(campos).eq('id', id))
}

// Marca uma opção (sabor ou tamanho) como em falta, sem mexer nas outras.
const marcarOpcao = {
  sabores: (sabores, nome, falta) => {
    const outros = (sabores.em_falta ?? []).filter((s) => s !== nome)
    return { ...sabores, em_falta: falta ? [...outros, nome] : outros }
  },
  tamanhos: (tamanhos, nome, falta) => tamanhos.map((t) => (t.nome === nome ? { ...t, em_falta: falta } : t))
}

// Um toque de cada vez, sempre em cima do que está gravado: marcar duas opções seguidas não perde a primeira.
let filaOpcoes = Promise.resolve()
export function salvarOpcaoEmFalta(id, campo, nome, falta) {
  const marcar = (produto) => ({ [campo]: marcarOpcao[campo](produto[campo], nome, falta) })
  const vez = filaOpcoes.then(() => gravar(
    'produtos',
    (d) => trocarNaLista(d.produtos, 'id', id, marcar(d.produtos.find((p) => p.id === id))),
    async () => {
      const { data, error } = await supabase.from('produtos').select(campo).eq('id', id).single()
      return error ? { error } : supabase.from('produtos').update(marcar(data)).eq('id', id)
    }
  ))
  filaOpcoes = vez.catch(() => {})
  return vez
}

export async function criarProduto(produto) {
  return gravar('produtos', (d) => d.produtos.push(produto), () => supabase.from('produtos').insert(produto))
}

export async function removerProduto(id) {
  return gravar('produtos', (d) => { d.produtos = d.produtos.filter((p) => p.id !== id) }, () => supabase.from('produtos').delete().eq('id', id))
}

export async function salvarPromocao(promo) {
  return gravar('promocoes', (d) => trocarNaLista(d.promocoes, 'id', promo.id, promo), () => supabase.from('promocoes').upsert(promo))
}

export async function removerPromocao(id) {
  return gravar('promocoes', (d) => { d.promocoes = d.promocoes.filter((p) => p.id !== id) }, () => supabase.from('promocoes').delete().eq('id', id))
}

export async function salvarBairro(bairro) {
  return gravar('bairros', (d) => trocarNaLista(d.bairros, 'nome', bairro.nome, bairro), () => supabase.from('bairros').upsert(bairro))
}

export async function removerBairro(nome) {
  return gravar('bairros', (d) => { d.bairros = d.bairros.filter((b) => b.nome !== nome) }, () => supabase.from('bairros').delete().eq('nome', nome))
}

export async function salvarLoja(campos) {
  return gravar('loja', (d) => { d.loja = { ...d.loja, ...campos } }, () => supabase.from('loja').update(campos).eq('id', 1))
}

export async function salvarDataEspecial(data) {
  return gravar('datas_especiais', (d) => trocarNaLista(d.datas_especiais, 'data', data.data, data), () => supabase.from('datas_especiais').upsert(data))
}

export async function removerDataEspecial(data) {
  return gravar('datas_especiais', (d) => { d.datas_especiais = d.datas_especiais.filter((e) => e.data !== data) }, () => supabase.from('datas_especiais').delete().eq('data', data))
}

// Foto enviada pelo painel: reduzida no navegador (lado maior até 1600 px, WebP) antes de subir.
// No banco vai para o Storage do Supabase; na demonstração fica guardada no próprio navegador.
async function reduzirFoto(arquivo, maior = 1600) {
  const imagem = await createImageBitmap(arquivo)
  const escala = Math.min(1, maior / Math.max(imagem.width, imagem.height))
  const tela = document.createElement('canvas')
  tela.width = Math.round(imagem.width * escala)
  tela.height = Math.round(imagem.height * escala)
  tela.getContext('2d').drawImage(imagem, 0, 0, tela.width, tela.height)
  return new Promise((resolver) => tela.toBlob(resolver, 'image/webp', 0.82))
}

export async function enviarFoto(arquivo, { maior } = {}) {
  if (!arquivo.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.')
  const blob = await reduzirFoto(arquivo, maior)
  if (modoDemo) {
    return new Promise((resolver) => {
      const leitor = new FileReader()
      leitor.onload = () => resolver(leitor.result)
      leitor.readAsDataURL(blob)
    })
  }
  const caminho = `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}.webp`
  const { error } = await supabase.storage.from('fotos').upload(caminho, blob, { contentType: 'image/webp', cacheControl: '31536000' })
  falhou(error)
  return supabase.storage.from('fotos').getPublicUrl(caminho).data.publicUrl
}

// ---------------------------------------------------------------
// Pedido do cliente: só pelas funções do banco
// ---------------------------------------------------------------
function criarPedidoDemo(p) {
  const dados = lerDemo()
  const totem = p.origem === 'totem' && ['mesa', 'retirada'].includes(p.tipo) && p.chave_totem === CHAVE_TOTEM_DEMO
  if (p.origem === 'totem' && !totem) throw new Error('totem não autorizado. Chame um atendente')
  const pago = p.pago === true
  if (pago) {
    if (!totem) throw new Error('totem não autorizado a registrar pagamento')
    const repetido = dados.pedidos.find((x) => x.pagamento_detalhe?.nsu === p.pagamento_detalhe.nsu)
    if (repetido) return { codigo: repetido.codigo, senha: repetido.senha }
  }
  if (!p.cliente?.nome?.trim()) throw new Error('informe o nome')
  if (String(p.cliente.telefone || '').replace(/\D/g, '').length < 10) throw new Error('informe um WhatsApp válido')
  const pagamento = p.pagamento ?? p.entrega?.pagamento
  if (!PAGAMENTOS.includes(pagamento)) throw new Error('escolha a forma de pagamento')
  if (!totem && p.tipo !== 'encomenda' && !recebimento(dados.loja).aberto) throw new Error('agora a loja está recebendo só encomendas')

  const itens = recalcularItens(p.itens, p.tipo, dados)
  let taxa = 0
  const comEntrega = p.tipo === 'delivery' || (p.tipo === 'encomenda' && Boolean(p.entrega))
  if (comEntrega) {
    const bairro = dados.bairros.find((b) => b.nome === p.entrega?.bairro && b.ativo !== false)
    if (!bairro) throw new Error('bairro fora da área de entrega')
    taxa = bairro.taxa
  }
  if (p.tipo === 'encomenda') {
    const ocupados = dados.pedidos.filter((x) => x.tipo === 'encomenda' && valePedido(x) && x.retirada_em === p.retirada_em)
    if (ocupados.length >= dados.loja.agenda.limite) throw new Error('esse horário acabou de lotar, escolha outro')
    const deForno = itens.some((it) => it.preparo === 'assado')
    if (deForno && diaDe(new Date(p.retirada_em)) <= diaDe()) throw new Error('salgados de forno só a partir de amanhã')
  }

  const hoje = diaDe()
  const senha = dados.pedidos.filter((x) => diaDe(new Date(x.criado_em)) === hoje).reduce((m, x) => Math.max(m, x.senha), 0) + 1
  const codigo = `PL${crypto.randomUUID().replace(/-/g, '').slice(0, 5).toUpperCase()}`
  const pedido = {
    id: crypto.randomUUID(),
    codigo,
    senha,
    tipo: p.tipo,
    status: 'novo',
    mesa: null,
    cliente: p.cliente,
    entrega: comEntrega ? p.entrega : null,
    itens,
    totais: somar(itens, taxa),
    retirada_em: p.tipo === 'encomenda' ? p.retirada_em : null,
    observacoes: p.observacoes || null,
    pagamento,
    origem: totem ? 'totem' : 'site',
    pago,
    pagamento_detalhe: pago ? p.pagamento_detalhe : null,
    motivo_recusa: null,
    criado_em: new Date().toISOString()
  }
  gravarDemo((d) => d.pedidos.unshift(pedido), 'pedidos')
  return { codigo, senha }
}

export async function criarPedido(payload) {
  if (modoDemo) return criarPedidoDemo(payload)
  const { data, error } = await supabase.rpc('criar_pedido', { p: payload })
  falhou(error)
  return data[0]
}

// Chave que libera o totem. O gerente lê no painel; o totem só pergunta se a dele vale.
export async function chaveTotem() {
  if (modoDemo) return CHAVE_TOTEM_DEMO
  const { data, error } = await supabase.from('totem_acesso').select('chave').single()
  falhou(error)
  return data.chave
}

export async function totemAutorizado(chave) {
  if (!chave) return false
  if (modoDemo) return chave === CHAVE_TOTEM_DEMO
  const { data, error } = await supabase.rpc('totem_autorizado', { p_chave: chave })
  falhou(error)
  return data === true
}

export async function statusPedido(codigo) {
  if (modoDemo) return lerDemo().pedidos.find((p) => p.codigo === codigo.toUpperCase()) ?? null
  const { data, error } = await supabase.rpc('status_pedido', { p_codigo: codigo })
  falhou(error)
  return data[0] ?? null
}

export async function horariosOcupados(de, ate) {
  if (modoDemo) {
    const fim = momento(somarDias(ate, 1), '00:00').getTime()
    const contagem = {}
    lerDemo().pedidos
      .filter((p) => p.tipo === 'encomenda' && valePedido(p) && new Date(p.retirada_em).getTime() < fim)
      .forEach((p) => { contagem[p.retirada_em] = (contagem[p.retirada_em] ?? 0) + 1 })
    return Object.entries(contagem).map(([retirada_em, qtd]) => ({ retirada_em, qtd }))
  }
  const { data, error } = await supabase.rpc('horarios_ocupados', { p_de: de, p_ate: ate })
  falhou(error)
  return data
}

// ---------------------------------------------------------------
// Painel: pedidos de ontem para cá, encomendas por vir e as antigas que ninguém fechou
// ---------------------------------------------------------------
export async function listarPedidos() {
  const desde = momento(somarDias(diaDe(), -1), '00:00').toISOString()
  if (modoDemo) {
    return lerDemo().pedidos.filter((p) => p.criado_em >= desde || (p.retirada_em && p.retirada_em >= desde) || atrasada(p))
  }
  const { data, error } = await supabase
    .from('pedidos')
    .select('*')
    .or(`criado_em.gte.${desde},retirada_em.gte.${desde},and(tipo.eq.encomenda,status.not.in.(${ENCERRADOS.join(',')}))`)
    .order('criado_em', { ascending: false })
    .limit(500)
  falhou(error)
  return data
}

// Vendas de um intervalo de dias (inclusive), para o painel de vendas do gerente.
// Só as colunas que entram na conta; nada de dado de cliente.
export async function listarVendas(de, ate) {
  const ini = momento(de, '00:00').toISOString()
  const fim = momento(somarDias(ate, 1), '00:00').toISOString()
  if (modoDemo) return lerDemo().pedidos.filter((p) => p.criado_em >= ini && p.criado_em < fim)
  const { data, error } = await supabase
    .from('pedidos')
    .select('tipo, status, itens, totais, entrega, pagamento, criado_em, motivo_recusa')
    .gte('criado_em', ini)
    .lt('criado_em', fim)
    .order('criado_em')
    .limit(10000)
  falhou(error)
  return data
}

export async function buscarPedido(codigo) {
  if (modoDemo) return lerDemo().pedidos.find((p) => p.codigo === codigo) ?? null
  const { data, error } = await supabase.from('pedidos').select('*').eq('codigo', codigo).maybeSingle()
  falhou(error)
  return data
}

export async function atualizarPedido(id, campos) {
  return gravar('pedidos', (d) => trocarNaLista(d.pedidos, 'id', id, campos), () => supabase.from('pedidos').update(campos).eq('id', id))
}

// Avisa quando algo muda: na própria aba na hora, no banco pelo tempo real, na demonstração entre abas.
export function assinar(tabelas, aoMudar) {
  if (modoDemo) {
    const local = (e) => tabelas.includes(e.detail) && aoMudar(e.detail)
    const outraAba = (e) => e.key === CHAVE && aoMudar(null)
    window.addEventListener(EVENTO, local)
    window.addEventListener('storage', outraAba)
    return () => {
      window.removeEventListener(EVENTO, local)
      window.removeEventListener('storage', outraAba)
    }
  }
  const local = (e) => tabelas.includes(e.detail) && aoMudar(e.detail)
  window.addEventListener(EVENTO, local)
  const canal = supabase.channel(`ao-vivo-${tabelas.join('-')}-${Math.random().toString(36).slice(2)}`)
  tabelas.forEach((table) =>
    canal.on('postgres_changes', { event: '*', schema: 'public', table }, () => aoMudar(table)))
  canal.subscribe()
  return () => {
    window.removeEventListener(EVENTO, local)
    supabase.removeChannel(canal)
  }
}

// ---------------------------------------------------------------
// Sessão da equipe
// ---------------------------------------------------------------
const CHAVE_SESSAO = 'pastelanches:painel'
const SENHA_DEMO = import.meta.env.VITE_PAINEL_SENHA_DEMO || 'pastelanches'

export async function entrar(email, senha, papel = 'gerente') {
  if (modoDemo) {
    if (senha !== SENHA_DEMO) throw new Error('Senha incorreta')
    window.sessionStorage.setItem(CHAVE_SESSAO, papel)
    return { demo: true, papel }
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha })
  if (error) throw new Error(error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos' : error.message)
  return data.session
}

export async function sair() {
  if (modoDemo) return window.sessionStorage.removeItem(CHAVE_SESSAO)
  await supabase.auth.signOut()
}

export async function sessaoAtual() {
  if (modoDemo) {
    const papel = window.sessionStorage.getItem(CHAVE_SESSAO)
    return papel ? { demo: true, papel: papel === '1' ? 'gerente' : papel } : null
  }
  const { data } = await supabase.auth.getSession()
  return data.session
}

export function aoMudarSessao(callback) {
  if (modoDemo) return () => {}
  const { data } = supabase.auth.onAuthStateChange((_evento, sessao) => callback(sessao))
  return () => data.subscription.unsubscribe()
}
