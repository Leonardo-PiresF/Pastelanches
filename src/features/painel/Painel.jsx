import { useEffect, useState } from 'react'
import Entrar from './Entrar.jsx'
import Fila from './Fila.jsx'
import Encomendas from './Encomendas.jsx'
import Cardapio from './Cardapio.jsx'
import Promocoes from './Promocoes.jsx'
import Agenda from './Agenda.jsx'
import Loja from './Loja.jsx'
import Vendas from './Vendas.jsx'
import { liberarSom, somLiberado, tocarAviso, usePedidos } from './usePedidos.js'
import { useCatalogo } from '../../hooks/useCatalogo.js'
import { useRecebimento } from '../../hooks/useRecebimento.js'
import { Carregando, Erro } from '../../components/Estado.jsx'
import { aoMudarSessao, modoDemo, sair, salvarLoja, sessaoAtual } from '../../lib/db.js'
import { arquivo, completarPreparo } from '../../lib/config.js'
import { atrasada } from '../../lib/tempo.js'
import { PAPEIS, papelDe, vePedido } from '../../lib/papeis.js'
import '../../styles/painel.css'

const NOME_ABA = {
  pedidos: 'Pedidos',
  encomendas: 'Encomendas',
  vendas: 'Vendas',
  cardapio: 'Cardápio e preços',
  promocoes: 'Promoções',
  agenda: 'Agenda',
  loja: 'Entrega e QR'
}

const CHAVE_AUTO = 'pastelanches:imprimir-ao-chegar'

function lerAuto() {
  try {
    return window.localStorage.getItem(CHAVE_AUTO) === '1'
  } catch {
    return false
  }
}

