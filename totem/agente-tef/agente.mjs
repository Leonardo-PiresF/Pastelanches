// Agente TEF do totem: ponte entre o site (navegador) e o TEF da Stone instalado no Windows.
//
// O site, em modo quiosque, chama http://127.0.0.1:7777. Este programa recebe o pedido de
// cobrança e repassa ao adaptador do TEF (pasta adaptadores). Escuta só no próprio totem.
//
// Rodar:  node agente.mjs          (Node 18 ou mais novo, sem instalar pacotes)
// Config: config.json ao lado deste arquivo (copie de config.exemplo.json)
//
// Rotas
//   GET  /status    { ok, adaptador, mensagem }
//   POST /pagar     { valor, tipo: 'credito'|'debito', referencia }
//                   -> { aprovado, mensagem, nsu, autorizacao, bandeira, tipo, comprovante }
//   POST /cancelar  { nsu, autorizacao, valor, tipo }  (estorno de uma cobrança aprovada)
//   POST /abortar   cliente desistiu enquanto o pinpad esperava o cartão

import { createServer } from 'node:http'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const pasta = dirname(fileURLToPath(import.meta.url))
const arquivoConfig = join(pasta, 'config.json')
const config = {
  porta: 7777,
  adaptador: 'simulador',
  // Sites que podem chamar o agente. O totem só abre o site oficial (e o preview, nos testes).
  origens: ['https://pastelanches.vercel.app'],
  ...(existsSync(arquivoConfig) ? JSON.parse(readFileSync(arquivoConfig, 'utf8')) : {})
}

function registrar(...partes) {
  const linha = `${new Date().toISOString()} ${partes.join(' ')}`
  console.log(linha) // eslint-disable-line no-console
  try { appendFileSync(join(pasta, 'agente.log'), linha + '\n') } catch { /* sem log em disco, segue */ }
}

const adaptador = await import(`./adaptadores/${config.adaptador}.mjs`)
await adaptador.iniciar?.(config[config.adaptador] ?? {}, registrar)

// Uma cobrança por vez: o pinpad só atende um cartão.
let emAndamento = null

const permitida = (origem) =>
  !origem || config.origens.includes(origem) || /^https:\/\/pastelanches[a-z0-9-]*\.vercel\.app$/.test(origem) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origem)

function responder(res, origem, status, corpo) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': origem || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    // Chrome pede esta permissão quando um site da internet chama um endereço local.
    'Access-Control-Allow-Private-Network': 'true',
    Vary: 'Origin'
  })
  res.end(JSON.stringify(corpo))
}

async function lerCorpo(req) {
  let texto = ''
  for await (const parte of req) {
    texto += parte
    if (texto.length > 10_000) throw new Error('pedido grande demais')
  }
  return texto ? JSON.parse(texto) : {}
}

const servidor = createServer(async (req, res) => {
  const origem = req.headers.origin
  if (!permitida(origem)) return responder(res, '', 403, { erro: 'origem não autorizada' })
  if (req.method === 'OPTIONS') return responder(res, origem, 204, {})

  try {
    if (req.method === 'GET' && req.url === '/status') {
      const estado = await adaptador.status()
      return responder(res, origem, 200, { ...estado, adaptador: config.adaptador, ocupado: Boolean(emAndamento) })
    }

    if (req.method === 'POST' && req.url === '/pagar') {
      const { valor, tipo, referencia } = await lerCorpo(req)
      if (!(valor > 0) || !['credito', 'debito'].includes(tipo)) return responder(res, origem, 400, { erro: 'valor ou tipo inválido' })
      if (emAndamento) return responder(res, origem, 409, { erro: 'A maquininha está ocupada com outro pagamento.' })
      registrar('pagar', tipo, valor.toFixed(2), referencia ?? '')
      emAndamento = adaptador.pagar({ valor: Math.round(valor * 100) / 100, tipo, referencia })
      try {
        const r = await emAndamento
        registrar('resultado', r.aprovado ? 'APROVADO' : 'NEGADO', r.nsu ?? '', r.mensagem ?? '')
        return responder(res, origem, 200, { tipo, ...r })
      } finally {
        emAndamento = null
      }
    }

    if (req.method === 'POST' && req.url === '/cancelar') {
      const dados = await lerCorpo(req)
      registrar('cancelar', dados.nsu ?? '')
      return responder(res, origem, 200, await adaptador.cancelar(dados))
    }

    if (req.method === 'POST' && req.url === '/abortar') {
      registrar('abortar')
      await adaptador.abortar?.()
      return responder(res, origem, 200, { ok: true })
    }

    return responder(res, origem, 404, { erro: 'rota desconhecida' })
  } catch (e) {
    registrar('erro', e.message)
    return responder(res, origem, 500, { erro: e.message })
  }
})

// Só no próprio totem: ninguém da rede consegue chamar o agente.
servidor.listen(config.porta, '127.0.0.1', () => registrar(`agente TEF no ar em http://127.0.0.1:${config.porta} (adaptador: ${config.adaptador})`))
