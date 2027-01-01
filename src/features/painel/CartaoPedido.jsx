import { useState } from 'react'
import { ENCERRADOS, LOJA, MOTIVOS_CANCELAMENTO, MOTIVOS_RECUSA, etapasDe, pagamentoDe, preparoDe, temEntrega } from '../../lib/config.js'
import { brl, senhaDe, mensagemCliente, mensagemMotoboy, linkMapa, nomeItem, notaPedido, quando, tituloPedido } from '../../lib/formato.js'
import { horaDe } from '../../lib/tempo.js'
import { abrirWhatsApp, compartilharWhatsApp } from '../../lib/whatsapp.js'
import { imprimirPedido } from '../../lib/impressao.js'

const PROXIMO = {
  mesa: { novo: ['preparo', 'Mandar para produção'], preparo: ['pronto', 'Está pronto'], pronto: ['finalizado', 'Retirado'] },
  retirada: { novo: ['preparo', 'Mandar para produção'], preparo: ['pronto', 'Está pronto'], pronto: ['finalizado', 'Retirado'] },
  delivery: { novo: ['preparo', 'Mandar para produção'], preparo: ['pronto', 'Saiu para entrega'], pronto: ['finalizado', 'Entregue'] },
  encomenda: { novo: ['aceito', 'Confirmar'], aceito: ['preparo', 'Em produção'], preparo: ['pronto', 'Está pronta'], pronto: ['finalizado', 'Retirada'] }
}

// A cozinha só faz andar o preparo. Saída para entrega, retirada e conversa com o cliente
// ficam com o delivery e o balcão.
const PROXIMO_COZINHA = {
  mesa: { novo: ['preparo', 'Começar'], preparo: ['pronto', 'Está pronto'] },
  retirada: { novo: ['preparo', 'Começar'], preparo: ['pronto', 'Está pronto'] },
  delivery: { novo: ['preparo', 'Começar'] },
  encomenda: { aceito: ['preparo', 'Começar produção'], preparo: ['pronto', 'Está pronta'] }
}

const rotuloStatus = (p) =>
  ({ recusado: 'Recusado', cancelado: 'Cancelado' })[p.status] ?? etapasDe(p).find(([s]) => s === p.status)?.[1] ?? p.status

// Resumo do que a produção tem pela frente: "Frito 30 · Congelado 2".
function resumoPreparo(itens) {
  const soma = new Map()
  itens.forEach((it) => {
    const tipo = preparoDe(it)
    if (!tipo) return
    const atual = soma.get(tipo.nome) ?? { ...tipo, qtd: 0 }
    soma.set(tipo.nome, { ...atual, qtd: atual.qtd + it.qtd })
  })
  return [...soma.values()]
}

// Itens agrupados pelo jeito de fazer, para a equipe separar a produção.
const ORDEM = ['congelado', 'assado', 'frito', 'individual']
const posicao = (it) => {
  const i = ORDEM.indexOf(preparoDe(it)?.classe)
  return i < 0 ? ORDEM.length : i
}

// Motoboy: com a lista cadastrada no painel, escolhe quem leva; sem lista, o WhatsApp pergunta.
function Motoboy({ pedido, motoboys }) {
  const [aberto, setAberto] = useState(false)
  if (!motoboys.length) {
    return <button type="button" className="botao botao-secundario" onClick={() => compartilharWhatsApp(mensagemMotoboy(pedido))}>Motoboy</button>
  }
  return (
    <span className="menu-motoboy">
      <button type="button" className="botao botao-secundario" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>Motoboy</button>
      {aberto && (
        <span className="menu-motoboy-lista" role="menu">
          {motoboys.map((m) => (
            <button key={m.telefone} type="button" role="menuitem" onClick={() => { setAberto(false); abrirWhatsApp(m.telefone, mensagemMotoboy(pedido)) }}>
              {m.nome}
            </button>
          ))}
        </span>
      )}
    </span>
  )
}

