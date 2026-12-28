import { useState } from 'react'
import Foto from '../../components/Foto.jsx'
import Icone from '../../components/Icone.jsx'
import { Quantidade } from './Bandeja.jsx'
import { brl } from '../../lib/formato.js'
import { precoInicial, precoInicialOriginal } from '../../lib/pedido.js'

const COMBOS = { id: 'combos', nome: 'Promoções' }

// Na maioria das categorias todos os itens têm a mesma foto. Nesse caso ela aparece uma vez,
// no topo, e o espaço dos cartões fica para o nome e a descrição inteira.
const fotoUnica = (lista) => (lista.length > 1 && lista.every((p) => p.foto && p.foto === lista[0].foto) ? lista[0].foto : null)

function Cartao({ item: p, comFoto, noPedido, aoEscolher, carrinho }) {
  const nome = p.nome ?? p.titulo
  const descricao = [p.unidade, p.descricao ?? p.texto].filter(Boolean).join(' · ')
  const temOpcoes = Boolean(p.tamanhos || p.sabores)
  const quantos = noPedido.reduce((s, it) => s + it.qtd, 0)
  // Sem opções (ou com uma só variação escolhida), o − e o + ficam no próprio cartão.
  const unico = noPedido.length === 1 && !temOpcoes ? noPedido[0] : null

  return (
    <li className={`totem-cartao ${quantos ? 'no-pedido' : ''}`}>
      <button type="button" className="totem-cartao-toque" onClick={() => aoEscolher(p)}>
        {comFoto && p.foto && <Foto src={p.foto} alt="" className="totem-cartao-foto" />}
        <span className="totem-cartao-nome">{p.numero && <small>{String(p.numero).padStart(2, '0')}</small>}{nome}</span>
        {descricao && <span className="totem-cartao-desc">{descricao}</span>}
      </button>
      <span className="totem-cartao-pe">
        <span className="totem-cartao-preco">
          {p.original && <s>{brl(precoInicialOriginal(p))}</s>}
          {p.tamanhos && <small>a partir de</small>}
          {brl(p.tamanhos ? precoInicial(p) : p.preco)}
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

export default function Cardapio({ vitrine, carrinho, aoEscolher }) {
  const categorias = vitrine.combos.length ? [COMBOS, ...vitrine.categorias] : vitrine.categorias
  const [escolhida, setEscolhida] = useState(null)
  const ativa = categorias.find((c) => c.id === escolhida) ?? categorias[0]
  if (!ativa) return <p className="totem-vazio">Nenhum item disponível agora. Peça no balcão.</p>

  const lista = ativa === COMBOS ? vitrine.combos : vitrine.produtos.filter((p) => p.aba === ativa.id)
  const foto = ativa === COMBOS ? null : fotoUnica(lista)
  const quantosEm = (cat) => carrinho.itens.reduce((s, it) => s + (
    (cat === COMBOS ? it.promocao_id : vitrine.produtos.find((p) => p.id === it.produto_id)?.aba === cat.id) ? it.qtd : 0), 0)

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

      {/* A chave faz a lista voltar ao topo ao trocar de categoria */}
      <section key={ativa.id} className="totem-lista" aria-labelledby="totem-categoria">
        <header className={foto ? 'com-foto' : ''}>
          {foto && <Foto src={foto} alt="" />}
          <h1 id="totem-categoria">{ativa.nome}{ativa.aviso && <small>{ativa.aviso}</small>}</h1>
        </header>
        <ul>
          {lista.map((p) => (
            <Cartao
              key={p.id}
              item={p}
              comFoto={!foto}
              noPedido={carrinho.itens.filter((it) => (ativa === COMBOS ? it.promocao_id : it.produto_id) === p.id)}
              aoEscolher={aoEscolher}
              carrinho={carrinho}
            />
          ))}
        </ul>
      </section>
    </div>
  )
}
