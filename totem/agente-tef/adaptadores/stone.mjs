// Adaptador Stone pelo AutoTEF: o serviço de TEF da Stone que roda no próprio totem
// (Windows, http://localhost:8000) e conversa com o pinpad pela USB.
// Documentação: https://autotef.readme.io/reference/introdu%C3%A7%C3%A3o
//
// config.json > "stone":
//   url          endereço do AutoTEF (padrão http://localhost:8000)
//   stoneCode    código do estabelecimento na Stone (Stone Code)
//   sak          chave TEF (SAK / número lógico) gerada no portal da Stone. Guardada aqui, e SÓ
//                no config.json do totem (nunca no Git), para quando a Stone indicar onde usá-la.
//   porta        porta do pinpad no Windows (ex.: "COM4"); vazio = o AutoTEF procura sozinho
//   parceiro     nome da aplicação integradora enviado na ativação
//
// O AutoTEF não tem como interromper uma cobrança esperando o cartão: quem desiste aperta o X
// vermelho do pinpad, e a cobrança volta como não autorizada.

let cfg = {}
let log = () => {}
let ativado = false

async function chamar(caminho, corpo) {
  let resposta
  try {
    resposta = await fetch(`${cfg.url}${caminho}`, {
      method: corpo ? 'POST' : 'GET',
      headers: corpo ? { 'Content-Type': 'application/json' } : undefined,
      body: corpo ? JSON.stringify(corpo) : undefined
    })
  } catch {
    // Queda durante a cobrança: o cartão pode ter passado, então não sugere tentar de novo.
    throw new Error(caminho === '/api/Pay'
      ? 'Não deu para confirmar o pagamento. Chame um atendente antes de tentar de novo.'
      : 'O serviço de TEF da Stone (AutoTEF) não está rodando no totem.')
  }
  const texto = await resposta.text()
  let dados = {}
  try { dados = texto ? JSON.parse(texto) : {} } catch { dados = { mensagem: texto } }
  return { ok: resposta.ok, status: resposta.status, dados }
}

// O AutoTEF devolve o motivo em campos diferentes conforme o erro; pega o primeiro que vier.
const motivo = (d) => d.messageDisplay || d.message || d.mensagem || d.title || d.error || 'Pagamento não autorizado.'

async function ativar() {
  const r = await chamar('/api/Activate', {
    stoneCode: cfg.stoneCode,
    partnerName: cfg.parceiro,
    ...(cfg.porta ? { connectionName: cfg.porta } : {})
  })
  ativado = r.ok
  log(`AutoTEF ativação: ${r.ok ? 'ok' : `falhou (${r.status}) ${motivo(r.dados)}`}`)
  return r
}

// Se o AutoTEF já estiver ativo e com o pinpad pronto, usa como está; só ativa quando precisa.
async function garantirAtivo() {
  if (ativado) return
  if ((await chamar('/api/Healthcheck')).ok) {
    ativado = true
    return log('AutoTEF já estava ativo')
  }
  await ativar()
}

export async function iniciar(config, registrar) {
  cfg = { url: 'http://localhost:8000', parceiro: 'PASTELANCHES TOTEM 1.0', ...config }
  log = registrar
  if (!cfg.stoneCode) return log('AutoTEF: falta o "stoneCode" no config.json')
  await garantirAtivo().catch((e) => log(`AutoTEF: ${e.message}`))
}

export async function status() {
  if (!cfg.stoneCode) return { ok: false, mensagem: 'Falta o Stone Code no config.json do agente.' }
  await garantirAtivo()
  const r = await chamar('/api/Healthcheck')
  return { ok: r.ok, mensagem: r.ok ? 'Pinpad conectado.' : motivo(r.dados) }
}

export async function pagar({ valor, tipo }) {
  await garantirAtivo()
  const r = await chamar('/api/Pay', {
    amount: valor,
    accountType: tipo === 'debito' ? 'Debit' : 'Credit',
    // Débito: 0. Crédito à vista: 1 (sem parcelamento no totem).
    installment: { type: 1, number: tipo === 'debito' ? 0 : 1 }
  })
  if (!r.ok) return { aprovado: false, mensagem: motivo(r.dados) }
  const d = r.dados
  if (!d.acquirerTransactionKey) throw new Error('Não deu para confirmar o pagamento. Chame um atendente antes de tentar de novo.')
  return {
    aprovado: true,
    // ATK (StoneID / NSU Host): é com ele que se estorna e se confere no portal da Stone.
    nsu: d.acquirerTransactionKey,
    autorizacao: d.authorisationCode,
    bandeira: d.brandName,
    comprovante: d.clientVia
  }
}

export async function cancelar({ nsu, valor }) {
  const r = await chamar('/api/Cancel/', { acquirerTransactionKey: nsu, amount: valor })
  return { ok: r.ok, mensagem: r.ok ? 'Pagamento estornado.' : motivo(r.dados) }
}

export async function abortar() {
  // Sem rota de interrupção no AutoTEF: o cliente cancela pelo X do pinpad.
}
