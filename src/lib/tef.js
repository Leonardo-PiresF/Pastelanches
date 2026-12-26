// Pagamento com cartão no pinpad do totem (TEF).
//
// O navegador não fala com o pinpad: quem fala é o agente local (totem/agente-tef), um programa
// pequeno que roda no próprio totem e conversa com o TEF da Stone. O site chama o agente em
// http://127.0.0.1:7777. Enquanto o TEF não está configurado, o modo "simulacao" responde
// aqui mesmo no navegador, para testar o fluxo inteiro sem cobrar ninguém.
//
// Modos (Painel > Entrega e QR > Totem):
//   desligado  cartão é pago no caixa, como hoje
//   simulacao  aprova tudo depois de alguns segundos, sem maquininha
//   tef        usa o agente local e o pinpad de verdade

export const AGENTE_PADRAO = 'http://127.0.0.1:7777'

export const configTotem = (loja) => ({ modo: 'desligado', agente: AGENTE_PADRAO, ...loja?.totem })

const esperar = (ms, sinal) => new Promise((pronto, falha) => {
  const t = setTimeout(pronto, ms)
  sinal?.addEventListener('abort', () => { clearTimeout(t); falha(new DOMException('cancelado', 'AbortError')) })
})

async function chamar(agente, caminho, corpo, sinal) {
  let resposta
  try {
    resposta = await fetch(`${agente}${caminho}`, {
      method: corpo ? 'POST' : 'GET',
      headers: corpo ? { 'Content-Type': 'application/json' } : undefined,
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: sinal
    })
  } catch (e) {
    if (e.name === 'AbortError') throw e
    // Sem resposta no meio de uma cobrança, não dá para saber se o cartão passou.
    throw new Error(caminho === '/pagar'
      ? 'Não deu para confirmar o pagamento. Chame um atendente antes de tentar de novo.'
      : 'A maquininha não respondeu. Chame um atendente.')
  }
  const dados = await resposta.json().catch(() => ({}))
  if (!resposta.ok) throw new Error(dados.erro || 'Falha na maquininha. Chame um atendente.')
  return dados
}

// Situação do agente e do pinpad, para o teste no painel e a tela do totem.
export async function statusTef(config) {
  if (config.modo === 'simulacao') return { ok: true, adaptador: 'simulação', mensagem: 'Modo simulação: nenhuma cobrança real.' }
  if (config.modo !== 'tef') return { ok: false, mensagem: 'Cartão no totem desligado.' }
  return chamar(config.agente, '/status')
}

// Cobra o valor no pinpad. Resolve só com pagamento aprovado; recusa e cancelamento viram erro
// com a mensagem para mostrar ao cliente.
// Retorno: { nsu, autorizacao, bandeira, tipo, comprovante }
export async function pagarTef(config, { valor, tipo, referencia }, sinal) {
  if (config.modo === 'simulacao') {
    await esperar(4000, sinal)
    return {
      nsu: String(Date.now()).slice(-6),
      autorizacao: 'SIM' + String(Math.floor(Math.random() * 1000)).padStart(3, '0'),
      bandeira: 'SIMULAÇÃO',
      tipo,
      comprovante: `PAGAMENTO SIMULADO\n${tipo.toUpperCase()} R$ ${valor.toFixed(2).replace('.', ',')}\nSEM VALOR FISCAL`
    }
  }
  const r = await chamar(config.agente, '/pagar', { valor, tipo, referencia }, sinal)
  if (!r.aprovado) throw new Error(r.mensagem || 'Pagamento não aprovado.')
  return r
}

// Desfaz um pagamento aprovado (ex.: o pedido não conseguiu ser gravado logo depois).
// Só vale como desfeito se a resposta vier com ok: true.
export async function cancelarTef(config, pagamento) {
  if (config.modo !== 'tef') return { ok: true }
  return chamar(config.agente, '/cancelar', pagamento)
}

// Cliente desistiu enquanto o pinpad esperava o cartão.
export async function abortarTef(config) {
  if (config.modo !== 'tef') return
  await chamar(config.agente, '/abortar', {}).catch(() => {})
}
