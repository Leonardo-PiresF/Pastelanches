import { useEffect, useState } from 'react'
import QrCode from './QrCode.jsx'
import { LOJA } from '../../lib/config.js'
import CampoPreco from './CampoPreco.jsx'
import { mascaraTelefone, somenteDigitos } from '../../lib/formato.js'
import { chaveTotem, removerBairro, salvarBairro, salvarLoja } from '../../lib/db.js'
import { AGENTE_PADRAO, configTotem } from '../../lib/tef.js'

function imprimirFolha(id) {
  document.body.dataset.imprimir = id
  window.addEventListener('afterprint', () => delete document.body.dataset.imprimir, { once: true })
  window.print()
}

function Bairros({ bairros }) {
  const [novo, setNovo] = useState({ nome: '', taxa: '' })
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const agir = (fn) => fn().then(() => setErro('')).catch((e) => setErro(e.message))

  function adicionar(e) {
    e.preventDefault()
    const taxa = Number(String(novo.taxa).replace(',', '.'))
    if (!novo.nome.trim() || !(taxa >= 0) || novo.taxa === '') return setErro('Informe o bairro e a taxa.')
    if (bairros.some((b) => b.nome.toLowerCase() === novo.nome.trim().toLowerCase())) return setErro('Esse bairro já está na lista. Mude a taxa direto nele.')
    agir(() => salvarBairro({ nome: novo.nome.trim(), taxa, ativo: true })).then(() => setNovo({ nome: '', taxa: '' }))
  }

  const termo = busca.trim().toLowerCase()
  const visiveis = bairros.filter((b) => !termo || b.nome.toLowerCase().includes(termo))
  const bloqueados = bairros.filter((b) => b.ativo === false).length

  return (
    <section className="painel-bloco" aria-label="Bairros de entrega">
      <h2>Bairros e taxa de entrega</h2>
      <p className="dica">
        A taxa salva sozinha ao sair do campo. "Pausar" tira o bairro do delivery por um tempo (chuva, falta de motoboy) sem apagar.
        {bloqueados > 0 && ` ${bloqueados} pausado${bloqueados > 1 ? 's' : ''} agora.`}
      </p>
      <form className="nova-data" onSubmit={adicionar}>
        <label>Bairro novo<input value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} maxLength={40} /></label>
        <label>Taxa<input value={novo.taxa} onChange={(e) => setNovo({ ...novo, taxa: e.target.value })} inputMode="decimal" placeholder="8,00" /></label>
        <button type="submit" className="botao">Adicionar</button>
      </form>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <input type="search" placeholder="Buscar bairro" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar bairro" />
      <ul className="lista-bairros">
        {visiveis.map((b) => (
          <li key={b.nome} className={b.ativo === false ? 'pausado' : ''}>
            <b>{b.nome}</b>
            <CampoPreco rotulo="Taxa" valor={b.taxa} aoSalvar={(taxa) => salvarBairro({ ...b, taxa })} />
            <label className="chave">
              <input type="checkbox" checked={b.ativo !== false} onChange={(e) => agir(() => salvarBairro({ ...b, ativo: e.target.checked }))} />
              <span>{b.ativo === false ? 'Pausado' : 'Entregando'}</span>
            </label>
            <button type="button" className="botao-texto" onClick={() => window.confirm(`Remover ${b.nome} da lista?`) && agir(() => removerBairro(b.nome))}>Remover</button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Motoboys({ motoboys }) {
  const [novo, setNovo] = useState({ nome: '', telefone: '' })
  const [erro, setErro] = useState('')
  const salvar = (lista) => salvarLoja({ motoboys: lista }).then(() => setErro('')).catch((e) => setErro(e.message))

  function adicionar(e) {
    e.preventDefault()
    if (!novo.nome.trim() || somenteDigitos(novo.telefone).length < 10) return setErro('Informe o nome e o WhatsApp com DDD.')
    salvar([...motoboys, { nome: novo.nome.trim(), telefone: somenteDigitos(novo.telefone) }]).then(() => setNovo({ nome: '', telefone: '' }))
  }

  return (
    <section className="painel-bloco" aria-label="Motoboys">
      <h2>Motoboys</h2>
      <p className="dica">No pedido de delivery, o botão "Motoboy" mostra esta lista e manda a entrega direto para o WhatsApp de quem você escolher.</p>
      <form className="nova-data" onSubmit={adicionar}>
        <label>Nome<input value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} maxLength={30} /></label>
        <label>WhatsApp<input type="tel" value={novo.telefone} onChange={(e) => setNovo({ ...novo, telefone: mascaraTelefone(e.target.value) })} placeholder="(75) 9 0000-0000" /></label>
        <button type="submit" className="botao">Adicionar</button>
      </form>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <ul className="lista-simples">
        {motoboys.map((m) => (
          <li key={m.telefone}>
            <span><b>{m.nome}</b> {mascaraTelefone(m.telefone)}</span>
            <button type="button" className="botao-texto" onClick={() => salvar(motoboys.filter((x) => x.telefone !== m.telefone))}>Remover</button>
          </li>
        ))}
      </ul>
      {!motoboys.length && <p className="dica">Nenhum motoboy cadastrado. Sem a lista, o WhatsApp pergunta para quem mandar.</p>}
    </section>
  )
}

const MODOS_CARTAO = [
  ['desligado', 'No caixa', 'Crédito e débito: o cliente paga no caixa mostrando a senha.'],
  ['simulacao', 'Simulação', 'Para testar o totem: aprova sem cobrar nada. Não deixe ligado com a loja aberta.'],
  ['tef', 'Maquininha do totem', 'Cobra no pinpad do totem pela integração com a Stone (TEF).']
]

function Totem({ loja }) {
  const config = configTotem(loja)
  const [agente, setAgente] = useState(config.agente)
  const [erro, setErro] = useState('')
  const salvar = (campos) => salvarLoja({ totem: { ...config, ...campos } }).then(() => setErro('')).catch((e) => setErro(e.message))
  const [chave, setChave] = useState('')
  useEffect(() => { chaveTotem().then(setChave).catch((e) => setErro(e.message)) }, [])
  const link = `${window.location.origin}${window.location.pathname}#/totem/${chave}`

  return (
    <section className="painel-bloco" aria-label="Totem">
      <h2>Totem de autoatendimento</h2>
      <p className="dica">Endereço do totem: <b className="link-totem">{chave ? link : 'carregando…'}</b> Use só no aparelho: sem o link completo, o totem não abre. Pedidos do totem chegam como "Totem · Comer aqui" ou "Totem · Para levar", mesmo com o site em "Só encomendas". Para não usar no dia, é só deixar o aparelho desligado.</p>
      <fieldset>
        <legend>Cartão no totem</legend>
        <div className="seletor seletor-largo" role="group" aria-label="Cartão no totem">
          {MODOS_CARTAO.map(([id, nome]) => (
            <button key={id} type="button" aria-pressed={config.modo === id} onClick={() => salvar({ modo: id })}>{nome}</button>
          ))}
        </div>
      </fieldset>
      <p className="dica">{MODOS_CARTAO.find(([id]) => id === config.modo)[2]} Se a maquininha não responder, o totem volta sozinho para "pague no caixa".</p>
      {config.modo === 'tef' && (
        <label>
          Endereço do agente TEF (no próprio totem)
          <input value={agente} onChange={(e) => setAgente(e.target.value)} onBlur={() => agente.trim() !== config.agente && salvar({ agente: agente.trim() || AGENTE_PADRAO })} />
        </label>
      )}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
    </section>
  )
}

function Mesas() {
  const [quantas, setQuantas] = useState(12)
  const base = `${window.location.origin}${window.location.pathname}`

  return (
    <section className="painel-bloco" aria-label="QR das mesas">
      <h2>QR Code das mesas</h2>
      <p className="dica">É o mesmo QR para todas as mesas: o cardápio abre no modo "Na mesa" e o cliente busca o pedido no balcão pela senha. Escolha quantas cópias imprimir.</p>
      <div className="linha-botoes">
        <label className="campo-curto">
          Quantas cópias
          <input type="number" min="1" max="60" value={quantas} onChange={(e) => setQuantas(Math.max(1, Math.min(60, Number(e.target.value) || 1)))} />
        </label>
        <button type="button" className="botao" onClick={() => imprimirFolha('mesas')}>Imprimir os QR</button>
      </div>
      <div id="imprimir-mesas" className="grade-qr">
        {Array.from({ length: quantas }, (_, i) => (
          <figure key={i}>
            <QrCode texto={`${base}?mesa`} rotulo="QR para pedir da mesa" tamanho={140} />
            <figcaption><b>Peça pelo celular</b> Pague no caixa e retire no balcão</figcaption>
          </figure>
        ))}
      </div>
    </section>
  )
}

function Avaliacao() {
  if (!LOJA.linkAvaliacao) {
    return (
      <section className="painel-bloco" aria-label="Avaliação no Google">
        <h2>Avaliação no Google</h2>
        <p className="dica">
          Falta o link. No Perfil da Empresa do Google, toque em "Pedir avaliações" e copie o link. Ele é gratuito e não tem mensalidade.
          Depois é só colocar em <code>src/lib/config.js</code>, no campo <code>linkAvaliacao</code>.
        </p>
      </section>
    )
  }
  return (
    <section className="painel-bloco" aria-label="Avaliação no Google">
      <h2>Avaliação no Google</h2>
      <p className="dica">Cole no balcão. O mesmo link aparece para o cliente quando o pedido fica pronto.</p>
      <div id="imprimir-avaliacao" className="cartaz-avaliacao">
        <QrCode texto={LOJA.linkAvaliacao} rotulo="QR para avaliar no Google" />
        <b>Gostou? Avalie a gente no Google</b>
        <span>Aponte a câmera do celular</span>
      </div>
      <button type="button" className="botao" onClick={() => imprimirFolha('avaliacao')}>Imprimir cartaz</button>
    </section>
  )
}

export default function Loja({ bairros, loja }) {
  return (
    <div className="loja-painel">
      <Bairros bairros={bairros} />
      <Motoboys motoboys={loja.motoboys ?? []} />
      <Totem loja={loja} />
      <Mesas />
      <Avaliacao />
    </div>
  )
}
