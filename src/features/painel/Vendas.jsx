import { useEffect, useMemo, useState } from 'react'
import { Carregando, Erro } from '../../components/Estado.jsx'
import { TIPO, brl, nomeComTipo } from '../../lib/formato.js'
import { pagamentoDe, preparoDe, valePedido } from '../../lib/config.js'
import { listarVendas } from '../../lib/db.js'
import { diaDe, horaDe, rotuloDia, somarDias } from '../../lib/tempo.js'

// Painel de vendas do gerente. Conta só o que passou pelo site: venda feita direto
// no balcão, sem pedido no sistema, fica de fora.

const PERIODOS = [
  ['hoje', 'Hoje'],
  ['ontem', 'Ontem'],
  ['7dias', '7 dias'],
  ['mes', 'Este mês'],
  ['mesPassado', 'Mês passado'],
  ['outro', 'Outro período']
]

const inicioDoMes = (dia) => `${dia.slice(0, 8)}01`
const diasEntre = (de, ate) => Math.round((new Date(`${ate}T12:00`) - new Date(`${de}T12:00`)) / 86400000) + 1
const dataBr = (dia) => dia.split('-').reverse().join('/')

function intervalo(periodo, outro) {
  const hoje = diaDe()
  if (periodo === 'ontem') return [somarDias(hoje, -1), somarDias(hoje, -1)]
  if (periodo === '7dias') return [somarDias(hoje, -6), hoje]
  if (periodo === 'mes') return [inicioDoMes(hoje), hoje]
  if (periodo === 'mesPassado') {
    const fim = somarDias(inicioDoMes(hoje), -1)
    return [inicioDoMes(fim), fim]
  }
  if (periodo === 'outro') return [outro.de, outro.ate]
  return [hoje, hoje]
}

// Período anterior de mesmo tamanho, para comparar ("contra os 7 dias antes").
function anterior(de, ate, periodo) {
  if (periodo === 'mes' || periodo === 'mesPassado') {
    const fimAnterior = somarDias(de, -1)
    const ini = inicioDoMes(fimAnterior)
    return [ini, somarDias(ini, Math.min(diasEntre(de, ate), diasEntre(ini, fimAnterior)) - 1)]
  }
  const n = diasEntre(de, ate)
  return [somarDias(de, -n), somarDias(de, -1)]
}

function resumir(pedidos) {
  const validos = pedidos.filter(valePedido)
  const total = validos.reduce((s, p) => s + Number(p.totais.total), 0)
  const taxas = validos.reduce((s, p) => s + Number(p.totais.taxa || 0), 0)
  const contar = (chave, valor = () => 1) => validos.reduce((m, p) => {
    const k = chave(p)
    if (k) m[k] = (m[k] ?? 0) + valor(p)
    return m
  }, {})
  const itens = {}
  validos.forEach((p) => p.itens.forEach((it) => {
    const base = nomeComTipo({ ...it, nome: it.nome.replace(/^\d+\s/, '') })
    const nome = preparoDe(it)?.classe === 'congelado' ? `${base} (congelado)` : base
    itens[nome] ??= { qtd: 0, valor: 0 }
    itens[nome].qtd += it.qtd
    itens[nome].valor += it.preco * it.qtd
  }))
  return {
    total,
    taxas,
    pedidos: validos.length,
    ticket: validos.length ? total / validos.length : 0,
    recusados: pedidos.filter((p) => !valePedido(p)),
    porTipo: Object.keys(TIPO).map((t) => {
      const lista = validos.filter((p) => p.tipo === t)
      return { tipo: t, qtd: lista.length, total: lista.reduce((s, p) => s + Number(p.totais.total), 0) }
    }),
    porHora: contar((p) => horaDe(p.criado_em).slice(0, 2)),
    porDia: contar((p) => diaDe(new Date(p.criado_em)), (p) => Number(p.totais.total)),
    pagamento: contar(pagamentoDe),
    bairros: contar((p) => p.entrega?.bairro),
    itens: Object.entries(itens).sort((a, b) => b[1].qtd - a[1].qtd)
  }
}

function Variacao({ atual, antes }) {
  if (!antes) return <small className="variacao">sem venda no período anterior</small>
  const v = ((atual - antes) / antes) * 100
  return (
    <small className={`variacao ${v >= 0 ? 'sobe' : 'desce'}`}>
      {v >= 0 ? '+' : ''}{v.toFixed(0)}% contra o período anterior
    </small>
  )
}

// Barras horizontais simples: rótulo, barra proporcional e valor escrito.
function Barras({ linhas, formatar = (v) => v, rotulo }) {
  const maior = Math.max(1, ...linhas.map(([, v]) => v))
  if (!linhas.length) return <p className="dica">Nada no período.</p>
  return (
    <ul className="barras" aria-label={rotulo}>
      {linhas.map(([nome, valor]) => (
        <li key={nome}>
          <span className="barras-nome">{nome}</span>
          <span className="barras-trilho"><span style={{ width: `${(valor / maior) * 100}%` }} /></span>
          <span className="barras-valor">{formatar(valor)}</span>
        </li>
      ))}
    </ul>
  )
}

