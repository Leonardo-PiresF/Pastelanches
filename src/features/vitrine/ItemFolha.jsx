import { useRef, useState } from 'react'
import Folha from '../../components/Folha.jsx'
import Foto from '../../components/Foto.jsx'
import Icone from '../../components/Icone.jsx'
import Stepper from '../../components/Stepper.jsx'
import { Por, SeloCongelado } from '../../components/Preco.jsx'
import { brl } from '../../lib/formato.js'
import { precoDe, precoInicial, precoInicialOriginal } from '../../lib/pedido.js'
import { itemDePromocao, itemDeProduto } from './item.js'

// Grupo de escolha no padrão dos apps de delivery: faixa com o título e a regra, opções em linha.
// max 1 vira rádio; max maior vira caixa de marcar, travando as outras ao chegar no limite.
function Grupo({ titulo, nome, opcoes, valor, aoEscolher, obrigatorio, descricoes, max = 1 }) {
  const multipla = max > 1
  const marcados = multipla ? valor : valor ? [valor] : []
  const regra = multipla ? `Escolha até ${max} opções` : 'Escolha 1 opção'

  function alternar(opcao) {
    if (!multipla) return aoEscolher(opcao)
    aoEscolher(marcados.includes(opcao) ? marcados.filter((x) => x !== opcao) : [...marcados, opcao])
  }

  return (
    <fieldset className="grupo-opcoes">
      <legend>
        <span>
          <b>{titulo}</b>
          <small>{multipla && marcados.length ? `${marcados.length} de ${max} escolhidos` : regra}</small>
        </span>
        {obrigatorio && <span className={`selo-regra ${marcados.length ? 'ok' : ''}`}>{marcados.length ? 'Pronto' : 'Obrigatório'}</span>}
      </legend>
      {opcoes.map((o) => {
        const marcado = marcados.includes(o.nome)
        return (
          <label key={o.nome} className="opcao-linha">
            <span>
              {o.nome}
              {descricoes?.[o.nome] && <small>{descricoes[o.nome]}</small>}
            </span>
            {o.preco !== undefined && <span className="preco">{brl(o.preco)}</span>}
            <input
              type={multipla ? 'checkbox' : 'radio'}
              name={nome}
              checked={marcado}
              disabled={multipla && !marcado && marcados.length >= max}
              onChange={() => alternar(o.nome)}
            />
          </label>
        )
      })}
    </fieldset>
  )
}

function Conteudo({ alvo, aoAdicionar, aoFechar, Teclado }) {
  const { produto, promocao } = alvo
  const base = produto ?? promocao
  const nome = base.nome ?? base.titulo
  const [tamanho, setTamanho] = useState(produto?.tamanhos?.[0]?.nome ?? null)
  const multipla = (base.sabores?.max ?? 1) > 1
  const [sabor, setSabor] = useState(multipla ? [] : null)
  const [obs, setObs] = useState('')
  const [qtd, setQtd] = useState(1)
  const [digitando, setDigitando] = useState(false)
  const [aviso, setAviso] = useState('')
  const botao = useRef(null)

  const preco = produto ? precoDe(produto, tamanho) : promocao.preco
  const opcoes = base.sabores

  function adicionar() {
    const escolhido = multipla ? sabor.join(opcoes.max === 2 ? ' / ' : ', ') : sabor
    if (opcoes && !escolhido) return setAviso(`Escolha ${opcoes.rotulo.toLowerCase()} para continuar.`)
    const item = produto
      ? itemDeProduto(produto, { tamanho, sabor: escolhido, obs, qtd, preco })
      : itemDePromocao(promocao, { sabor: escolhido, obs, qtd })
    aoAdicionar(item, botao.current.getBoundingClientRect())
  }

  return (
    <div className="item-folha">
      <div className={`item-folha-capa ${base.foto ? '' : 'sem-foto'}`}>
        {base.foto && <Foto src={base.foto} alt={nome} />}
        <button type="button" className="botao-flutuante" onClick={aoFechar} aria-label="Fechar"><Icone nome="fechar" /></button>
      </div>

      <div className="item-folha-cabeca">
        <SeloCongelado item={base} />
        <h2>{nome}</h2>
        {(base.descricao || base.texto) && <p>{base.descricao ?? base.texto}</p>}
        <span className={`preco ${produto?.original ? 'preco-promo' : ''}`}>
          {produto?.original && <s>{brl(precoInicialOriginal(produto))}</s>}
          {produto?.tamanhos ? `a partir de ${brl(precoInicial(produto))}` : brl(preco)}
          {produto && <Por item={produto} />}
        </span>
      </div>

      {produto?.tamanhos && (
        <Grupo titulo="Tamanho" nome="tamanho" opcoes={produto.tamanhos} valor={tamanho} aoEscolher={setTamanho} />
      )}
      {opcoes && (
        <Grupo
          titulo={opcoes.rotulo}
          nome="sabor"
          opcoes={opcoes.opcoes.map((nome) => ({ nome }))}
          descricoes={opcoes.descricoes}
          max={opcoes.max}
          valor={sabor}
          aoEscolher={(s) => { setSabor(s); setAviso('') }}
          obrigatorio
        />
      )}

      {/* No totem não há teclado físico: a observação usa o teclado da própria tela. */}
      {Teclado ? (
        <div className="campo-obs">
          <button type="button" className="campo-toque" onClick={() => setDigitando(true)}>{obs || 'Alguma observação? Ex.: sem cebola'}</button>
          {digitando && <Teclado valor={obs} aoMudar={setObs} maximo={200} aoFechar={() => setDigitando(false)} />}
        </div>
      ) : (
        <label className="campo-obs">
          <span>Alguma observação?</span>
          <textarea rows="2" maxLength={200} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: sem cebola, bem passado" />
        </label>
      )}

      <div className="item-folha-acoes">
        {aviso && <p className="erro-campo" role="alert">{aviso}</p>}
        <div>
          <Stepper valor={qtd} aoMudar={setQtd} rotulo={nome} minimo={1} />
          <button ref={botao} type="button" className="botao botao-largo botao-com-valor" onClick={adicionar}>
            <span>Adicionar</span>
            <span>{brl(preco * qtd)}</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export default function ItemFolha({ alvo, aoFechar, aoAdicionar, Teclado = null }) {
  const base = alvo?.produto ?? alvo?.promocao
  return (
    <Folha aberta={Boolean(alvo)} aoFechar={aoFechar} titulo={base?.nome ?? base?.titulo ?? ''} comTopo={false} classe="folha-item">
      {alvo && <Conteudo key={base.id} alvo={alvo} aoAdicionar={aoAdicionar} aoFechar={aoFechar} Teclado={Teclado} />}
    </Folha>
  )
}
