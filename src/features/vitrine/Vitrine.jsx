import { useMemo, useState } from 'react'
import Destaques from './Destaques.jsx'
import { Abas, AtalhosFesta, Linhas, Listas, MaisPedidos, ParaFesta, buscar } from './Cardapio.jsx'
import ItemFolha from './ItemFolha.jsx'
import Checkout from './Checkout.jsx'
import Sacola from './Sacola.jsx'
import { itemDePromocao, itemDeProduto } from './item.js'
import { voar } from './voo.js'
import { useCatalogo } from '../../hooks/useCatalogo.js'
import { useCarrinho } from '../../hooks/useCarrinho.js'
import { useRecebimento } from '../../hooks/useRecebimento.js'
import { Carregando, Erro } from '../../components/Estado.jsx'
import Icone from '../../components/Icone.jsx'
import Topo from '../../components/Topo.jsx'
import { BANNER_PADRAO } from '../../data/cardapio.js'
import { LOJA, arquivo, categoriasDe } from '../../lib/config.js'
import { brl } from '../../lib/formato.js'
import { pedidoEmAndamento } from '../../lib/meusPedidos.js'
import { aVenda, comPromocao, montarCardapio, promocoesDeHoje, promocoesFuturas } from '../../lib/pedido.js'
import '../../styles/vitrine.css'

const MODOS = [['delivery', 'Delivery', 'moto'], ['retirada', 'Retirar', 'loja'], ['mesa', 'Na mesa', 'mesa']]
// O QR colado nas mesas abre o cardápio já no modo "Na mesa" (link com ?mesa).
const mesaQr = new URLSearchParams(window.location.search).has('mesa')
const enderecoCurto = LOJA.endereco.split(',').slice(0, 2).join(',')

function detalheDoModo(modo, bairros) {
  if (modo === 'delivery') return bairros.length ? 'Taxa de entrega conforme o bairro · pague na entrega ou por Pix' : 'Entrega indisponível no momento'
  if (modo === 'mesa') return 'Pague no caixa e retire no balcão com a senha'
  return `Retire no balcão · ${enderecoCurto}`
}

