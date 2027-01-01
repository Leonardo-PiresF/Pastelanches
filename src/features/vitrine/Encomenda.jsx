import { useEffect, useMemo, useState } from 'react'
import Stepper from '../../components/Stepper.jsx'
import Topo from '../../components/Topo.jsx'
import { Por } from '../../components/Preco.jsx'
import { Carregando, Erro } from '../../components/Estado.jsx'
import { useCatalogo } from '../../hooks/useCatalogo.js'
import { useCarrinho } from '../../hooks/useCarrinho.js'
import { useFeriados } from '../../hooks/useFeriados.js'
import { irPara } from '../../hooks/useRota.js'
import { PAGAMENTOS, arquivo, categoriasDe } from '../../lib/config.js'
import { brl, mascaraTelefone, somenteDigitos } from '../../lib/formato.js'
import { montarDias } from '../../lib/agenda.js'
import { criarPedido, horariosOcupados } from '../../lib/db.js'
import { aVenda, comPromocao, promocoesDeHoje } from '../../lib/pedido.js'
import { diaDe, rotuloDia, somarDias } from '../../lib/tempo.js'
import { Abas } from './Cardapio.jsx'
import { itemDeProduto, paraEnvio } from './item.js'
import { guardarPedido } from '../../lib/meusPedidos.js'
import '../../styles/vitrine.css'

const DIAS_A_FRENTE = 21

function useOcupados() {
  const [ocupados, setOcupados] = useState([])
  useEffect(() => {
    const hoje = diaDe()
    horariosOcupados(hoje, somarDias(hoje, DIAS_A_FRENTE)).then(setOcupados).catch(() => setOcupados([]))
  }, [])
  return ocupados
}

