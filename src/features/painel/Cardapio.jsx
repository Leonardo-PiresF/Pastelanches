import { useState } from 'react'
import CampoPreco from './CampoPreco.jsx'
import CampoFoto from './CampoFoto.jsx'
import { TIPOS_PREPARO, categoriasDe } from '../../lib/config.js'
import { criarProduto, removerProduto, salvarLoja, salvarProduto } from '../../lib/db.js'

const normalizar = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const numero = (v) => Number(String(v).replace(/\s|R\$/g, '').replace(',', '.'))
const precoValido = (v) => String(v).trim() !== '' && Number.isFinite(numero(v)) && numero(v) > 0

// Identificador a partir do nome ("Pastel de vento" vira "pastel-de-vento"), sem repetir um que já existe.
function novoId(nome, usados) {
  const base = normalizar(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item'
  let id = base
  for (let n = 2; usados.has(id); n++) id = `${base}-${n}`
  return id
}

const NOMES_CATALOGO = { cardapio: 'Cardápio do dia', festa: 'Salgados de festa' }

// ---------------------------------------------------------------
// Novo item
// ---------------------------------------------------------------
function NovoItem({ catalogo, categorias, produtos, aoFechar }) {
  const [f, setF] = useState({ categoria: categorias[0]?.id ?? '', nome: '', descricao: '', unidade: catalogo === 'festa' ? '25 un' : '', preco: '', tamanhos: [] })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const mudar = (campo) => (e) => setF({ ...f, [campo]: e.target.value })
  const mudarTamanho = (i, campo, valor) => setF({ ...f, tamanhos: f.tamanhos.map((t, j) => (j === i ? { ...t, [campo]: valor } : t)) })
  const comTamanhos = f.tamanhos.length > 0

  async function salvar(e) {
    e.preventDefault()
    if (!f.categoria) return setErro('Crie uma categoria antes de adicionar itens.')
    if (!f.nome.trim()) return setErro('Dê um nome ao item.')
    if (comTamanhos && f.tamanhos.some((t) => !t.nome.trim() || !precoValido(t.preco))) return setErro('Preencha o nome e o preço de cada tamanho.')
    if (!comTamanhos && !precoValido(f.preco)) return setErro('Informe o preço.')
    setErro('')
    setSalvando(true)
    try {
      await criarProduto({
        id: novoId(f.nome, new Set(produtos.map((p) => p.id))),
        catalogo,
        categoria: f.categoria,
        nome: f.nome.trim(),
        descricao: f.descricao.trim() || null,
        unidade: f.unidade.trim() || null,
        preco: comTamanhos ? null : numero(f.preco),
        tamanhos: comTamanhos ? f.tamanhos.map((t) => ({ nome: t.nome.trim(), preco: numero(t.preco) })) : null,
        disponivel: true,
        destaque: false,
        ordem: Math.max(0, ...produtos.map((p) => p.ordem ?? 0)) + 1
      })
      aoFechar()
    } catch (e2) {
      setErro(e2.message)
      setSalvando(false)
    }
  }

  return (
    <form className="painel-bloco formulario editor-novo" onSubmit={salvar} noValidate>
      <h2>Novo item em {NOMES_CATALOGO[catalogo]}</h2>
      <label>
        Categoria
        <select value={f.categoria} onChange={mudar('categoria')}>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </label>
      <label>Nome<input value={f.nome} onChange={mudar('nome')} maxLength={60} placeholder="Ex.: Pastel de vento" /></label>
      <label>Descrição (opcional)<input value={f.descricao} onChange={mudar('descricao')} maxLength={160} placeholder="Ingredientes ou detalhe que ajuda o cliente" /></label>
      {catalogo === 'festa' && <label>Quantidade por pedido<input value={f.unidade} onChange={mudar('unidade')} maxLength={20} /></label>}

      {comTamanhos ? (
        <fieldset>
          <legend>Tamanhos</legend>
          {f.tamanhos.map((t, i) => (
            <div key={i} className="linha-tamanho">
              <input aria-label="Nome do tamanho" value={t.nome} onChange={(e) => mudarTamanho(i, 'nome', e.target.value)} placeholder="Ex.: Grande" maxLength={30} />
              <input aria-label="Preço do tamanho" inputMode="decimal" value={t.preco} onChange={(e) => mudarTamanho(i, 'preco', e.target.value)} placeholder="R$" maxLength={8} />
              <button type="button" className="botao-texto" onClick={() => setF({ ...f, tamanhos: f.tamanhos.filter((_, j) => j !== i) })}>Tirar</button>
            </div>
          ))}
          <button type="button" className="botao-texto" onClick={() => setF({ ...f, tamanhos: [...f.tamanhos, { nome: '', preco: '' }] })}>+ Outro tamanho</button>
        </fieldset>
      ) : (
        <>
          <label>Preço<input inputMode="decimal" value={f.preco} onChange={mudar('preco')} placeholder="Ex.: 14,00" maxLength={8} /></label>
          <button type="button" className="botao-texto alinhar-inicio" onClick={() => setF({ ...f, tamanhos: [{ nome: '', preco: '' }, { nome: '', preco: '' }] })}>
            Tem tamanhos com preços diferentes?
          </button>
        </>
      )}

      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <div className="linha-botoes">
        <button type="button" className="botao botao-secundario" onClick={aoFechar}>Cancelar</button>
        <button type="submit" className="botao" disabled={salvando}>{salvando ? 'Salvando…' : 'Adicionar ao cardápio'}</button>
      </div>
      <p className="dica">O item entra no cardápio na hora. Foto e destaque você coloca depois, na linha dele.</p>
    </form>
  )
}

// ---------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------
function Categorias({ catalogo, loja, produtos, aoFechar }) {
  const todas = categoriasDe(loja)
  const lista = todas[catalogo]
  const [nova, setNova] = useState('')
  const [erro, setErro] = useState('')

  async function gravar(novaLista) {
    setErro('')
    try {
      await salvarLoja({ categorias: { ...todas, [catalogo]: novaLista } })
    } catch (e) {
      setErro(e.message)
    }
  }

  const mudar = (i, campos) => gravar(lista.map((c, j) => (j === i ? { ...c, ...campos } : c)))
  const mover = (i, passo) => {
    const nova2 = [...lista]
    ;[nova2[i], nova2[i + passo]] = [nova2[i + passo], nova2[i]]
    gravar(nova2)
  }
  const quantos = (id) => produtos.filter((p) => p.catalogo === catalogo && p.categoria === id).length

  function adicionar(e) {
    e.preventDefault()
    if (!nova.trim()) return
    const usados = new Set([...todas.cardapio, ...todas.festa].map((c) => c.id))
    gravar([...lista, { id: novoId(nova, usados), nome: nova.trim() }])
    setNova('')
  }

  return (
    <section className="painel-bloco editor-categorias" aria-label="Categorias">
      <h2>Categorias de {NOMES_CATALOGO[catalogo]}</h2>
      <p className="dica">A ordem aqui é a ordem das abas no site. O preparo vira o selo no pedido (frito, assado…){catalogo === 'festa' ? ' e, em encomenda, "Assado" só pode ser pedido a partir do dia seguinte' : ''}.</p>
      <ul className="lista-categorias">
        {lista.map((c, i) => (
          <li key={c.id}>
            <input aria-label="Nome da categoria" defaultValue={c.nome} maxLength={40}
              onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== c.nome && mudar(i, { nome: e.target.value.trim() })} />
            <input aria-label="Aviso da categoria" defaultValue={c.dica ?? ''} maxLength={140} placeholder="Aviso embaixo do título (opcional)"
              onBlur={(e) => e.target.value.trim() !== (c.dica ?? '') && mudar(i, { dica: e.target.value.trim() || null })} />
            <select aria-label="Preparo" value={c.preparo ?? ''} onChange={(e) => mudar(i, { preparo: e.target.value || null })}>
              <option value="">Sem selo</option>
              {Object.entries(TIPOS_PREPARO).map(([id, t]) => <option key={id} value={id}>{t.nome}</option>)}
            </select>
            <span className="acoes-categoria">
              <button type="button" className="botao-icone" aria-label={`Subir ${c.nome}`} disabled={i === 0} onClick={() => mover(i, -1)}>↑</button>
              <button type="button" className="botao-icone" aria-label={`Descer ${c.nome}`} disabled={i === lista.length - 1} onClick={() => mover(i, 1)}>↓</button>
              <button type="button" className="botao-texto" disabled={quantos(c.id) > 0}
                title={quantos(c.id) ? 'Tire ou mude os itens desta categoria antes de removê-la' : undefined}
                onClick={() => gravar(lista.filter((_, j) => j !== i))}>
                Remover
              </button>
            </span>
          </li>
        ))}
      </ul>
      <form className="linha-nova-categoria" onSubmit={adicionar}>
        <input aria-label="Nova categoria" value={nova} onChange={(e) => setNova(e.target.value)} placeholder="Nova categoria, ex.: Sobremesas" maxLength={40} />
        <button type="submit" className="botao">Criar</button>
      </form>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <div className="linha-botoes"><button type="button" className="botao botao-secundario" onClick={aoFechar}>Fechar</button></div>
    </section>
  )
}

