import { useState } from 'react'
import { LOJA, MOTIVOS_RECUSA, etapasDe, temEntrega } from '../../lib/config.js'
import { brl, senhaDe, mensagemCliente, mensagemMotoboy, nomeItem, notaPedido, quando, tituloPedido } from '../../lib/formato.js'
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
  p.status === 'recusado' ? 'Recusado' : etapasDe(p).find(([s]) => s === p.status)?.[1] ?? p.status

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
  const [recusando, setRecusando] = useState(false)
  const [motivo, setMotivo] = useState(MOTIVOS_RECUSA[0])
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  let proximo = (cozinha ? PROXIMO_COZINHA : PROXIMO)[p.tipo][p.status]
  if (!cozinha && p.tipo === 'encomenda' && temEntrega(p)) {
    proximo = { preparo: ['pronto', 'Saiu para entrega'], pronto: ['finalizado', 'Entregue'] }[p.status] ?? proximo
  }
  const encerrado = p.status === 'finalizado' || p.status === 'recusado'

  async function mudar(campos) {
    setOcupado(true)
    setErro('')
    try {
      await aoAtualizar(p.id, campos)
      setRecusando(false)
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
          <b>{tituloPedido(p)} · {p.cliente.nome}</b>
          <small>
            {p.retirada_em ? `${p.entrega ? 'Entrega' : 'Retirada'} ${quando(p.retirada_em)}` : `Pedido às ${horaDe(p.criado_em)}`} · {p.codigo}
          </small>
        </div>
        <span className="etiqueta-status">{rotuloStatus(p)}</span>
      </header>

      <ul className="cartao-pedido-itens">
        {p.itens.map((it, i) => (
          <li key={i}>
            <b>{it.qtd}x</b> {nomeItem(it)}
            {it.obs && <em>obs: {it.obs}</em>}
          </li>
        ))}
      </ul>

      {!cozinha && p.entrega && (
        <p className="cartao-pedido-entrega">
          {p.entrega.endereco}, {p.entrega.bairro}<br />
          {p.entrega.pagamento}{p.entrega.troco && `, troco para ${p.entrega.troco}`} · {p.cliente.telefone}
        </p>
      )}
      {p.observacoes && <p className="cartao-pedido-obs">Obs.: {p.observacoes}</p>}
      {p.motivo_recusa && <p className="cartao-pedido-obs">Recusado: {p.motivo_recusa}</p>}

      {!cozinha && (
        <p className="cartao-pedido-total">
          <span>Total</span>
          <b>{brl(p.totais.total)}</b>
        </p>
      )}

      {recusando ? (
        <div className="cartao-pedido-recusa">
          <label>
            Motivo
            <select value={motivo} onChange={(e) => setMotivo(e.target.value)}>
              {MOTIVOS_RECUSA.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <div className="linha-botoes">
            <button type="button" className="botao botao-secundario" onClick={() => setRecusando(false)}>Voltar</button>
            <button type="button" className="botao" disabled={ocupado} onClick={() => mudar({ status: 'recusado', motivo_recusa: motivo })}>
              Recusar pedido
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
          {(p.status === 'novo' || p.status === 'aceito') && (
            <button type="button" className="botao-texto" onClick={() => setRecusando(true)}>Recusar</button>
          )}
          </>}
        </div>
      )}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
    </article>
  )
}