function Area({ aba, papel, aoSair }) {
  const catalogo = useCatalogo()
  const [imprimirAoChegar, setImprimirAoChegar] = useState(lerAuto)
  const estacao = PAPEIS[papel]
  const cozinha = Boolean(estacao.cozinha)
  const { pedidos: todos, erro, recarregar, aoAtualizar } = usePedidos({ imprimirAoChegar, cozinha })
  // O banco já entrega só o que a estação pode ver; o filtro aqui cobre o modo demonstração.
  const pedidos = todos?.filter((p) => vePedido(papel, p)).map((p) => completarPreparo(p, catalogo.dados)) ?? null
  const [erroLoja, setErroLoja] = useState('')
  // 'ligado', 'desligado', 'ligando' ou 'bloqueado' (o navegador ou o computador não liberou)
  const [som, setSom] = useState(() => (somLiberado() ? 'ligado' : 'desligado'))
  const comSom = som === 'ligado'
  const ativarSom = () => {
    setSom('ligando')
    liberarSom().then((ok) => setSom(ok ? 'ligado' : 'bloqueado'))
  }

  // O primeiro clique em qualquer lugar do painel já tenta ligar o som.
  useEffect(() => {
    if (som !== 'desligado') return
    window.addEventListener('pointerdown', ativarSom, { once: true })
    return () => window.removeEventListener('pointerdown', ativarSom)
  }, [som])

  // Encomenda atrasada não é pedido novo: não toca nem conta, fica na área "Atrasadas".
  const esperando = pedidos?.filter((p) => p.status === 'novo' && !atrasada(p)) ?? []
  const pendentes = esperando.length
  useEffect(() => {
    document.title = pendentes ? `(${pendentes}) Painel · Pastelanches` : 'Painel · Pastelanches'
  }, [pendentes])

  function alternarAuto(ligar) {
    setImprimirAoChegar(ligar)
    try {
      window.localStorage.setItem(CHAVE_AUTO, ligar ? '1' : '0')
    } catch {
      // sem armazenamento: vale só enquanto a aba estiver aberta
    }
  }

  const cozinhaAberta = catalogo.dados?.loja.cozinha_aberta
  const recebe = useRecebimento(catalogo.dados?.loja)
  const rotuloRecebimento = recebe?.aberto ? 'Recebendo todos os pedidos' : recebe?.foraDoHorario ? 'Fora do horário: só encomendas' : 'Só encomendas'
  const motoboys = catalogo.dados?.loja.motoboys ?? []
  const alternarCozinha = () =>
    salvarLoja({ cozinha_aberta: !cozinhaAberta }).then(() => setErroLoja('')).catch((e) => setErroLoja(e.message))

  const novasEncomendas = esperando.filter((p) => p.tipo === 'encomenda').length
  const pedidosNovos = pendentes - novasEncomendas

  // Enquanto houver pedido esperando, o aviso repete a cada 30 segundos.
  useEffect(() => {
    if (!pendentes || !comSom) return
    const repetir = setInterval(tocarAviso, 30000)
    return () => clearInterval(repetir)
  }, [pendentes, comSom])

  let conteudo
  if (aba === 'pedidos' || aba === 'encomendas') {
    if (erro && !pedidos) conteudo = <Erro texto={erro} aoTentar={recarregar} />
    else if (!pedidos) conteudo = <Carregando texto="Buscando pedidos…" />
    else conteudo = aba === 'pedidos'
      ? <Fila pedidos={pedidos} aoAtualizar={aoAtualizar} cozinha={cozinha} motoboys={motoboys} />
      : <Encomendas pedidos={pedidos} aoAtualizar={aoAtualizar} cozinha={cozinha} motoboys={motoboys} />
  } else if (aba === 'vendas') {
    conteudo = <Vendas />
  } else if (catalogo.erro && !catalogo.dados) {
    conteudo = <Erro texto={catalogo.erro} aoTentar={catalogo.recarregar} />
  } else if (catalogo.carregando) {
    conteudo = <Carregando />
  } else {
    const { produtos, promocoes, loja, especiais, bairros } = catalogo.dados
    conteudo = {
      cardapio: <Cardapio produtos={produtos} loja={loja} />,
      promocoes: <Promocoes promocoes={promocoes} produtos={produtos} loja={loja} />,
      agenda: <Agenda loja={loja} especiais={especiais} />,
      loja: <Loja bairros={bairros} loja={loja} />
    }[aba]
  }

  return (
    <div className="painel">
      <header className="painel-topo">
        <img src={arquivo('/logo.webp')} alt="" width="40" height="40" />
        <h1>Painel <small>{estacao.nome}</small></h1>
        {catalogo.dados && papel !== 'gerente' && (
          <span className={`interruptor ${recebe.aberto ? 'ligado' : ''}`}>{rotuloRecebimento}</span>
        )}
        {catalogo.dados && papel === 'gerente' && (
          <button
            type="button"
            className={`interruptor ${recebe.aberto ? 'ligado' : ''}`}
            aria-pressed={cozinhaAberta}
            onClick={alternarCozinha}
          >
            {rotuloRecebimento}
          </button>
        )}
        <label className="chave">
          <input type="checkbox" checked={imprimirAoChegar} onChange={(e) => alternarAuto(e.target.checked)} />
          <span>Imprimir ao chegar</span>
        </label>
        <button type="button" className="botao-texto" onClick={() => sair().then(aoSair)}>Sair</button>
      </header>
      {!comSom && (
        <button type="button" className={`aviso-som ${som === 'bloqueado' ? 'bloqueado' : ''}`} disabled={som === 'ligando'} onClick={ativarSom}>
          {som === 'ligando' && 'Ativando o som…'}
          {som === 'desligado' && 'O som de pedido novo está desligado neste computador. Clique aqui para ativar.'}
          {som === 'bloqueado' && (
            <>
              <b>O som não ligou.</b> Confira se há caixa de som ou fone ligado no computador e se o som deste site está permitido
              (cadeado ao lado do endereço &gt; Som &gt; Permitir). Depois clique aqui para tentar de novo.
            </>
          )}
        </button>
      )}
      {erroLoja && <p className="erro-campo" role="alert">{erroLoja}</p>}
      {erro && pedidos && <p className="aviso-conexao" role="status">Sem conexão. Tentando de novo…</p>}

      <nav className="painel-abas" aria-label="Seções do painel">
        {estacao.abas.map((id) => (
          <a key={id} href={`#/painel/${id}`} aria-current={aba === id ? 'page' : undefined}>
            {NOME_ABA[id]}
            {id === 'pedidos' && pedidosNovos > 0 && <span className="contador">{pedidosNovos}</span>}
            {id === 'encomendas' && novasEncomendas > 0 && <span className="contador">{novasEncomendas}</span>}
          </a>
        ))}
      </nav>

      <main className="painel-conteudo">{conteudo}</main>
      {modoDemo && <p className="rodape-demo">Modo demonstração. Configure o Supabase para usar de verdade.</p>}
    </div>
  )
}

function SemPapel({ aoSair }) {
  return (
    <main className="entrar">
      <div className="formulario centro">
        <h1>Usuário sem estação</h1>
        <p className="dica">Este login ainda não tem uma função definida (gerente, delivery, cozinha ou balcão). Peça para quem administra o sistema configurar.</p>
        <button type="button" className="botao botao-largo" onClick={aoSair}>Sair</button>
      </div>
    </main>
  )
}

export default function Painel({ aba = 'pedidos' }) {
  const [sessao, setSessao] = useState(undefined)

  useEffect(() => {
    sessaoAtual().then(setSessao)
    return aoMudarSessao(setSessao)
  }, [])

  if (sessao === undefined) return <Carregando />
  if (!sessao) return <Entrar aoEntrar={setSessao} />

  const papel = papelDe(sessao)
  if (!papel) return <SemPapel aoSair={() => sair().then(() => setSessao(null))} />

  const valida = PAPEIS[papel].abas.includes(aba) ? aba : 'pedidos'
  return <Area aba={valida} papel={papel} aoSair={() => setSessao(null)} />
}
