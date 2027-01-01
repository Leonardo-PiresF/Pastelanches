import { Fragment, useState } from 'react'
import Foto from '../../components/Foto.jsx'
import Icone from '../../components/Icone.jsx'
import { Quantidade } from './Bandeja.jsx'
import { Por, SeloCongelado } from '../../components/Preco.jsx'
import { brl } from '../../lib/formato.js'
import { precoInicial, precoInicialOriginal } from '../../lib/pedido.js'

const COMBOS = { id: 'combos', nome: 'Promoções' }
const METADES = ['pasteis', 'especiais']

// Na maioria das categorias todos os itens têm a mesma foto. Nesse caso ela aparece uma vez,
// no topo, e o espaço dos cartões fica para o nome e a descrição inteira.
const fotoUnica = (lista) => (lista.length > 1 && lista.every((p) => p.foto && p.foto === lista[0].foto) ? lista[0].foto : null)

function Cartao({ item: p, comFoto, noPedido, aoEscolher, carrinho }) {
  const nome = p.saborFixo ?? p.nome ?? p.titulo
  const descricao = p.saborFixo ? p.nome : p.descricao ?? p.texto
  const temOpcoes = !p.saborFixo && Boolean(p.tamanhos || p.sabores)
  const quantos = noPedido.reduce((s, it) => s + it.qtd, 0)
  // Sem opções (ou com uma só variação escolhida), o − e o + ficam no próprio cartão.
  const unico = noPedido.length === 1 && !temOpcoes ? noPedido[0] : null

  return (
    <li className={`totem-cartao ${quantos ? 'no-pedido' : ''}`}>
      <button type="button" className="totem-cartao-toque" onClick={() => aoEscolher(p)}>
        {comFoto && p.foto && <Foto src={p.foto} alt="" className="totem-cartao-foto" />}
        <SeloCongelado item={p} />
        <span className="totem-cartao-nome">{p.numero && <small>{String(p.numero).padStart(2, '0')}</small>}{nome}</span>
        {descricao && <span className="totem-cartao-desc">{descricao}</span>}
      </button>
      <span className="totem-cartao-pe">
        <span className="totem-cartao-preco">
          {p.original && <s>{brl(precoInicialOriginal(p))}</s>}
          {p.tamanhos && <small>a partir de</small>}
          <span className="totem-cartao-valor">{brl(p.tamanhos ? precoInicial(p) : p.preco)}{p.tipo !== 'combo' && <Por item={p} />}</span>
        </span>
        {unico
          ? <Quantidade valor={unico.qtd} rotulo={nome} aoMudar={(q) => carrinho.mudarQuantidade(unico.chave, q)} />
          : (
            <button type="button" className="totem-adicionar" aria-label={`${temOpcoes ? 'Escolher' : 'Adicionar'} ${nome}`} onClick={() => aoEscolher(p)}>
              {quantos > 0 && <b>{quantos}</b>}
              {temOpcoes ? 'Escolher' : <Icone nome="mais" tamanho={28} />}
            </button>
          )}
      </span>
    </li>
  )
}

// Na tela dos pastéis, cada sabor do tradicional vira um cartão: um toque e já está no pedido.
const abrirSabores = (p) => (p.sabores && p.sabores.max === 1 && !p.tamanhos
  ? p.sabores.opcoes.map((s) => ({ ...p, saborFixo: s }))
  : [p])

function Grade({ itens, comFoto, carrinho, aoEscolher }) {
  const doPedido = (p) => carrinho.itens.filter((it) => (p.tipo === 'combo'
    ? it.promocao_id === p.id
    : it.produto_id === p.id && (!p.saborFixo || it.detalhe === p.saborFixo)))
  return (
    <ul>
      {itens.map((p) => (
        <Cartao key={p.id + (p.saborFixo ?? '')} item={p} comFoto={comFoto} noPedido={doPedido(p)} aoEscolher={aoEscolher} carrinho={carrinho} />
      ))}
    </ul>
  )
}

export default function Cardapio({ vitrine, carrinho, aoEscolher }) {
  const [escolhida, setEscolhida] = useState(null)
  const itensDe = (cat) => (cat === COMBOS ? vitrine.combos : vitrine.produtos.filter((p) => p.aba === cat.id))

  // Pastéis e pastéis especiais dividem a mesma tela, metade para cada um.
  const metades = METADES.map((id) => vitrine.categorias.find((c) => c.id === id)).filter(Boolean)
  const dividir = metades.length === METADES.length
  const categorias = [
    ...(vitrine.combos.length ? [COMBOS] : []),
    ...vitrine.categorias.filter((c) => !dividir || c.id !== METADES[1])
  ]
  const ativa = categorias.find((c) => c.id === escolhida) ?? categorias[0]
  if (!ativa) return <p className="totem-vazio">Nenhum item disponível agora. Peça no balcão.</p>

  const naTela = (cat) => (dividir && cat.id === METADES[0] ? metades : [cat])
  const quantosEm = (cat) => {
    const ids = new Set(naTela(cat).flatMap(itensDe).map((p) => p.id))
    return carrinho.itens.reduce((s, it) => s + (ids.has(it.promocao_id ?? it.produto_id) ? it.qtd : 0), 0)
  }

  const partes = naTela(ativa)
  const lista = itensDe(ativa)
  const foto = fotoUnica(lista)
  const grupos = [...new Set(lista.map((p) => p.grupo ?? ''))]

  return (
    <div className="totem-cardapio">
      <nav className="totem-categorias" aria-label="Categorias">
        {categorias.map((c) => (
          <button key={c.id} type="button" aria-pressed={ativa.id === c.id} onClick={() => setEscolhida(c.id)}>
            {c.nome}
            {quantosEm(c) > 0 && <b aria-label={`${quantosEm(c)} no pedido`}>{quantosEm(c)}</b>}
          </button>
        ))}
      </nav>

      {partes.length > 1 ? (
        <div className="totem-metades">
          {partes.map((cat) => (
            <section key={cat.id} className="totem-lista" aria-label={cat.nome}>
              <header><h1>{cat.nome}</h1></header>
              <Grade itens={itensDe(cat).flatMap((p) => (cat.id === METADES[0] ? abrirSabores(p) : [p]))} comFoto={false} carrinho={carrinho} aoEscolher={aoEscolher} />
            </section>
          ))}
        </div>
      ) : (
        // A chave faz a lista voltar ao topo ao trocar de categoria
        <section key={ativa.id} className="totem-lista" aria-labelledby="totem-categoria">
          <header className={foto ? 'com-foto' : ''}>
            {foto && <Foto src={foto} alt="" />}
            <h1 id="totem-categoria">{ativa.nome}{ativa.dica && <small>{ativa.dica}</small>}</h1>
          </header>
          {grupos.map((grupo) => (
            <Fragment key={grupo}>
              {grupos.length > 1 && grupo && <h2>{grupo}</h2>}
              <Grade itens={lista.filter((p) => (p.grupo ?? '') === grupo)} comFoto={!foto} carrinho={carrinho} aoEscolher={aoEscolher} />
            </Fragment>
          ))}
        </section>
      )}
    </div>
  )
}
