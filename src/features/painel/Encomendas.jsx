import { Fragment } from 'react'
import { ENCERRADOS, valePedido } from '../../lib/config.js'
import CartaoPedido from './CartaoPedido.jsx'
import { Vazio } from '../../components/Estado.jsx'
import { atrasada, diaDaSemana, diaDe, rotuloDia, SEMANA } from '../../lib/tempo.js'
import { brl } from '../../lib/formato.js'

// Mesmas colunas da fila do dia, mais a etapa que só a encomenda tem: a confirmação.
const COLUNAS = [
  ['novo', 'Novas'],
  ['aceito', 'Confirmadas'],
  ['preparo', 'Em produção'],
  ['pronto', 'Prontas e na rua']
]

const diaDaRetirada = (p) => diaDe(new Date(p.retirada_em))

// [[dia, pedidos]], na ordem em que a lista já vem (retirada mais próxima primeiro).
function porDia(lista) {
  const dias = {}
  lista.forEach((p) => { (dias[diaDaRetirada(p)] ??= []).push(p) })
  return Object.entries(dias)
}

function TituloDia({ dia }) {
  return <>{dia === diaDe() ? 'Hoje' : SEMANA[diaDaSemana(dia)]} <span>{rotuloDia(dia).data}</span></>
}

function producao(lista) {
  const total = {}
  lista.filter(valePedido).forEach((p) =>
    p.itens.forEach((it) => {
      // O resumo já soma em unidades: tira o "25" que alguns nomes do cardápio trazem na frente.
      const nome = it.nome.replace(/^25\s+/, '')
      total[nome] = (total[nome] ?? 0) + it.qtd
    }))
  return Object.entries(total).sort((a, b) => b[1] - a[1])
}

export default function Encomendas({ pedidos, aoAtualizar, cozinha = false, motoboys = [] }) {
  const hoje = diaDe()
  const encomendas = pedidos
    .filter((p) => p.tipo === 'encomenda')
    .sort((a, b) => a.retirada_em.localeCompare(b.retirada_em))
  const atrasadas = encomendas.filter((p) => atrasada(p, hoje))
  const marcadas = encomendas.filter((p) => diaDaRetirada(p) >= hoje)
  const abertas = marcadas.filter((p) => !ENCERRADOS.includes(p.status))
  const encerradas = marcadas.filter((p) => ENCERRADOS.includes(p.status))
  const faturado = encerradas.filter((p) => p.status === 'finalizado').reduce((s, p) => s + p.totais.total, 0)

  const cartao = (p) => <CartaoPedido key={p.id} pedido={p} aoAtualizar={aoAtualizar} cozinha={cozinha} motoboys={motoboys} />

  return (
    <section className="encomendas" aria-label="Encomendas">
      <div className="fila fila-encomendas">
        {COLUNAS.map(([status, titulo]) => {
          const lista = abertas.filter((p) => p.status === status)
          return (
            <section key={status} className="fila-coluna" aria-label={titulo}>
              <h2>{titulo} <span>{lista.length}</span></h2>
              {porDia(lista).map(([dia, doDia]) => (
                <Fragment key={dia}>
                  <h3 className="fila-dia"><TituloDia dia={dia} /></h3>
                  {doDia.map(cartao)}
                </Fragment>
              ))}
              {!lista.length && <Vazio texto={status === 'novo' ? 'Nenhuma encomenda esperando confirmação. Quando entrar, toca um aviso.' : 'Nada aqui agora.'} />}
            </section>
          )
        })}
      </div>

      {/* Daqui para baixo tudo vem fechado: o que aparece na tela são os pedidos atuais. */}
      {abertas.length > 0 && (
        <details className="encomendas-producao">
          <summary>Produção por dia</summary>
          <div className="encomendas-producao-lista">
            {porDia(abertas).map(([dia, lista]) => (
              <div key={dia} className="producao">
                <h3><TituloDia dia={dia} /></h3>
                <ul>
                  {producao(lista).map(([nome, vezes]) => (
                    <li key={nome}><b>{vezes * 25}</b> {nome}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      )}

      <details className="encerrados">
        <summary>
          Entregues e encerradas: {encerradas.length}{!cozinha && ` · ${brl(faturado)} entregues`}
        </summary>
        <div className="encerrados-lista">{encerradas.map(cartao)}</div>
      </details>

      {atrasadas.length > 0 && (
        <details className="encerrados atrasadas">
          <summary>Atrasadas: {atrasadas.length}</summary>
          <p className="dica">O dia passou e ninguém marcou como entregue.</p>
          <div className="encerrados-lista">{atrasadas.map(cartao)}</div>
        </details>
      )}
    </section>
  )
}
