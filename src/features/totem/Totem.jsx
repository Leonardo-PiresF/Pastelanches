import { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import Icone from '../../components/Icone.jsx'
import { Carregando, Erro } from '../../components/Estado.jsx'
import Bandeja from './Bandeja.jsx'
import Cardapio from './Cardapio.jsx'
import Teclado, { TecladoNumerico } from './Teclado.jsx'
import ItemFolha from '../vitrine/ItemFolha.jsx'
import { itemDePromocao, itemDeProduto, paraEnvio } from '../vitrine/item.js'
import { useCatalogo } from '../../hooks/useCatalogo.js'
import { useCarrinho } from '../../hooks/useCarrinho.js'
import { LOJA, arquivo, preparoDe } from '../../lib/config.js'
import { brl, mascaraTelefone, nomeItem, senhaDe, somenteDigitos } from '../../lib/formato.js'
import { montarCardapio, promocoesDeHoje, recalcularItens, somar } from '../../lib/pedido.js'
import { carregarCatalogo, criarPedido, totemAutorizado } from '../../lib/db.js'
import { codigoPix } from '../../lib/pix.js'
import { abortarTef, cancelarTef, configTotem, pagarTef, statusTef } from '../../lib/tef.js'
import '../../styles/vitrine.css'
import '../../styles/totem.css'

// Autoatendimento no totem da loja (tela de toque, Chrome em modo quiosque).
// Fluxo: onde vai comer > escolhe (o pedido fica sempre à vista) > nome, WhatsApp e pagamento > senha impressa.
// Parado sem toque por um tempo, volta para o início e esvazia a sacola.
const OCIOSO_MS = 90_000
const AVISO_MS = 15_000 // pergunta "ainda está aí?" antes de zerar
const FIM_MS = 25_000

const COMO = [['mesa', 'Comer aqui', 'talheres'], ['retirada', 'Para levar', 'sacola']]
// Com o cartão no totem ligado, crédito e débito são cobrados no pinpad; desligado, no caixa.
const opcoesPagamento = (cartaoNoTotem) => [
  ['Pix', 'Pix', 'Pague agora com o QR que aparece na tela'],
  ...(cartaoNoTotem
    ? [['credito', 'Crédito', 'Pague aqui na maquininha do totem'], ['debito', 'Débito', 'Pague aqui na maquininha do totem']]
    : [['Cartão', 'Cartão', 'Pague no caixa mostrando a senha']]),
  ['Dinheiro', 'Dinheiro', 'Pague no caixa mostrando a senha']
]
const NO_PINPAD = ['credito', 'debito']
const ROTULO_CARTAO = { credito: 'Crédito', debito: 'Débito' }

function QrPix({ total, codigo }) {
  const [qr, setQr] = useState('')
  useEffect(() => {
    const texto = codigoPix({ ...LOJA.pix, valor: total, identificador: codigo })
    QRCode.toDataURL(texto, { width: 520, margin: 1 }).then(setQr).catch(() => setQr(''))
  }, [total, codigo])
  return qr ? <img className="totem-qr" src={qr} alt={`QR do Pix de ${brl(total)}`} /> : null
}

// Comprovante de 80 mm que sai na impressora do totem. Só aparece na impressão.
function Ticket({ pedido }) {
  return (
    <section className="totem-ticket" aria-hidden="true">
      <b>{LOJA.nome.toUpperCase()}</b>
      <p className="totem-ticket-senha">SENHA {senhaDe(pedido)}</p>
      <p className="totem-ticket-nome">{pedido.nome}</p>
      <p className="totem-ticket-tipo">{pedido.tipo === 'mesa' ? 'COMER AQUI' : 'PARA LEVAR'}</p>
      <p>{pedido.codigo} · {new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</p>
      <hr />
      <ul>
        {pedido.itens.map((it) => (
          <li key={it.chave}><span>{it.qtd}x {nomeItem(it)}{preparoDe(it) && ` (${preparoDe(it).nome.toUpperCase()})`}</span><span>{brl(it.preco * it.qtd)}</span></li>
        ))}
      </ul>
      <hr />
      <p className="totem-ticket-total"><span>TOTAL</span><span>{brl(pedido.total)}</span></p>
      <p className="totem-ticket-pagamento">
        {pedido.cartao
          ? `PAGO · ${ROTULO_CARTAO[pedido.cartao.tipo].toUpperCase()} · NSU ${pedido.cartao.nsu}`
          : pedido.pagamento === 'Pix' ? 'PIX: PAGUE PELO QR NA TELA' : `${pedido.pagamento.toUpperCase()}: PAGUE NO CAIXA`}
      </p>
      <p>Aguarde chamarem sua senha.</p>
      {pedido.cartao?.comprovante && <><hr /><pre className="totem-ticket-via">{pedido.cartao.comprovante}</pre></>}
    </section>
  )
}

// <dialog> aberto por cima de tudo, inclusive da folha de sabores.
function Pergunta({ titulo, texto, aoContinuar, aoCancelar }) {
  const ref = useRef(null)
  useEffect(() => { ref.current.showModal() }, [])
  return (
    <dialog ref={ref} className="totem-pergunta" aria-label={titulo} onClose={aoContinuar}>
      <h1>{titulo}</h1>
      <p>{texto}</p>
      <button type="button" className="totem-botao" onClick={aoContinuar}>Continuar pedindo</button>
      <button type="button" className="totem-botao-secundario" onClick={aoCancelar}>Cancelar pedido</button>
    </dialog>
  )
}

export default function Totem({ chave }) {
  const { dados, erro, carregando, recarregar } = useCatalogo()
  const carrinho = useCarrinho('totem')
  const [etapa, setEtapa] = useState('inicio') // inicio | cardapio | pagar | fim
  const [como, setComo] = useState('mesa')
  const [apagando, setApagando] = useState(false) // confirmação antes de zerar o pedido
  const [ausente, setAusente] = useState(false)
  const [digitando, setDigitando] = useState(null) // 'nome' | 'telefone'
  const [alvo, setAlvo] = useState(null)
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [pagamento, setPagamento] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [problema, setProblema] = useState('')
  const [feito, setFeito] = useState(null)
  const [cobrando, setCobrando] = useState(null) // AbortController enquanto o pinpad espera o cartão
  const ultimoToque = useRef(Date.now())
  const toquesLogo = useRef([])
  const [pinpadOk, setPinpadOk] = useState(false)
  const [autorizado, setAutorizado] = useState(null) // null enquanto confere a chave
  const [pendencia, setPendencia] = useState(null) // cobrado, mas sem pedido e sem estorno: só a equipe resolve

  const vitrine = useMemo(() => {
    if (!dados) return null
    return { ...montarCardapio(dados), combos: promocoesDeHoje(dados.promocoes).filter((x) => x.tipo === 'combo') }
  }, [dados])

  function recomecar() {
    carrinho.esvaziar()
    setEtapa('inicio')
    setAlvo(null)
    setNome('')
    setTelefone('')
    setPagamento(null)
    setProblema('')
    setFeito(null)
    setApagando(false)
    setAusente(false)
    setDigitando(null)
  }

  // Volta ao início se ninguém tocar na tela. Na tela final, volta mais rápido.
  useEffect(() => {
    // Com a pergunta aberta, só os botões dela respondem: fechar no toque faria o dedo acertar o que está atrás.
    const tocou = () => { if (!ausente) ultimoToque.current = Date.now() }
    window.addEventListener('pointerdown', tocou)
    const relogio = setInterval(() => {
      const limite = etapa === 'fim' ? FIM_MS : OCIOSO_MS
      if (etapa === 'inicio' || cobrando || enviando || pendencia) return
      const parado = Date.now() - ultimoToque.current
      if (parado > limite) recomecar()
      else if (etapa !== 'fim' && parado > limite - AVISO_MS) setAusente(true)
    }, 1000)
    return () => { window.removeEventListener('pointerdown', tocou); clearInterval(relogio) }
  })

  // A cada cliente novo, confere a chave do totem, o agente e o pinpad. Sem pinpad, cartão vai para o caixa.
  const modoCartao = dados?.loja?.totem?.modo
  useEffect(() => {
    if (etapa !== 'inicio' || !dados) return
    // Sem internet, vale a última resposta; se nunca houve, a tela de erro oferece tentar de novo.
    totemAutorizado(chave).then(setAutorizado).catch(() => setAutorizado((antes) => antes ?? 'erro'))
    statusTef(configTotem(dados.loja)).then((r) => setPinpadOk(Boolean(r.ok))).catch(() => setPinpadOk(false))
  }, [etapa, dados, modoCartao, chave])

  // Página recarregada (ou totem religado) começa sempre com a sacola vazia.
  useEffect(() => { carrinho.esvaziar() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Quiosque: sem menu do botão direito nem zoom por gesto.
  useEffect(() => {
    const bloquear = (e) => e.preventDefault()
    document.addEventListener('contextmenu', bloquear)
    document.addEventListener('gesturestart', bloquear)
    return () => { document.removeEventListener('contextmenu', bloquear); document.removeEventListener('gesturestart', bloquear) }
  }, [])

  // Imprime a senha assim que o pedido entra. Com --kiosk-printing, sai direto na impressora.
  useEffect(() => {
    if (!feito) return
    ultimoToque.current = Date.now()
    const t = setTimeout(() => window.print(), 400)
    return () => clearTimeout(t)
  }, [feito])

  if (carregando) return <Carregando texto="Abrindo o cardápio…" />
  if (!dados) return <Erro texto={erro} aoTentar={recarregar} />

  const tef = configTotem(dados.loja)
  const pagamentos = opcoesPagamento(tef.modo !== 'desligado' && pinpadOk)

  function escolher(item) {
    if (item.tipo === 'combo') {
      if (item.sabores) return setAlvo({ promocao: item })
      return carrinho.adicionar(itemDePromocao(item, {}))
    }
    if (item.saborFixo) return carrinho.adicionar(itemDeProduto(item, { sabor: item.saborFixo, preco: item.preco }))
    if (item.tamanhos || item.sabores) return setAlvo({ produto: item })
    carrinho.adicionar(itemDeProduto(item, { preco: item.preco }))
  }

  // Cinco toques no logo em 3 segundos recarregam a página (para a equipe, sem teclado).
  function toqueNoLogo() {
    const agora = Date.now()
    toquesLogo.current = [...toquesLogo.current.filter((t) => agora - t < 3000), agora]
    if (toquesLogo.current.length >= 5) window.location.reload()
  }

  const gravar = (extra) => criarPedido({
    tipo: como,
    origem: 'totem',
    chave_totem: chave,
    cliente: { nome: nome.trim(), telefone },
    itens: carrinho.itens.map(paraEnvio),
    observacoes: null,
    ...extra
  })

  function concluir(codigo, senha, extra = {}) {
    setFeito({ codigo, senha, nome: nome.trim(), tipo: como, pagamento: extra.pagamento ?? pagamento, itens: carrinho.itens, total: carrinho.total, cartao: extra.cartao })
    carrinho.esvaziar()
    setEtapa('fim')
  }

  async function enviar() {
    setProblema('')
    setEnviando(true)
    try {
      if (NO_PINPAD.includes(pagamento)) return await cobrarNoPinpad()
      const { codigo, senha } = await gravar({ pagamento })
      concluir(codigo, senha)
    } catch (e) {
      setProblema(e.message.charAt(0).toUpperCase() + e.message.slice(1))
    } finally {
      setEnviando(false)
    }
  }

  // Antes de cobrar: item em falta ou preço que mudou aparece agora, não depois.
  async function conferirPedido() {
    const atual = await carregarCatalogo()
    const { total } = somar(recalcularItens(carrinho.itens, como, atual))
    if (Math.abs(total - carrinho.total) > 0.001) {
      throw new Error('o preço de um item mudou. Cancele e monte o pedido de novo. Nada foi cobrado.')
    }
    return Math.round(total * 100) / 100
  }

  // Com a cobrança aprovada, insiste em gravar. Repetir é seguro: o banco reconhece o mesmo NSU.
  async function gravarPago(detalhe) {
    for (let tentativa = 1; ; tentativa++) {
      try {
        return await gravar({ pagamento: 'Cartão', pago: true, pagamento_detalhe: detalhe })
      } catch (e) {
        if (tentativa === 4 || !/conexão/i.test(e.message)) throw e
        await new Promise((r) => setTimeout(r, tentativa * 2000))
      }
    }
  }

  async function cobrarNoPinpad() {
    const valor = await conferirPedido()
    const controle = new AbortController()
    setCobrando(controle)
    try {
      const cartao = await pagarTef(tef, { valor, tipo: pagamento, referencia: `totem-${Date.now()}` }, controle.signal)
      const detalhe = { via: 'tef', tipo: cartao.tipo, nsu: cartao.nsu, autorizacao: cartao.autorizacao, bandeira: cartao.bandeira, valor }
      try {
        const { codigo, senha } = await gravarPago(detalhe)
        concluir(codigo, senha, { pagamento: 'Cartão', cartao })
      } catch {
        const estorno = await cancelarTef(tef, { ...cartao, valor }).catch(() => null)
        if (estorno?.ok) throw new Error('Não conseguimos registrar o pedido, e o pagamento foi estornado. Peça no balcão.')
        setPendencia({ ...detalhe, hora: new Date() })
      }
    } catch (e) {
      if (e.name !== 'AbortError') throw e
    } finally {
      setCobrando(null)
    }
  }

  function desistirDaCobranca() {
    cobrando?.abort()
    abortarTef(tef)
  }

  if (autorizado === null) return <Carregando texto="Abrindo o totem…" />
  if (autorizado === 'erro') return <Erro texto="O totem está sem conexão com a loja." aoTentar={() => window.location.reload()} />
  if (!autorizado) {
    return (
      <main className="totem totem-inicio">
        <img className="totem-logo" src={arquivo('/logo.webp')} alt={LOJA.nome} />
        <h1>Totem não liberado</h1>
        <p>Abra com o link completo, que está no painel em Entrega e QR, na parte do totem.</p>
        <a className="botao" href="#/">Ir para o cardápio</a>
      </main>
    )
  }

  if (pendencia) {
    return (
      <main className="totem totem-fim" role="alert">
        <h1>Chame um atendente</h1>
        <p className="totem-aviso">O pagamento de {brl(pendencia.valor)} foi aprovado, mas o pedido não foi registrado. Não pague de novo.</p>
        <ul className="totem-pendencia">
          {carrinho.itens.map((it) => <li key={it.chave}>{it.qtd}x {nomeItem(it)}</li>)}
        </ul>
        <p>{pendencia.hora.toLocaleTimeString('pt-BR', { timeStyle: 'short' })} · {ROTULO_CARTAO[pendencia.tipo]} · NSU {pendencia.nsu}</p>
        <button type="button" className="totem-botao-secundario" onClick={() => { setPendencia(null); recomecar() }}>Atendente: já resolvi</button>
      </main>
    )
  }

  if (etapa === 'inicio') {
    return (
      <main className="totem totem-inicio">
        <img className="totem-logo" src={arquivo('/logo.webp')} alt={LOJA.nome} onPointerDown={toqueNoLogo} />
        <h1>Faça seu pedido aqui</h1>
        <p>Onde você vai comer?</p>
        <div className="totem-como">
          {COMO.map(([id, rotulo, icone]) => (
            <button key={id} type="button" onClick={() => { setComo(id); setEtapa('cardapio') }}><Icone nome={icone} tamanho={84} />{rotulo}</button>
          ))}
        </div>
      </main>
    )
  }

  if (etapa === 'fim' && feito) {
    return (
      <main className="totem totem-fim">
        <p className="totem-rotulo">Sua senha</p>
        <b className="totem-senha">{senhaDe(feito)}</b>
        <p>{feito.tipo === 'mesa' ? 'Comer aqui' : 'Para levar'} · pegue o papel impresso</p>
        {feito.cartao ? (
          <p className="totem-aviso totem-aviso-ok">Pagamento aprovado no {ROTULO_CARTAO[feito.cartao.tipo].toLowerCase()}. Obrigado!</p>
        ) : feito.pagamento === 'Pix' ? (
          <section className="totem-pix">
            <h2>Pague {brl(feito.total)} no Pix</h2>
            <QrPix total={feito.total} codigo={feito.codigo} />
            <p>Abra o app do banco, escolha Pix com QR e aponte para a tela.</p>
          </section>
        ) : (
          <p className="totem-aviso">Pague {brl(feito.total)} no caixa mostrando a senha.</p>
        )}
        <p>Chamamos sua senha no balcão quando estiver pronto.</p>
        <button type="button" className="totem-botao" onClick={recomecar}>Concluir</button>
        <Ticket pedido={feito} />
      </main>
    )
  }

  const vazia = !carrinho.quantidade
  // Tirou tudo na tela de pagamento: volta para o cardápio.
  const pagando = etapa === 'pagar' && (!vazia || enviando)
  // O que ainda falta para confirmar: [campo que abre no toque, texto do botão].
  const falta = !nome.trim() ? ['nome', 'Colocar meu nome']
    : somenteDigitos(telefone).length < 10 ? ['telefone', 'Colocar meu WhatsApp']
      : !pagamento ? [null, 'Escolha o pagamento'] : null

  return (
    <main className="totem totem-pedido">
      <header className="totem-topo">
        <img src={arquivo('/logo.webp')} alt="" width="72" height="72" onPointerDown={toqueNoLogo} />
        <div className="totem-escolha" role="group" aria-label="Onde você vai comer">
          {COMO.map(([id, rotulo]) => (
            <button key={id} type="button" aria-pressed={como === id} onClick={() => setComo(id)}>{rotulo}</button>
          ))}
        </div>
        <button type="button" className="totem-sair" onClick={() => (vazia ? recomecar() : setApagando(true))}>
          <Icone nome="fechar" tamanho={26} />Cancelar
        </button>
      </header>

      {pagando ? (
        <section className="totem-pagar">
          <h1>Seus dados</h1>
          <div className="totem-dados">
            <button type="button" className="campo-toque" aria-expanded={digitando === 'nome'} onClick={() => setDigitando('nome')}>
              <small>Nome</small>{nome ? <b>{nome}</b> : 'Toque para escrever'}
            </button>
            <button type="button" className="campo-toque" aria-expanded={digitando === 'telefone'} onClick={() => setDigitando('telefone')}>
              <small>WhatsApp com DDD</small>{telefone ? <b>{telefone}</b> : 'Toque para digitar'}
            </button>
          </div>
          {digitando === 'nome' && (
            <Teclado valor={nome} aoMudar={setNome} maximo={30}
              aoFechar={() => setDigitando(nome.trim() && somenteDigitos(telefone).length < 10 ? 'telefone' : null)} />
          )}
          {digitando === 'telefone' && (
            <TecladoNumerico valor={somenteDigitos(telefone)} aoMudar={(v) => setTelefone(mascaraTelefone(v))} maximo={11} aoFechar={() => setDigitando(null)} />
          )}
          <h1>Como você vai pagar?</h1>
          <div className="totem-pagamentos">
            {pagamentos.map(([id, rotulo, dica]) => (
              <button key={id} type="button" aria-pressed={pagamento === id} onClick={() => { setPagamento(id); setProblema('') }}>
                <b>{rotulo}</b><small>{dica}</small>
              </button>
            ))}
          </div>
          {problema && <p className="erro-campo" role="alert">{problema}</p>}
        </section>
      ) : (
        <Cardapio vitrine={vitrine} carrinho={carrinho} aoEscolher={escolher} />
      )}

      <aside className={`totem-seu-pedido ${vazia ? 'vazio' : ''}`} aria-label="Seu pedido">
        <h2>Seu pedido{!vazia && <small>{carrinho.quantidade} {carrinho.quantidade === 1 ? 'item' : 'itens'}</small>}</h2>
        {vazia ? <p>Toque em um item para começar.</p> : <Bandeja carrinho={carrinho} />}
        <footer>
          {pagando && <button type="button" className="totem-botao-secundario" disabled={enviando} onClick={() => { setProblema(''); setEtapa('cardapio') }}>Adicionar mais</button>}
          <span className="totem-total"><small>Total</small>{brl(carrinho.total)}</span>
          {pagando
            ? <button type="button" className="totem-botao" disabled={enviando || (falta && !falta[0])} onClick={() => (falta ? setDigitando(falta[0]) : enviar())}>{enviando ? 'Enviando…' : falta ? falta[1] : 'Confirmar pedido'}</button>
            : <button type="button" className="totem-botao" disabled={vazia} onClick={() => setEtapa('pagar')}>Ir para o pagamento</button>}
        </footer>
      </aside>

      {(apagando || ausente) && (
        <Pergunta
          titulo={ausente ? 'Ainda está aí?' : 'Cancelar o pedido?'}
          texto={ausente ? 'O pedido será apagado em alguns segundos.' : 'Os itens escolhidos serão apagados.'}
          aoContinuar={() => { ultimoToque.current = Date.now(); setApagando(false); setAusente(false) }}
          aoCancelar={recomecar}
        />
      )}

      {cobrando && (
        <div className="totem-cobrando" role="alertdialog" aria-label="Pagamento na maquininha">
          <p className="totem-rotulo">{ROTULO_CARTAO[pagamento]} · {brl(carrinho.total)}</p>
          <h1>Siga as instruções na maquininha</h1>
          <p>Insira ou aproxime o cartão no pinpad abaixo da tela.</p>
          <span className="totem-carregando" aria-hidden="true" />
          {tef.modo === 'tef'
            ? <p className="totem-dica-pinpad">Para desistir, aperte o botão vermelho (X) da maquininha.</p>
            : <button type="button" className="totem-botao-secundario" onClick={desistirDaCobranca}>Cancelar pagamento</button>}
        </div>
      )}
      <ItemFolha Teclado={Teclado} alvo={alvo} aoFechar={() => setAlvo(null)} aoAdicionar={(item) => { setAlvo(null); carrinho.adicionar(item) }} />
    </main>
  )
}
