import { useEffect, useState } from 'react'
import { LOJA, completarPreparo, pagamentoDe, preparoDe } from '../../lib/config.js'
import { buscarPedido, carregarCatalogo } from '../../lib/db.js'
import { brl, nomeItem, quando, senhaDe, tituloPedido } from '../../lib/formato.js'
import '../../styles/cupom.css'

// Cupom de 80mm. Dentro do painel, roda num iframe escondido e imprime sozinho.
// Aberto direto no navegador, mostra o botão.
const embutido = window.self !== window.top

// Itens em blocos pelo jeito de fazer (congelado, assado, frito, salgado individual), para a
// equipe separar a produção. O que não tem tipo (bebida, lanche) fica no fim, em "Outros".
const ORDEM = ['Congelado', 'Assado', 'Frito', 'Salgado individual']

function blocos(itens) {
  const grupos = new Map()
  itens.forEach((it) => {
    const nome = preparoDe(it)?.nome ?? 'Outros'
    grupos.set(nome, [...(grupos.get(nome) ?? []), it])
  })
  const pos = (n) => (ORDEM.includes(n) ? ORDEM.indexOf(n) : ORDEM.length)
  return [...grupos].sort(([a], [b]) => pos(a) - pos(b))
}

export default function Cupom({ codigo, cozinha = false }) {
  const [pedido, setPedido] = useState(undefined)
  const [erro, setErro] = useState('')

  useEffect(() => {
    // O catálogo só completa o preparo de pedido antigo; se falhar, imprime assim mesmo.
    Promise.all([buscarPedido(codigo), carregarCatalogo().catch(() => null)])
      .then(([p, catalogo]) => setPedido(p && completarPreparo(p, catalogo)))
      .catch((e) => setErro(e.message))
  }, [codigo])

  useEffect(() => {
    if (pedido && embutido) {
      const t = setTimeout(() => window.print(), 150)
      return () => clearTimeout(t)
    }
  }, [pedido])

  if (erro) return <p className="cupom-aviso">{erro}</p>
  if (pedido === undefined) return <p className="cupom-aviso">Carregando…</p>
  if (!pedido) return <p className="cupom-aviso">Pedido {codigo} não encontrado. Entre no painel e tente de novo.</p>

  const p = pedido
  return (
    <>
      {!embutido && (
        <div className="cupom-acoes">
          <button type="button" onClick={() => window.print()}>Imprimir</button>
          <a href="#/painel">Voltar ao painel</a>
        </div>
      )}
      <article className="cupom">
        <header>
          <b>{LOJA.nome}</b>
          <span>WhatsApp {LOJA.whatsappExibicao}</span>
        </header>
        <p className="cupom-senha">SENHA {senhaDe(p)}</p>
        <p className="cupom-tipo">{cozinha ? 'PREPARO · ' : ''}{tituloPedido(p).toUpperCase()}</p>
        <p>{p.codigo} · {quando(p.criado_em)}</p>
        <hr />
        <p><b>{p.cliente.nome}</b>{!cozinha && p.cliente.telefone && <><br />{p.cliente.telefone}</>}</p>
        {!cozinha && p.entrega && (
          <p>
            {p.entrega.endereco}<br />
            {p.entrega.bairro}
          </p>
        )}
        {!cozinha && pagamentoDe(p) && (
          <p className="cupom-pagamento">{p.pago ? 'PAGO' : 'PAGAMENTO'}: {pagamentoDe(p).toUpperCase()}{p.entrega?.troco && ` · TROCO P/ ${p.entrega.troco}`}</p>
        )}
        {p.retirada_em && <p><b>{p.entrega ? 'ENTREGA' : 'RETIRADA'} {quando(p.retirada_em).toUpperCase()}</b></p>}
        <hr />
        {blocos(p.itens).map(([grupo, itens], g, todos) => (
          <section key={grupo}>
            {(todos.length > 1 || grupo !== 'Outros') && <p className="cupom-grupo">{grupo.toUpperCase()}</p>}
            <ul>
              {itens.map((it, i) => (
                <li key={i}>
                  <span><b>{it.qtd}x</b> {nomeItem(it)}{preparoDe(it) && <b> ({preparoDe(it).nome.toUpperCase()})</b>}</span>
                  {!cozinha && <span>{brl(it.preco * it.qtd)}</span>}
                  {it.obs && <em>» {it.obs}</em>}
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!cozinha && (
          <>
            <hr />
            {p.totais.taxa > 0 && <p className="cupom-linha"><span>Entrega</span><span>{brl(p.totais.taxa)}</span></p>}
            <p className="cupom-linha cupom-total"><span>TOTAL</span><span>{brl(p.totais.total)}</span></p>
          </>
        )}
        {p.observacoes && <><hr /><p><b>OBS:</b> {p.observacoes}</p></>}
      </article>
    </>
  )
}