export default function Encomenda({ categoria }) {
  const { dados, erro, carregando, recarregar } = useCatalogo()
  const carrinho = useCarrinho('encomenda')
  const feriados = useFeriados()
  const ocupados = useOcupados()
  const [dia, setDia] = useState(null)
  const [horario, setHorario] = useState(null)
  const [f, setF] = useState({ nome: '', telefone: '', observacoes: '', entrega: false, bairro: '', endereco: '', pagamento: 'Pix', troco: '' })
  const [problema, setProblema] = useState('')
  const [enviando, setEnviando] = useState(false)

  const produtos = useMemo(() => {
    if (!dados) return []
    const promos = promocoesDeHoje(dados.promocoes).filter((p) => p.tipo === 'preco')
    const nomes = Object.fromEntries(categoriasDe(dados.loja).festa.map((c) => [c.id, c]))
    return aVenda(dados.produtos, categoriasDe(dados.loja)).filter((p) => p.catalogo === 'festa')
      .map((p) => ({ ...comPromocao(p, promos), assado: nomes[p.categoria]?.preparo === 'assado' }))
  }, [dados])

  // Com salgado de forno na encomenda, a retirada só pode ser a partir de amanhã.
  const deForno = carrinho.itens.some((it) => produtos.find((p) => p.id === it.produto_id)?.assado)

  const dias = useMemo(() => (dados
    ? montarDias({ agenda: dados.loja.agenda, especiais: dados.especiais, feriados, ocupados, quantos: DIAS_A_FRENTE, deForno })
    : []), [dados, feriados, ocupados, deForno])

  // Se entrou salgado de forno depois de escolher hoje, desfaz a escolha.
  useEffect(() => {
    if (deForno && dia === diaDe()) {
      setDia(null)
      setHorario(null)
    }
  }, [deForno, dia])

  // Vindo da busca ou do atalho do cardápio (#/encomenda/quiches), já abre na categoria.
  useEffect(() => {
    if (dados && categoria) document.getElementById(`cat-${categoria}`)?.scrollIntoView()
  }, [dados, categoria])

  // Qualquer aviso (falta horário, nome, endereço) aparece na tela, mesmo se a pessoa tocou na barra lá embaixo.
  useEffect(() => {
    if (problema) document.querySelector('.encomenda .erro-campo')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [problema])

  if (carregando) return <Carregando texto="Abrindo as encomendas…" />
  if (!dados) return <Erro texto={erro} aoTentar={recarregar} />

  const categorias = categoriasDe(dados.loja).festa.filter((c) => produtos.some((p) => p.categoria === c.id))
  const quantos = (id) => carrinho.itens.find((it) => it.produto_id === id)?.qtd ?? 0
  const mudar = (produto, qtd) => {
    const atual = quantos(produto.id)
    if (!atual && qtd > 0) carrinho.adicionar(itemDeProduto(produto, { preco: produto.preco, qtd }))
    else carrinho.mudarQuantidade(`${produto.id}|||`, qtd)
  }
  const diaEscolhido = dias.find((d) => d.dia === dia)
  const unidades = carrinho.quantidade * 25
  const bairros = dados.bairros.filter((b) => b.ativo !== false)
  const taxa = f.entrega ? bairros.find((b) => b.nome === f.bairro)?.taxa ?? 0 : 0
  const total = carrinho.total + taxa
  const mudarCampo = (campo) => (e) => setF({ ...f, [campo]: e.target.value })

  // No celular o formulário fica embaixo da lista inteira de salgados: a barra leva direto até ele.
  const irParaDetalhes = () => document.getElementById('titulo-como')?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  async function enviar() {
    if (!carrinho.quantidade) return setProblema('Escolha pelo menos um salgado.')
    if (!horario) return setProblema(`Escolha o dia e o horário da ${f.entrega ? 'entrega' : 'retirada'}.`)
    if (f.entrega && !f.bairro) return setProblema('Escolha o bairro da entrega.')
    if (f.entrega && f.endereco.trim().length < 6) return setProblema('Informe rua, número e um ponto de referência.')
    if (!f.nome.trim()) return setProblema('Diga seu nome.')
    if (somenteDigitos(f.telefone).length < 10) return setProblema('Informe seu WhatsApp com DDD para a loja confirmar.')
    setProblema('')
    setEnviando(true)
    try {
      const { codigo } = await criarPedido({
        tipo: 'encomenda',
        cliente: { nome: f.nome.trim(), telefone: f.telefone },
        itens: carrinho.itens.map(paraEnvio),
        retirada_em: horario.iso,
        pagamento: f.pagamento,
        entrega: f.entrega
          ? { bairro: f.bairro, endereco: f.endereco.trim(), pagamento: f.pagamento, troco: f.pagamento === 'Dinheiro' ? f.troco.trim() : null }
          : null,
        observacoes: f.observacoes.trim() || null
      })
      guardarPedido({ codigo, tipo: 'encomenda', total })
      carrinho.esvaziar()
      irPara(`/pedido/${codigo}`)
    } catch (e) {
      setProblema(e.message.charAt(0).toUpperCase() + e.message.slice(1))
      setEnviando(false)
    }
  }

  return (
    <div className="encomenda">
      <Topo atual="encomenda" />
      <header className="encomenda-heroi">
        <img src={arquivo('/fotos/banner-salgados.webp')} alt="" fetchPriority="high" />
        <div>
          <span className="rotulo">Encomenda · retirada ou entrega</span>
          <h1>Salgados para festa</h1>
          <p>Cada sabor sai com 25 unidades. Um cento são 4 sabores, ou 4 vezes o mesmo.</p>
        </div>
      </header>

      <div className="vitrine-navegacao"><Abas categorias={categorias} /></div>

      <div className="encomenda-corpo">
        <main className="encomenda-catalogo">
          {categorias.map((cat) => {
            const lista = produtos.filter((p) => p.categoria === cat.id)
            return (
              <section key={cat.id} id={`cat-${cat.id}`} className="categoria" aria-labelledby={`festa-${cat.id}`}>
                <h2 id={`festa-${cat.id}`}>{cat.nome}</h2>
                {cat.dica && <p className="dica">{cat.dica}</p>}
                <ul className="linhas-festa">
                  {lista.map((p) => (
                    <li key={p.id}>
                      <span className="linha-texto">
                        <b>{p.nome}</b>
                        <span className={`preco ${p.original ? 'preco-promo' : ''}`}>{p.original && <s>{brl(p.original.preco)}</s>}{brl(p.preco)}<Por item={p} /></span>
                      </span>
                      <Stepper valor={quantos(p.id)} aoMudar={(q) => mudar(p, q)} rotulo={p.nome} />
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </main>

        <aside className="encomenda-painel" aria-label="Sua encomenda">
          <section className="painel-secao" aria-labelledby="titulo-resumo">
            <h2 id="titulo-resumo">Sua encomenda</h2>
            {carrinho.itens.length ? (
              <ul className="resumo-encomenda">
                {carrinho.itens.map((it) => (
                  <li key={it.chave}>
                    <span><b>{it.qtd * 25}</b> {it.nome}</span>
                    <span className="preco">{brl(it.preco * it.qtd)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="dica">Toque no + dos salgados. Cada toque são 25 unidades do sabor.</p>}
          </section>

          <section className="painel-secao" aria-labelledby="titulo-como">
            <h2 id="titulo-como">Como você recebe?</h2>
            <div className="seletor seletor-largo" role="group" aria-label="Retirada ou entrega">
              <button type="button" aria-pressed={!f.entrega} onClick={() => setF({ ...f, entrega: false })}>Retirar na loja</button>
              <button type="button" aria-pressed={f.entrega} onClick={() => setF({ ...f, entrega: true })}>Entrega</button>
            </div>
            {f.entrega && (
              <div className="formulario">
                <label>
                  Bairro
                  <select value={f.bairro} onChange={mudarCampo('bairro')}>
                    <option value="">Escolha</option>
                    {bairros.map((b) => <option key={b.nome} value={b.nome}>{b.nome} · entrega {brl(b.taxa)}</option>)}
                  </select>
                </label>
                <label>Endereço<input value={f.endereco} onChange={mudarCampo('endereco')} autoComplete="street-address" placeholder="Rua, número e referência" maxLength={160} /></label>
              </div>
            )}
            <fieldset className="formulario">
              <legend>Pagamento</legend>
              <div className="opcoes">
                {PAGAMENTOS.map((p) => <button key={p} type="button" aria-pressed={f.pagamento === p} onClick={() => setF({ ...f, pagamento: p })}>{p}</button>)}
              </div>
            </fieldset>
            {f.entrega && f.pagamento === 'Dinheiro' && (
              <div className="formulario">
                <label>Troco para quanto?<input inputMode="decimal" value={f.troco} onChange={mudarCampo('troco')} placeholder="Ex.: 100" maxLength={10} /></label>
              </div>
            )}
          </section>

          <section className="painel-secao" aria-labelledby="titulo-quando">
            <h2 id="titulo-quando">{f.entrega ? 'Quando você quer receber?' : 'Quando você busca?'}</h2>
            {dias.length ? (
              <div className="dias" role="group" aria-label="Dia">
                {dias.map((d) => {
                  const { semana, data } = rotuloDia(d.dia)
                  return (
                    <button key={d.dia} type="button" disabled={d.fechado} aria-pressed={dia === d.dia} title={d.motivo}
                      onClick={() => { setDia(d.dia); setHorario(null) }}>
                      <small>{semana}</small>{d.fechado ? 'fechado' : data}
                    </button>
                  )
                })}
              </div>
            ) : <p className="dica">Nenhum horário liberado nas próximas semanas. Fale com a loja pelo WhatsApp.</p>}

            {diaEscolhido && (
              <div className="horarios" role="group" aria-label="Horário">
                {diaEscolhido.horarios.map((h) => (
                  <button key={h.iso} type="button" disabled={h.lotado} aria-pressed={horario?.iso === h.iso} onClick={() => setHorario(h)}>
                    {h.hora}{h.lotado && ' lotado'}
                  </button>
                ))}
              </div>
            )}
            <p className="dica">Fritos, canudos e pastéis podem ser para hoje. {deForno ? 'Como sua encomenda tem salgados de forno, só a partir de amanhã.' : 'Salgados de forno pedem pelo menos 1 dia de antecedência.'}</p>
          </section>

          <section className="painel-secao formulario" aria-labelledby="titulo-dados">
            <h2 id="titulo-dados">Seus dados</h2>
            <label>Nome<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} autoComplete="name" maxLength={60} /></label>
            <label>WhatsApp<input type="tel" value={f.telefone} onChange={(e) => setF({ ...f, telefone: mascaraTelefone(e.target.value) })} autoComplete="tel-national" placeholder="(75) 9 0000-0000" /></label>
            <label>Observação<textarea rows="2" maxLength={300} value={f.observacoes} onChange={(e) => setF({ ...f, observacoes: e.target.value })} placeholder="Ex.: separar em bandejas" /></label>
            <p className="dica">A loja confirma pelo WhatsApp. {f.entrega ? 'O pagamento é na entrega, ou por Pix na próxima tela.' : 'O pagamento é na retirada, ou por Pix na próxima tela.'}</p>
            {problema && <p className="erro-campo" role="alert">{problema}</p>}
          </section>

          <footer className="encomenda-envio">
            {taxa > 0 && <p className="dica">Inclui {brl(taxa)} de entrega.</p>}
            <p className="checkout-total">
              <span>{unidades ? `${unidades} salgados` : 'Total'}</span>
              <b>{brl(total)}</b>
            </p>
            <button type="button" className="botao botao-largo" disabled={enviando} onClick={enviar}>
              {enviando ? 'Enviando…' : 'Enviar encomenda'}
            </button>
          </footer>
        </aside>
      </div>

      <div className="barra-carrinho barra-encomenda">
        <span className="barra-carrinho-texto">
          <span>
            <small>{unidades ? `${unidades} salgados` : 'Nenhum salgado'}{horario && ` · ${rotuloDia(dia).semana} ${horario.hora}`}</small>
            <b>{brl(total)}</b>
          </span>
        </span>
        <button type="button" className="botao-gema" disabled={enviando || !carrinho.quantidade} onClick={horario ? enviar : irParaDetalhes}>
          {enviando ? 'Enviando…' : horario ? 'Enviar encomenda' : 'Escolher dia e hora'}
        </button>
      </div>
    </div>
  )
}
