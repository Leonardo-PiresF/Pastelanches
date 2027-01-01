import { useState } from 'react'
import CampoPreco from './CampoPreco.jsx'
import CampoFoto from './CampoFoto.jsx'
import { TIPOS_PREPARO, categoriaDe, categoriasDe } from '../../lib/config.js'
import { vendidoPor } from '../../lib/formato.js'
import { criarProduto, removerProduto, salvarLoja, salvarProduto, salvarOpcaoEmFalta } from '../../lib/db.js'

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
              <button type="button" className="botao-texto" disabled={quantos(c.id) > 0 || c.festa}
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
// Bloqueia só a opção que acabou (o suco de caju, a água com gás) e deixa o item à venda.
const MUITAS = 14 // acima disso (pizza, "à sua escolha") a lista abre no botão

function Opcoes({ produto: p, aoErro }) {
  const grupos = [
    p.tamanhos && { campo: 'tamanhos', opcoes: p.tamanhos.map((t) => [t.nome, Boolean(t.em_falta)]) },
    p.sabores && { campo: 'sabores', opcoes: p.sabores.opcoes.map((s) => [s, Boolean(p.sabores.em_falta?.includes(s))]) }
  ].filter(Boolean)
  const todas = grupos.flatMap((g) => g.opcoes)
  const [aberto, setAberto] = useState(todas.length <= MUITAS)
  if (!todas.length) return null
  const bloqueadas = todas.filter(([, falta]) => falta).length

  return (
    <div className="opcoes-produto">
      {todas.length > MUITAS && (
        <button type="button" className="botao botao-secundario" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
          {aberto ? 'Esconder opções' : `Bloquear opções (${todas.length})`}{bloqueadas > 0 && <b>{bloqueadas}</b>}
        </button>
      )}
      {aberto && grupos.map(({ campo, opcoes }) => (
        <div key={campo} role="group" aria-label={`Opções de ${p.nome}`}>
          {opcoes.map(([nome, falta]) => (
            <button key={nome} type="button" className="opcao-produto" aria-pressed={falta}
              onClick={() => salvarOpcaoEmFalta(p.id, campo, nome, !falta).catch((e) => aoErro(e.message))}>
              {nome}{falta && ' · bloqueado'}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

function LinhaProduto({ produto: p, categorias, naHora, aoErro }) {
  const [editando, setEditando] = useState(false)
  const [excluindo, setExcluindo] = useState(false)
  const salvar = (campos) => salvarProduto(p.id, campos).catch((e) => { aoErro(e.message); throw e })

  return (
    <li className={`linha-produto ${p.disponivel ? '' : 'em-falta'}`}>
      <div className="linha-produto-nome">
        {editando ? (
          <>
            <input aria-label="Nome" defaultValue={p.nome} maxLength={60} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== p.nome && salvar({ nome: e.target.value.trim() })} />
            <input aria-label="Descrição" defaultValue={p.descricao ?? ''} maxLength={160} placeholder="Descrição"
              onBlur={(e) => e.target.value.trim() !== (p.descricao ?? '') && salvar({ descricao: e.target.value.trim() || null })} />
            <input aria-label="Quantidade da porção" defaultValue={p.unidade ?? ''} maxLength={20} placeholder="Porção, ex.: 25 un (vazio = unidade)"
              onBlur={(e) => e.target.value.trim() !== (p.unidade ?? '') && salvar({ unidade: e.target.value.trim() || null })} />
            <select aria-label="Categoria" value={p.categoria} onChange={(e) => salvar({ categoria: e.target.value })}>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </>
        ) : (
          <>
            <b>{p.numero && <span className="numero">{String(p.numero).padStart(2, '0')}</span>}{p.nome}</b>
            <small>{[vendidoPor(p), p.descricao].filter(Boolean).join(' · ')}</small>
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
        {naHora && (
          <label className="chave">
            <input type="checkbox" checked={p.na_hora !== false} onChange={(e) => salvar({ na_hora: e.target.checked })} />
            <span>{p.na_hora !== false ? `Também em ${naHora}` : 'Só encomenda'}</span>
          </label>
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

      <Opcoes produto={p} aoErro={aoErro} />
    </li>
  )
}

export default function Cardapio({ produtos, loja }) {
  const [catalogo, setCatalogo] = useState('cardapio')
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState('')
  const [aberto, setAberto] = useState(null) // 'item' | 'categorias'

  const todas = categoriasDe(loja)
  const categorias = todas[catalogo]
  const abaFesta = todas.cardapio.find((c) => c.festa)
  const bloquear = (id, bloqueada) =>
    salvarLoja({ categorias: { ...todas, [catalogo]: categorias.map((c) => (c.id === id ? { ...c, bloqueada } : c)) } })
      .then(() => setErro('')).catch((e) => setErro(e.message))
  const termo = normalizar(busca.trim())
  const visiveis = produtos.filter((p) =>
    p.catalogo === catalogo && (!termo || normalizar(p.nome).includes(termo) || String(p.numero) === termo))
  const opcoesEmFalta = (p) => (p.sabores?.em_falta?.length ?? 0) + (p.tamanhos?.filter((t) => t.em_falta).length ?? 0)
  const emFalta = produtos.reduce((n, p) => n + (p.disponivel ? opcoesEmFalta(p) : 1), 0)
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
      <p className="dica">O preço salva sozinho quando você sai do campo. Para bloquear, toque na opção que acabou, desligue "Tem hoje" no item ou "Vendendo" na categoria inteira. Some do site e do totem na hora.</p>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}

      {aberto === 'item' && <NovoItem key={catalogo} catalogo={catalogo} categorias={categorias} produtos={produtos} aoFechar={() => setAberto(null)} />}
      {aberto === 'categorias' && <Categorias catalogo={catalogo} loja={loja} produtos={produtos} aoFechar={() => setAberto(null)} />}

      {[...categorias, ...(semCategoria.length ? [{ id: null, nome: 'Sem categoria (não aparece no site)' }] : [])].map((cat) => {
        const lista = cat.id === null ? semCategoria : visiveis.filter((p) => p.categoria === cat.id)
        if (!lista.length && !(cat.festa && !termo)) return null
        return (
          <section key={cat.id ?? 'sem'} className={`grupo-produtos ${cat.bloqueada ? 'bloqueada' : ''}`}>
            <header>
              <h2>{cat.nome}</h2>
              {cat.id && (
                <label className="chave">
                  <input type="checkbox" checked={!cat.bloqueada} onChange={(e) => bloquear(cat.id, !e.target.checked)} aria-label={`Vender ${cat.nome}`} />
                  <span>{cat.bloqueada ? 'Categoria bloqueada' : 'Vendendo'}</span>
                </label>
              )}
            </header>
            {cat.festa && <p className="dica">Mostra os itens de "Salgados de festa" com "Também em {cat.nome}" ligado. Preço e falta se mudam lá.</p>}
            <ul>{lista.map((p) => <LinhaProduto key={p.id} produto={p} categorias={categorias} aoErro={setErro}
              naHora={p.catalogo === 'festa' && categoriaDe(todas, p)?.preparo !== 'assado' && abaFesta?.nome} />)}</ul>
          </section>
        )
      })}
      {!visiveis.length && <p className="estado estado-vazio">{busca ? `Nada encontrado com "${busca}".` : 'Nenhum item ainda. Use "Novo item".'}</p>}
    </section>
  )
}