export default function Vitrine() {
  const { dados, erro, carregando, recarregar } = useCatalogo()
  const recebe = useRecebimento(dados?.loja)
  const carrinho = useCarrinho('cardapio')
  const [modo, setModo] = useState(mesaQr ? 'mesa' : 'delivery')
  const [alvo, setAlvo] = useState(null)
  const [checkout, setCheckout] = useState(false)
  const [termo, setTermo] = useState('')
  const acompanhar = useMemo(pedidoEmAndamento, [])

  const vitrine = useMemo(() => {
    if (!dados) return null
    const hoje = promocoesDeHoje(dados.promocoes)
    const todas = categoriasDe(dados.loja)
    const cardapio = montarCardapio(dados)
    const comNome = (p, lista, id) => ({ ...p, categoriaNome: lista.find((c) => c.id === id)?.nome })
    const produtos = cardapio.produtos.map((p) => comNome(p, cardapio.categorias, p.aba))
    const festa = aVenda(dados.produtos, todas)
      .filter((p) => p.catalogo === 'festa')
      .map((p) => comNome(comPromocao(p, hoje), todas.festa, p.categoria))
    return {
      festa,
      categoriasFesta: todas.festa.filter((c) => festa.some((p) => p.categoria === c.id)),
      produtos,
      destaques: produtos.filter((p) => p.destaque && p.foto),
      promocoes: hoje,
      futuras: promocoesFuturas(dados.promocoes),
      categorias: cardapio.categorias
    }
  }, [dados])

  function escolherProduto(produto, origem) {
    if (produto.tamanhos || produto.sabores) return setAlvo({ produto })
    carrinho.adicionar(itemDeProduto(produto, { preco: produto.preco }))
    voar(origem.getBoundingClientRect(), produto.foto)
  }

  function escolherPromocao(promocao, origem) {
    if (promocao.sabores) return setAlvo({ promocao })
    carrinho.adicionar(itemDePromocao(promocao, {}))
    voar(origem.getBoundingClientRect(), promocao.foto)
  }

  // Promoção de preço: leva ao item (se for um só) ou à categoria em promoção.
  function verPromocao(promocao) {
    const [id] = promocao.alvo.produtos
    const produto = promocao.alvo.produtos.length === 1 && vitrine.produtos.find((p) => p.id === id)
    if (produto) return setAlvo({ produto })
    const categoria = promocao.alvo.categorias[0] ?? vitrine.produtos.find((p) => promocao.alvo.produtos.includes(p.id))?.aba
    document.getElementById(`cat-${categoria}`)?.scrollIntoView({ behavior: 'smooth' })
  }

  function adicionarDaFolha(item, origem) {
    setAlvo(null)
    carrinho.adicionar(item)
    voar(origem, item.foto)
  }

  if (carregando) return <Carregando texto="Abrindo o cardápio…" />
  if (!dados) return <Erro texto={erro} aoTentar={recarregar} />

  const cozinhaAberta = recebe.aberto
  const bairros = dados.bairros.filter((b) => b.ativo !== false)
  const resultados = buscar(vitrine.produtos, termo)
  const resultadosFesta = buscar(vitrine.festa, termo)
  // Promoção entra na busca com a cara de um item do cardápio; o toque abre a promoção.
  const resultadosPromo = buscar(vitrine.promocoes, termo)
    .map((p) => ({ id: p.id, nome: p.titulo, descricao: p.texto, preco: p.preco, foto: p.foto, promocao: p }))
  const total = resultados.length + resultadosFesta.length + resultadosPromo.length
  const buscando = termo.trim().length > 0
  const banner = dados.loja.banner ?? BANNER_PADRAO

  return (
    <div className="vitrine">
      <Topo atual="cardapio" />

      <header className="loja">
        <div className="loja-capa">
          <img src={arquivo('/fotos/capa-pastel.webp')} alt="" fetchPriority="high" />
        </div>
        <div className="loja-cartao">
          <img className="loja-logo" src={arquivo('/logo.webp')} alt="" width="96" height="96" />
          <div className="loja-nome">
            <h1>{LOJA.nome}</h1>
            <p className="loja-meta">
              <span className={`status ${cozinhaAberta ? 'aberto' : 'pausado'}`}>
                {cozinhaAberta ? `Aberto até ${recebe.fechaAs ?? LOJA.fechaAs}` : 'Agora só encomendas'}
              </span>
              <span><Icone nome="local" tamanho={16} />{enderecoCurto}</span>
            </p>
          </div>

          <div className="loja-pedir">
            {mesaQr ? null : (
              <div className="seletor-modo" role="group" aria-label="Como você quer pedir">
                {MODOS.map(([id, nome, icone]) => (
                  <button key={id} type="button" aria-pressed={modo === id} onClick={() => setModo(id)}>
                    <Icone nome={icone} tamanho={18} />{nome}
                  </button>
                ))}
              </div>
            )}
            <p className="loja-modo">{detalheDoModo(modo, bairros)}</p>
          </div>
        </div>
      </header>

      <div className="faixas">
        {acompanhar && (
          <a className="faixa-acompanhar" href={`#/pedido/${acompanhar}`}>
            <Icone nome="relogio" />
            <span>Acompanhar meu último pedido</span>
            <Icone nome="seta" />
          </a>
        )}
        {!cozinhaAberta && (
          <p className="faixa-fechado" role="status">
            {recebe.volta
              ? `Os pedidos do cardápio voltam ${recebe.volta}. Até lá, a loja recebe só encomendas de salgados para festa.`
              : 'Neste momento a loja está aceitando só encomendas de salgados para festa. O cardápio fica para consulta.'}
          </p>
        )}
      </div>

      <div className="vitrine-corpo">
        <label className="busca">
          <Icone nome="busca" />
          <input type="search" value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Buscar no cardápio ou pelo número" aria-label="Buscar no cardápio" />
        </label>
        <div className="vitrine-navegacao">
          {!buscando && <Abas categorias={vitrine.categorias} inicio={vitrine.festa.length > 0 && <a className="aba-festa" href="#/encomenda">Encomendas para festa</a>} />}
        </div>

        <main className="vitrine-conteudo">
          {buscando ? (
            <section className="categoria" aria-live="polite">
              <h2 className="titulo-secao">{total ? `${total} resultado${total > 1 ? 's' : ''}` : 'Nada encontrado'}</h2>
              {resultadosPromo.length > 0 && (
                <>
                  <h3 className="subtitulo-busca">Promoção de hoje</h3>
                  <Linhas produtos={resultadosPromo} aoEscolher={(p, origem) => escolherPromocao(p.promocao, origem)} />
                </>
              )}
              {resultadosPromo.length > 0 && resultados.length > 0 && <h3 className="subtitulo-busca">Cardápio</h3>}
              {resultados.length > 0 && <Linhas produtos={resultados} aoEscolher={escolherProduto} />}
              {resultadosFesta.length > 0 && (
                <>
                  <h3 className="subtitulo-busca">Para encomendar</h3>
                  <ParaFesta produtos={resultadosFesta} />
                </>
              )}
              {!total && <p className="dica">Tente outro nome, um ingrediente ou o número do pastel especial.</p>}
            </section>
          ) : (
            <>
              <Destaques promocoes={vitrine.promocoes} futuras={vitrine.futuras} encomenda={banner} aoEscolher={escolherPromocao} aoVer={verPromocao} />
              <AtalhosFesta categorias={vitrine.categoriasFesta} />
              <MaisPedidos produtos={vitrine.destaques} aoEscolher={escolherProduto} />

              <Listas categorias={vitrine.categorias} produtos={vitrine.produtos} aoEscolher={escolherProduto} />
            </>
          )}
        </main>

        <Sacola carrinho={carrinho} modo={modo} cozinhaAberta={cozinhaAberta} aoFechar={() => setCheckout(true)} />
      </div>

      <footer className="vitrine-rodape">
        <img src={arquivo('/logo.webp')} alt="" width="48" height="48" loading="lazy" />
        <p>
          <b>{LOJA.nome}</b><br />
          {LOJA.endereco}<br />
          {LOJA.telefone} · WhatsApp {LOJA.whatsappExibicao}
        </p>
      </footer>

      {carrinho.quantidade > 0 && (
        <button type="button" className="barra-carrinho" onClick={() => setCheckout(true)}>
          <span className="barra-carrinho-icone" data-destino-voo>
            <Icone nome="sacola" tamanho={22} />
            <span className="contador-carrinho">{carrinho.quantidade}</span>
          </span>
          <span className="barra-carrinho-acao">Ver sacola</span>
          <span className="barra-carrinho-total">{brl(carrinho.total)}</span>
        </button>
      )}

      <ItemFolha alvo={alvo} aoFechar={() => setAlvo(null)} aoAdicionar={adicionarDaFolha} />
      <Checkout
        aberto={checkout}
        aoFechar={() => setCheckout(false)}
        carrinho={carrinho}
        modo={modo}
        aoMudarModo={setModo}
        bairros={bairros}
        cozinhaAberta={cozinhaAberta}
      />
    </div>
  )
}
