import { useState } from 'react'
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
const estaAberta = (p) => !ENCERRADOS.includes(p.status)
const nomeDoDia = (dia) => `${dia === diaDe() ? 'Hoje' : SEMANA[diaDaSemana(dia)]} ${rotuloDia(dia).data}`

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

  // Um dia de cada vez, para não misturar. Abre em hoje; sem nada marcado para hoje,
  // abre no próximo dia que tem encomenda em aberto.
  const [escolhido, setEscolhido] = useState(() => {
    const proxima = marcadas.some((p) => diaDaRetirada(p) === hoje) ? null : marcadas.find(estaAberta)
    return proxima ? diaDaRetirada(proxima) : hoje
  })
  const dias = [...new Set([hoje, ...marcadas.map(diaDaRetirada)])]
  const dia = dias.includes(escolhido) ? escolhido : hoje

  const doDia = marcadas.filter((p) => diaDaRetirada(p) === dia)
  const abertas = doDia.filter(estaAberta)
  const encerradas = doDia.filter((p) => !estaAberta(p))
  const faturado = encerradas.filter((p) => p.status === 'finalizado').reduce((s, p) => s + p.totais.total, 0)
  const resumo = producao(abertas)

  const cartao = (p) => <CartaoPedido key={p.id} pedido={p} aoAtualizar={aoAtualizar} cozinha={cozinha} motoboys={motoboys} />

  return (
    <section className="encomendas" aria-label="Encomendas">
      <nav className="encomendas-datas" aria-label="Dia da retirada">
        {dias.map((d) => {
          const lista = marcadas.filter((p) => diaDaRetirada(p) === d)
          const emAberto = lista.filter(estaAberta).length
          const novas = lista.filter((p) => p.status === 'novo').length
          return (
            <button key={d} type="button" aria-pressed={d === dia} onClick={() => setEscolhido(d)}>
              <b>{nomeDoDia(d)}</b>
              <small>
                {emAberto ? `${emAberto} em aberto` : lista.length ? 'tudo encerrado' : 'nenhuma'}
                {novas > 0 && <em>{novas} {novas === 1 ? 'nova' : 'novas'}</em>}
              </small>
            </button>
          )
        })}
      </nav>

      <div className="fila fila-encomendas">
        {COLUNAS.map(([status, titulo]) => {
          const lista = abertas.filter((p) => p.status === status)
          return (
            <section key={status} className="fila-coluna" aria-label={titulo}>
              <h2>{titulo} <span>{lista.length}</span></h2>
              {lista.length
                ? lista.map(cartao)
                : <Vazio texto={status === 'novo' ? 'Nenhuma esperando confirmação neste dia.' : 'Nada aqui agora.'} />}
            </section>
          )
        })}
      </div>

      {/* Daqui para baixo tudo vem fechado: o que aparece na tela são os pedidos atuais. */}
      {resumo.length > 0 && (
        <details className="encomendas-producao">
          <summary>Produção do dia</summary>
          <div className="producao">
            <ul>
              {resumo.map(([nome, vezes]) => (
                <li key={nome}><b>{vezes * 25}</b> {nome}</li>
              ))}
            </ul>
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
