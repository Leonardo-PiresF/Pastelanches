import { useEffect, useRef, useState } from 'react'
import Pix from './Pix.jsx'
import { Carregando, Erro } from '../../components/Estado.jsx'
import { ENCERRADOS, LOJA, etapasDe, temEntrega, valePedido } from '../../lib/config.js'
import { brl, nomeItem, quando, senhaDe, tituloPedido } from '../../lib/formato.js'
import { statusPedido } from '../../lib/db.js'
import '../../styles/vitrine.css'


// Aviso quando o status muda: toque curto e vibração. Só funciona com a página aberta,
// e o navegador libera o som depois que a pessoa toca na tela pelo menos uma vez.
function avisar() {
  try {
    navigator.vibrate?.([200, 100, 200])
    const ctx = new AudioContext()
    ;[0, 0.22].forEach((t) => {
      const osc = ctx.createOscillator()
      const vol = ctx.createGain()
      osc.frequency.value = 988
      vol.gain.setValueAtTime(0.3, ctx.currentTime + t)
      vol.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.18)
      osc.connect(vol).connect(ctx.destination)
      osc.start(ctx.currentTime + t)
      osc.stop(ctx.currentTime + t + 0.18)
    })
  } catch {
    // sem som: a tela continua mostrando o andamento
  }
}

function instrucao(p) {
  if (p.status === 'recusado') return `A loja não conseguiu atender: ${p.motivo_recusa}. Se você já pagou, fale com a loja para receber de volta.`
  if (p.status === 'cancelado') return `Pedido cancelado: ${p.motivo_recusa}. Qualquer dúvida, chame a loja no WhatsApp.`
  if (p.tipo === 'encomenda') {
    const entrega = temEntrega(p)
    if (p.status === 'novo') return `A loja vai confirmar sua encomenda pelo WhatsApp. O pagamento é na ${entrega ? 'entrega' : 'retirada'}, ou por Pix aqui embaixo.`
    if (entrega) return p.status === 'pronto' ? 'Sua encomenda saiu para entrega.' : `Entrega ${quando(p.retirada_em)}. Pague na entrega ou por Pix.`
    return `Retirada ${quando(p.retirada_em)}, em ${LOJA.endereco}. Pague na retirada ou por Pix.`
  }
  if (p.tipo === 'delivery') return p.status === 'pronto'
    ? 'O motoboy está a caminho. Pague na entrega.'
    : 'Avisamos aqui quando sair para entrega. Pague na entrega.'
  return p.status === 'pronto'
    ? 'Pode buscar no balcão. Pague no caixa mostrando esta senha.'
    : 'Pague no caixa mostrando esta senha. Chamamos quando estiver pronto.'
}

export default function Senha({ codigo }) {
  const [pedido, setPedido] = useState(undefined)
  const [erro, setErro] = useState('')
  const statusAnterior = useRef(null)

  useEffect(() => {
    if (!pedido) return
    if (statusAnterior.current && statusAnterior.current !== pedido.status) avisar()
    statusAnterior.current = pedido.status
  }, [pedido])

  useEffect(() => {
    let vivo = true
    let timer
    async function consultar() {
      try {
        const p = await statusPedido(codigo)
        if (!vivo) return
        setPedido(p)
        setErro('')
        if (p && !ENCERRADOS.includes(p.status)) timer = setTimeout(consultar, 6000)
      } catch (e) {
        if (!vivo) return
        setErro(e.message)
        timer = setTimeout(consultar, 10000)
      }
    }
    consultar()
    return () => {
      vivo = false
      clearTimeout(timer)
    }
  }, [codigo])

  if (pedido === undefined && erro) return <Erro texto={erro} />
  if (pedido === undefined) return <Carregando texto="Buscando seu pedido…" />
  if (!pedido) return <Erro texto={`Não encontramos o pedido ${codigo}.`} />

  const p = pedido
  const etapas = etapasDe(p)
  const posicao = etapas.findIndex(([s]) => s === p.status)
  const avaliar = LOJA.linkAvaliacao && (p.status === 'pronto' || p.status === 'finalizado')

  return (
    <main className="senha-tela">
      <a href="#/" className="voltar">Voltar ao cardápio</a>

      <section className={`senha-card ${valePedido(p) ? '' : 'recusado'}`} aria-live="polite">
        <span className="rotulo">{tituloPedido(p)} · Sua senha</span>
        <b className="senha-numero">{senhaDe(p)}</b>
        <p>{instrucao(p)}</p>
        {valePedido(p) && (
          <ol className="andamento" aria-label="Andamento">
            {etapas.map(([s, nome], i) => (
              <li key={s} className={i <= posicao ? 'feito' : ''} aria-current={i === posicao ? 'step' : undefined}>{nome}</li>
            ))}
          </ol>
        )}
      </section>

      {!ENCERRADOS.includes(p.status) && (
        <p className="aviso-aberta">Deixe esta página aberta: ela toca e vibra quando o pedido mudar de etapa.</p>
      )}
      {erro && <p className="aviso-conexao" role="status">Sem conexão. Tentando atualizar…</p>}

      <section className="senha-itens" aria-label="Itens do pedido">
        <ul>
          {p.itens.map((it, i) => (
            <li key={i}>
              <span><b>{it.qtd}x</b> {nomeItem(it)}</span>
              <span className="preco">{brl(it.preco * it.qtd)}</span>
            </li>
          ))}
        </ul>
        {p.totais.taxa > 0 && <p className="linha-total"><span>Entrega</span><span>{brl(p.totais.taxa)}</span></p>}
        <p className="linha-total total"><span>Total</span><b>{brl(p.totais.total)}</b></p>
      </section>

      {!ENCERRADOS.includes(p.status) && (p.pagamento ?? 'Pix') === 'Pix' && <Pix pedido={p} codigo={codigo} />}

      {avaliar && (
        <a className="botao botao-largo avaliar" href={LOJA.linkAvaliacao} target="_blank" rel="noopener noreferrer">
          Gostou? Avalie a gente no Google
        </a>
      )}
      <p className="dica centro">Código do pedido {codigo}. Dúvidas: WhatsApp {LOJA.whatsappExibicao}</p>
    </main>
  )
}