export default function CartaoPedido({ pedido: p, aoAtualizar, cozinha = false, motoboys = [] }) {
  // "recusar" antes de começar, "cancelar" depois; os dois pedem o motivo.
  const [encerrando, setEncerrando] = useState(null)
  const [motivo, setMotivo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  let proximo = (cozinha ? PROXIMO_COZINHA : PROXIMO)[p.tipo][p.status]
  if (!cozinha && p.tipo === 'encomenda' && temEntrega(p)) {
    proximo = { preparo: ['pronto', 'Saiu para entrega'], pronto: ['finalizado', 'Entregue'] }[p.status] ?? proximo
  }
  const encerrado = ENCERRADOS.includes(p.status)
  const podeRecusar = p.status === 'novo' || p.status === 'aceito'
  const motivos = encerrando === 'recusado' ? MOTIVOS_RECUSA : MOTIVOS_CANCELAMENTO
  const resumo = resumoPreparo(p.itens)
  const itens = [...p.itens].sort((a, b) => posicao(a) - posicao(b))
  const pagamento = pagamentoDe(p)

  function abrirEncerramento(status) {
    setEncerrando(status)
    setMotivo((status === 'recusado' ? MOTIVOS_RECUSA : MOTIVOS_CANCELAMENTO)[0])
  }

  async function mudar(campos) {
    setOcupado(true)
    setErro('')
    try {
      await aoAtualizar(p.id, campos)
      setEncerrando(null)
    } catch (e) {
      setErro(e.message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <article className={`cartao-pedido status-${p.status}`} aria-label={`Senha ${senhaDe(p)}`}>
      <header>
        <span className="senha-mini">{senhaDe(p)}</span>
        <div className="cartao-pedido-titulo">
          <b>{tituloPedido(p)}{p.cliente.nome !== 'Totem' && ` · ${p.cliente.nome}`}</b>
          <small>
            {p.retirada_em ? `${p.entrega ? 'Entrega' : 'Retirada'} ${quando(p.retirada_em)}` : `Pedido às ${horaDe(p.criado_em)}`} · {p.codigo}
          </small>
        </div>
        <span className="etiqueta-status">{rotuloStatus(p)}</span>
      </header>

      {resumo.length > 0 && (
        <p className="resumo-preparo">
          {resumo.map((r) => <span key={r.nome} className={`selo-preparo ${r.classe}`}>{r.nome} · {r.qtd}</span>)}
        </p>
      )}

      <ul className="cartao-pedido-itens">
        {itens.map((it, i) => (
          <li key={i}>
            <b>{it.qtd}x</b> {nomeItem(it)}
            {preparoDe(it) && <span className={`tipo-preparo ${preparoDe(it).classe}`}> ({preparoDe(it).nome})</span>}
            {it.obs && <em>obs: {it.obs}</em>}
          </li>
        ))}
      </ul>

      {!cozinha && (p.entrega || p.cliente.telefone) && (
        <p className="cartao-pedido-entrega">
          {p.cliente.telefone && <span>WhatsApp: <b>{p.cliente.telefone}</b></span>}
          {p.entrega
            ? <span>Entregar em: <a href={linkMapa(p.entrega)} target="_blank" rel="noreferrer">{p.entrega.endereco}, {p.entrega.bairro}</a></span>
            : p.tipo === 'encomenda' && <span>Cliente retira na loja</span>}
        </p>
      )}
      {!cozinha && pagamento && (
        <div className="cartao-pedido-pagamento">
          <span>
            Pagamento: <b>{pagamento}</b>{p.entrega?.troco && `, troco para ${p.entrega.troco}`}
            {p.pagamento_detalhe?.via === 'tef' && <small> · {p.pagamento_detalhe.tipo === 'debito' ? 'débito' : 'crédito'} {p.pagamento_detalhe.bandeira} · NSU {p.pagamento_detalhe.nsu}</small>}
          </span>
          {p.pago
            ? <span className="selo-pago">Pago</span>
            : !encerrado && <button type="button" className="botao-texto" disabled={ocupado} onClick={() => mudar({ pago: true })}>Marcar como pago</button>}
        </div>
      )}
      {p.observacoes && <p className="cartao-pedido-obs">Obs.: {p.observacoes}</p>}
      {p.motivo_recusa && <p className="cartao-pedido-obs">{rotuloStatus(p)}: {p.motivo_recusa}</p>}

      {!cozinha && (
        <p className="cartao-pedido-total">
          <span>Total</span>
          <b>{brl(p.totais.total)}</b>
        </p>
      )}

      {encerrando ? (
        <div className="cartao-pedido-recusa">
          {p.pago && <p className="erro-campo">Este pedido já foi pago. {encerrando === 'recusado' ? 'Recusar' : 'Cancelar'} aqui não devolve o dinheiro: faça o estorno {p.pagamento_detalhe ? 'na Stone' : 'para o cliente'}.</p>}
          <label>
            {encerrando === 'recusado' ? 'Motivo da recusa' : 'Motivo do cancelamento'}
            <select value={motivo} onChange={(e) => setMotivo(e.target.value)}>
              {motivos.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <div className="linha-botoes">
            <button type="button" className="botao botao-secundario" onClick={() => setEncerrando(null)}>Voltar</button>
            <button type="button" className="botao botao-perigo" disabled={ocupado} onClick={() => mudar({ status: encerrando, motivo_recusa: motivo })}>
              {encerrando === 'recusado' ? 'Recusar pedido' : 'Cancelar pedido'}
            </button>
          </div>
        </div>
      ) : (
        <div className="linha-botoes">
          {proximo && (
            <button type="button" className="botao" disabled={ocupado} onClick={() => mudar({ status: proximo[0] })}>
              {proximo[1]}
            </button>
          )}
          <button type="button" className="botao botao-secundario" onClick={() => imprimirPedido(p.codigo, { cozinha })}>Imprimir</button>
          {!cozinha && <>
          <button type="button" className="botao botao-secundario" onClick={() => abrirWhatsApp(LOJA.whatsapp, notaPedido(p))}>
            WhatsApp da loja
          </button>
          {p.entrega && !encerrado && (
            <Motoboy pedido={p} motoboys={motoboys} />
          )}
          {p.cliente.telefone && p.status !== 'finalizado' && (
            <button type="button" className="botao botao-secundario" onClick={() => abrirWhatsApp(p.cliente.telefone, mensagemCliente(p))}>
              Avisar cliente
            </button>
          )}
          {podeRecusar && (
            <button type="button" className="botao-texto" onClick={() => abrirEncerramento('recusado')}>Recusar</button>
          )}
          {!podeRecusar && !encerrado && (
            <button type="button" className="botao-texto" onClick={() => abrirEncerramento('cancelado')}>Cancelar pedido</button>
          )}
          </>}
        </div>
      )}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
    </article>
  )
}