// ---------------------------------------------------------------
// Item existente
// ---------------------------------------------------------------
// Tira do cardápio só o sabor que acabou (o suco de caju, por exemplo) e deixa o item à venda.
function SaboresEmFalta({ sabores, aoSalvar }) {
  const emFalta = sabores.em_falta ?? []
  const alternar = (s) => aoSalvar({
    ...sabores,
    em_falta: emFalta.includes(s) ? emFalta.filter((x) => x !== s) : [...emFalta, s]
  }).catch(() => {}) // o aviso do erro já aparece no topo da tela
  return (
    <div className="sabores-em-falta">
      <p className="dica">Toque no que acabou. Some do site e do totem até você tocar de novo.</p>
      {sabores.opcoes.map((s) => (
        <button key={s} type="button" aria-pressed={emFalta.includes(s)} onClick={() => alternar(s)}>
          {s}{emFalta.includes(s) && ' · em falta'}
        </button>
      ))}
    </div>
  )
}

function LinhaProduto({ produto: p, categorias, aoErro }) {
  const [editando, setEditando] = useState(false)
  const [excluindo, setExcluindo] = useState(false)
  const [verSabores, setVerSabores] = useState(false)
  const saboresEmFalta = p.sabores?.em_falta ?? []
  const salvar = (campos) => salvarProduto(p.id, campos).catch((e) => { aoErro(e.message); throw e })

  return (
    <li className={`linha-produto ${p.disponivel ? '' : 'em-falta'}`}>
      <div className="linha-produto-nome">
        {editando ? (
          <>
            <input aria-label="Nome" defaultValue={p.nome} maxLength={60} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== p.nome && salvar({ nome: e.target.value.trim() })} />
            <input aria-label="Descrição" defaultValue={p.descricao ?? ''} maxLength={160} placeholder="Descrição"
              onBlur={(e) => e.target.value.trim() !== (p.descricao ?? '') && salvar({ descricao: e.target.value.trim() || null })} />
            <select aria-label="Categoria" value={p.categoria} onChange={(e) => salvar({ categoria: e.target.value })}>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </>
        ) : (
          <>
            <b>{p.numero && <span className="numero">{String(p.numero).padStart(2, '0')}</span>}{p.nome}</b>
            {(p.unidade || p.descricao) && <small>{[p.unidade, p.descricao].filter(Boolean).join(' · ')}</small>}
          </>
        )}
      </div>

      <div className="linha-produto-precos">
        {p.tamanhos
          ? p.tamanhos.map((t, i) => (
            <CampoPreco
              key={t.nome}
              rotulo={t.nome}
              valor={t.preco}
              aoSalvar={(preco) => salvar({ tamanhos: p.tamanhos.map((x, j) => (j === i ? { ...x, preco } : x)) })}
            />
          ))
          : <CampoPreco rotulo="Preço" valor={p.preco} aoSalvar={(preco) => salvar({ preco })} />}
      </div>

      <div className="linha-produto-chaves">
        <label className="chave">
          <input type="checkbox" checked={p.disponivel} onChange={(e) => salvar({ disponivel: e.target.checked })} />
          <span>{p.disponivel ? 'Tem hoje' : 'Em falta'}</span>
        </label>
        {p.catalogo === 'cardapio' && (
          <>
            <CampoFoto rotulo={`Foto de ${p.nome}`} valor={p.foto} aoMudar={(foto) => salvar(foto ? { foto } : { foto: null, destaque: false })} />
            <label className="chave">
              <input type="checkbox" checked={p.destaque} disabled={!p.foto} onChange={(e) => salvar({ destaque: e.target.checked })} />
              <span>Destaque</span>
            </label>
          </>
        )}
        {p.sabores && (
          <button type="button" className="botao botao-secundario botao-sabores" aria-expanded={verSabores} onClick={() => setVerSabores(!verSabores)}>
            {p.sabores.rotulo} em falta{saboresEmFalta.length > 0 && <b>{saboresEmFalta.length}</b>}
          </button>
        )}
        <button type="button" className="botao-texto" onClick={() => setEditando(!editando)}>{editando ? 'Pronto' : 'Editar'}</button>
        {excluindo ? (
          <span className="confirmar-exclusao">
            Excluir de vez?
            <button type="button" className="botao-texto" onClick={() => removerProduto(p.id).catch((e) => aoErro(e.message))}>Sim, excluir</button>
            <button type="button" className="botao-texto" onClick={() => setExcluindo(false)}>Não</button>
          </span>
        ) : (
          <button type="button" className="botao-texto" onClick={() => setExcluindo(true)}>Excluir</button>
        )}
      </div>

      {verSabores && <SaboresEmFalta sabores={p.sabores} aoSalvar={(sabores) => salvar({ sabores })} />}
    </li>
  )
}