export default function Vendas() {
  const [periodo, setPeriodo] = useState('hoje')
  const [outro, setOutro] = useState(() => ({ de: inicioDoMes(diaDe()), ate: diaDe() }))
  const [estado, setEstado] = useState({ atual: null, antes: null, erro: '' })

  const [de, ate] = intervalo(periodo, outro)
  const [deAntes, ateAntes] = anterior(de, ate, periodo)
  const umDia = de === ate

  useEffect(() => {
    let vivo = true
    setEstado({ atual: null, antes: null, erro: '' })
    Promise.all([listarVendas(de, ate), listarVendas(deAntes, ateAntes)])
      .then(([atual, antes]) => vivo && setEstado({ atual, antes, erro: '' }))
      .catch((e) => vivo && setEstado({ atual: null, antes: null, erro: e.message }))
    return () => { vivo = false }
  }, [de, ate, deAntes, ateAntes])

  const r = useMemo(() => estado.atual && resumir(estado.atual), [estado.atual])
  const a = useMemo(() => estado.antes && resumir(estado.antes), [estado.antes])

  return (
    <section className="vendas" aria-label="Vendas">
      <div className="barra-ferramentas">
        <div className="opcoes" role="group" aria-label="Período">
          {PERIODOS.map(([id, nome]) => <button key={id} type="button" aria-pressed={periodo === id} onClick={() => setPeriodo(id)}>{nome}</button>)}
        </div>
        {periodo === 'outro' && (
          <span className="faixa-horario">
            <input type="date" value={outro.de} max={outro.ate} onChange={(e) => setOutro({ ...outro, de: e.target.value })} aria-label="De" />
            até
            <input type="date" value={outro.ate} min={outro.de} max={diaDe()} onChange={(e) => setOutro({ ...outro, ate: e.target.value })} aria-label="Até" />
          </span>
        )}
      </div>
      <p className="dica">
        {umDia ? dataBr(de) : `${dataBr(de)} a ${dataBr(ate)}`} · vendas feitas pelo site (mesa, retirada, delivery e encomendas).
        Pedidos recusados e cancelados não entram no total. Venda direta no caixa, sem pedido no sistema, não aparece aqui.
      </p>

      {estado.erro && <Erro texto={estado.erro} />}
      {!estado.erro && !r && <Carregando texto="Somando as vendas…" />}
      {r && (
        <>
          <div className="numeros">
            <div><small>Total vendido</small><b>{brl(r.total)}</b><Variacao atual={r.total} antes={a?.total} /></div>
            <div><small>Pedidos</small><b>{r.pedidos}</b><Variacao atual={r.pedidos} antes={a?.pedidos} /></div>
            <div><small>Ticket médio</small><b>{brl(r.ticket)}</b><small className="variacao">por pedido</small></div>
            <div><small>Taxas de entrega</small><b>{brl(r.taxas)}</b><small className="variacao">já dentro do total</small></div>
          </div>

          <div className="vendas-grade">
            <section className="painel-bloco">
              <h2>Por tipo de pedido</h2>
              <table className="tabela-vendas">
                <tbody>
                  {r.porTipo.map((t) => (
                    <tr key={t.tipo}><td>{TIPO[t.tipo]}</td><td>{t.qtd}</td><td>{brl(t.total)}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="painel-bloco">
              <h2>{umDia ? 'Pedidos por horário' : 'Vendas por dia'}</h2>
              {umDia
                ? <Barras rotulo="Pedidos por horário" linhas={Object.entries(r.porHora).sort().map(([h, v]) => [`${h}h`, v])} />
                : <Barras rotulo="Vendas por dia" formatar={brl}
                    linhas={Array.from({ length: diasEntre(de, ate) }, (_, i) => somarDias(de, i)).map((d) => {
                      const { semana, data } = rotuloDia(d)
                      return [`${semana} ${data}`, r.porDia[d] ?? 0]
                    })} />}
            </section>

            <section className="painel-bloco">
              <h2>Mais vendidos</h2>
              <Barras rotulo="Mais vendidos" linhas={r.itens.slice(0, 10).map(([nome, v]) => [nome, v.qtd])} formatar={(v) => `${v} un`} />
            </section>

            <section className="painel-bloco">
              <h2>Menos vendidos</h2>
              <p className="dica">Entre os que venderam pelo menos uma vez no período.</p>
              <Barras rotulo="Menos vendidos" linhas={r.itens.slice(10).slice(-5).reverse().map(([nome, v]) => [nome, v.qtd])} formatar={(v) => `${v} un`} />
            </section>

            <section className="painel-bloco">
              <h2>Bairros do delivery</h2>
              <Barras rotulo="Bairros" linhas={Object.entries(r.bairros).sort((x, y) => y[1] - x[1]).slice(0, 10)} formatar={(v) => `${v} ${v === 1 ? 'pedido' : 'pedidos'}`} />
            </section>

            <section className="painel-bloco">
              <h2>Formas de pagamento</h2>
              <Barras rotulo="Formas de pagamento" linhas={Object.entries(r.pagamento).sort((x, y) => y[1] - x[1])} formatar={(v) => `${v} ${v === 1 ? 'pedido' : 'pedidos'}`} />
              <p className="dica">É a forma que o cliente escolheu ao pedir.</p>
            </section>

            <section className="painel-bloco">
              <h2>Recusados e cancelados</h2>
              {r.recusados.length ? (
                <ul className="lista-simples">
                  {r.recusados.map((p, i) => (
                    <li key={i}><span>{TIPO[p.tipo]} · {brl(p.totais.total)}</span><small>{p.status === 'cancelado' ? 'Cancelado' : 'Recusado'}: {p.motivo_recusa}</small></li>
                  ))}
                </ul>
              ) : <p className="dica">Nenhum pedido recusado ou cancelado.</p>}
            </section>
          </div>
        </>
      )}
    </section>
  )
}