export default function Cardapio({ produtos, loja }) {
  const [catalogo, setCatalogo] = useState('cardapio')
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState('')
  const [aberto, setAberto] = useState(null) // 'item' | 'categorias'

  const categorias = categoriasDe(loja)[catalogo]
  const termo = normalizar(busca.trim())
  const visiveis = produtos.filter((p) =>
    p.catalogo === catalogo && (!termo || normalizar(p.nome).includes(termo) || String(p.numero) === termo))
  const emFalta = produtos.reduce((n, p) => n + (p.disponivel ? p.sabores?.em_falta?.length ?? 0 : 1), 0)
  const semCategoria = visiveis.filter((p) => !categorias.some((c) => c.id === p.categoria))
  const trocarCatalogo = (c) => { setCatalogo(c); setAberto(null) }

  return (
    <section className="cardapio-editor" aria-label="Cardápio e preços">
      <div className="barra-ferramentas">
        <div className="seletor" role="group" aria-label="Catálogo">
          <button type="button" aria-pressed={catalogo === 'cardapio'} onClick={() => trocarCatalogo('cardapio')}>Cardápio do dia</button>
          <button type="button" aria-pressed={catalogo === 'festa'} onClick={() => trocarCatalogo('festa')}>Salgados de festa</button>
        </div>
        <input type="search" placeholder="Buscar pelo nome ou número" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar produto" />
        {emFalta > 0 && <span className="aviso-falta">{emFalta} em falta</span>}
        <button type="button" className="botao" onClick={() => setAberto('item')}>Novo item</button>
        <button type="button" className="botao botao-secundario" onClick={() => setAberto('categorias')}>Categorias</button>
      </div>
      <p className="dica">O preço salva sozinho quando você sai do campo. "Em falta" esconde o item do cardápio na hora.</p>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}

      {aberto === 'item' && <NovoItem key={catalogo} catalogo={catalogo} categorias={categorias} produtos={produtos} aoFechar={() => setAberto(null)} />}
      {aberto === 'categorias' && <Categorias catalogo={catalogo} loja={loja} produtos={produtos} aoFechar={() => setAberto(null)} />}

      {[...categorias, ...(semCategoria.length ? [{ id: null, nome: 'Sem categoria (não aparece no site)' }] : [])].map((cat) => {
        const lista = cat.id === null ? semCategoria : visiveis.filter((p) => p.categoria === cat.id)
        if (!lista.length) return null
        return (
          <section key={cat.id ?? 'sem'} className="grupo-produtos">
            <h2>{cat.nome}</h2>
            <ul>{lista.map((p) => <LinhaProduto key={p.id} produto={p} categorias={categorias} aoErro={setErro} />)}</ul>
          </section>
        )
      })}
      {!visiveis.length && <p className="estado estado-vazio">{busca ? `Nada encontrado com "${busca}".` : 'Nenhum item ainda. Use "Novo item".'}</p>}
    </section>
  )
}
