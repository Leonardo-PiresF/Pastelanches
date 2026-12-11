import { useState } from 'react'
import BannerLoja from './BannerLoja.jsx'
import CampoFoto from './CampoFoto.jsx'
import Folha from '../../components/Folha.jsx'
import Foto from '../../components/Foto.jsx'
import { Vazio } from '../../components/Estado.jsx'
import { categoriasDe } from '../../lib/config.js'
import { brl } from '../../lib/formato.js'
import { removerPromocao, salvarPromocao } from '../../lib/db.js'
import { afeta, seloRegra, valeHoje } from '../../lib/pedido.js'
import { SEMANA } from '../../lib/tempo.js'

const MODOS = [
  ['fixo', 'Preço único', 'Todos os itens escolhidos saem por esse valor.'],
  ['percentual', '% de desconto', 'Cada item fica X% mais barato.'],
  ['valor', 'R$ de desconto', 'Tira o mesmo valor de cada item.']
]

const todasCategorias = (loja) => {
  const c = categoriasDe(loja)
  return [...c.cardapio, ...c.festa.map((x) => ({ ...x, nome: `${x.nome} (encomenda)` }))]
}

const VAZIA = {
  tipo: 'preco', titulo: '', texto: '', foto: null, preco: '', rotulo: 'Sabor', opcoes: '', max: 1,
  categorias: [], produtos: [], modo: 'fixo', valor: '', dias: [], data: '', avisar: false, ativa: true
}

const numero = (v) => Number(String(v).replace(',', '.'))
const virgula = (v) => (v === null || v === undefined || v === '' ? '' : String(v).replace('.', ','))

const paraFormulario = (p) => ({
  ...VAZIA,
  ...p,
  texto: p.texto ?? '',
  preco: virgula(p.preco),
  rotulo: p.sabores?.rotulo ?? 'Sabor',
  opcoes: p.sabores?.opcoes.join(', ') ?? '',
  max: p.sabores?.max ?? 1,
  categorias: p.alvo?.categorias ?? [],
  produtos: p.alvo?.produtos ?? [],
  modo: p.regra?.modo ?? 'fixo',
  valor: virgula(p.regra?.valor),
  dias: p.dias ?? [],
  data: p.data ?? ''
})

function quandoVale(p) {
  if (p.data) return `Só em ${p.data.split('-').reverse().slice(0, 2).join('/')}`
  if (!p.dias?.length || p.dias.length === 7) return 'Todo dia'
  return p.dias.map((d) => SEMANA[d].slice(0, 3)).join(', ')
}

function resumo(p, produtos) {
  if (p.tipo !== 'preco') return brl(p.preco)
  const quantos = produtos.filter((x) => afeta(p, x)).length
  return `${seloRegra(p.regra, brl)} · ${quantos} ${quantos === 1 ? 'item' : 'itens'}`
}

const alternar = (lista, valor) => (lista.includes(valor) ? lista.filter((x) => x !== valor) : [...lista, valor])

// Itens que a promoção de preço muda: categoria inteira e/ou itens soltos.
function Alvo({ f, setF, produtos, loja }) {
  const [busca, setBusca] = useState('')
  const termo = busca.trim().toLowerCase()
  const soltos = produtos.filter((p) => !f.categorias.includes(p.categoria))
  const visiveis = termo ? soltos.filter((p) => p.nome.toLowerCase().includes(termo)) : soltos.filter((p) => f.produtos.includes(p.id))

  return (
    <fieldset>
      <legend>Em quais itens</legend>
      <div className="dias-semana" role="group" aria-label="Categorias inteiras">
        {todasCategorias(loja).map((c) => (
          <button key={c.id} type="button" aria-pressed={f.categorias.includes(c.id)} onClick={() => setF({ ...f, categorias: alternar(f.categorias, c.id) })}>
            {c.nome}
          </button>
        ))}
      </div>
      <p className="dica">Toque numa categoria para a promoção valer nela inteira, ou busque itens soltos abaixo.</p>
      <input type="search" placeholder="Buscar item pelo nome" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar item" />
      <ul className="escolha-itens">
        {visiveis.slice(0, 40).map((p) => (
          <li key={p.id}>
            <label className="chave">
              <input type="checkbox" checked={f.produtos.includes(p.id)} onChange={() => setF({ ...f, produtos: alternar(f.produtos, p.id) })} />
              <span>{p.nome}{p.unidade ? ` (${p.unidade})` : ''}</span>
            </label>
          </li>
        ))}
      </ul>
      {!termo && !f.produtos.length && !f.categorias.length && <p className="dica">Nenhum item escolhido ainda.</p>}
    </fieldset>
  )
}

function Formulario({ inicial, produtos, loja, aoFechar }) {
  const [f, setF] = useState(inicial)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const mudar = (campo) => (e) => setF({ ...f, [campo]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const deCombo = f.tipo === 'combo'

  function montar() {
    if (!f.titulo.trim()) throw new Error('Dê um nome para a promoção.')
    const comum = {
      id: f.id ?? `${f.titulo.normalize('NFD').replace(/[^\w]+/g, '-').toLowerCase()}-${Date.now().toString(36)}`,
      tipo: f.tipo,
      titulo: f.titulo.trim(),
      texto: f.texto.trim() || null,
      foto: f.foto || null,
      dias: f.data ? [] : f.dias,
      data: f.data || null,
      avisar: Boolean(f.avisar && !f.data && f.dias.length),
      ativa: f.ativa,
      ordem: f.ordem ?? Date.now() % 100000
    }
    if (deCombo) {
      const preco = numero(f.preco)
      if (!(preco > 0)) throw new Error('Informe o preço do combo.')
      const opcoes = f.opcoes.split(',').map((s) => s.trim()).filter(Boolean)
      return {
        ...comum, preco, alvo: null, regra: null,
        sabores: opcoes.length ? { rotulo: f.rotulo.trim() || 'Sabor', opcoes, max: Math.max(1, Math.min(opcoes.length, Number(f.max) || 1)) } : null
      }
    }
    const valor = numero(f.valor)
    if (!(valor > 0)) throw new Error('Informe o valor da promoção.')
    if (f.modo === 'percentual' && valor >= 100) throw new Error('O desconto precisa ser menor que 100%.')
    if (!f.categorias.length && !f.produtos.length) throw new Error('Escolha pelo menos uma categoria ou um item.')
    return {
      ...comum, preco: null, sabores: null,
      alvo: { categorias: f.categorias, produtos: f.produtos },
      regra: { modo: f.modo, valor }
    }
  }

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    try {
      await salvarPromocao(montar())
      aoFechar()
    } catch (e2) {
      setErro(e2.message)
      setSalvando(false)
    }
  }

  return (
    <form className="formulario" onSubmit={salvar} id="form-promocao">
      <div className="seletor seletor-largo" role="group" aria-label="Tipo de promoção">
        <button type="button" aria-pressed={!deCombo} onClick={() => setF({ ...f, tipo: 'preco' })}>Muda o preço de itens</button>
        <button type="button" aria-pressed={deCombo} onClick={() => setF({ ...f, tipo: 'combo' })}>Combo ou item especial</button>
      </div>
      <p className="dica">
        {deCombo
          ? 'Vira um item próprio, com preço próprio, que o cliente pede pelo banner. Ex.: Combo Estudante, Festival do Canudão.'
          : 'O preço muda direto nos itens do cardápio, com o valor antigo riscado. Ex.: congelados por R$ 17,50.'}
      </p>

      <label>Nome<input value={f.titulo} onChange={mudar('titulo')} placeholder={deCombo ? 'Combo Estudante' : 'Salgados pré-prontos'} maxLength={60} required /></label>
      <label>Descrição curta<input value={f.texto} onChange={mudar('texto')} maxLength={120} /></label>
      <CampoFoto comTitulo rotulo="Foto do banner" banner semFoto="Sem foto (banner amarelo)" valor={f.foto} aoMudar={(foto) => setF({ ...f, foto })} />

      {deCombo ? (
        <>
          <label>Preço<input value={f.preco} onChange={mudar('preco')} inputMode="decimal" placeholder="16,00" /></label>
          <fieldset>
            <legend>Cliente escolhe (opcional)</legend>
            <div className="duas-colunas tres">
              <label>Pergunta<input value={f.rotulo} onChange={mudar('rotulo')} placeholder="Sabor" /></label>
              <label>Opções, separadas por vírgula<input value={f.opcoes} onChange={mudar('opcoes')} placeholder="Carne, Frango, Queijo" /></label>
              <label>Pode marcar até<input type="number" min="1" max="20" value={f.max} onChange={mudar('max')} /></label>
            </div>
          </fieldset>
        </>
      ) : (
        <>
          <Alvo f={f} setF={setF} produtos={produtos} loja={loja} />
          <fieldset>
            <legend>Como fica o preço</legend>
            <div className="opcoes" role="group" aria-label="Regra">
              {MODOS.map(([id, nome]) => <button key={id} type="button" aria-pressed={f.modo === id} onClick={() => setF({ ...f, modo: id })}>{nome}</button>)}
            </div>
            <p className="dica">{MODOS.find(([id]) => id === f.modo)[2]}</p>
            <label>{f.modo === 'percentual' ? 'Desconto (%)' : 'Valor (R$)'}<input value={f.valor} onChange={mudar('valor')} inputMode="decimal" placeholder={f.modo === 'percentual' ? '10' : '17,50'} /></label>
          </fieldset>
        </>
      )}

      <fieldset>
        <legend>Quando vale</legend>
        <div className="dias-semana" role="group" aria-label="Dias da semana">
          {SEMANA.map((nome, d) => (
            <button key={d} type="button" aria-pressed={f.dias.includes(d)} disabled={Boolean(f.data)} onClick={() => setF({ ...f, dias: alternar(f.dias, d).sort() })}>
              {nome.slice(0, 3)}
            </button>
          ))}
        </div>
        <p className="dica">Nenhum dia marcado vale todo dia.</p>
        <label>Ou só numa data<input type="date" value={f.data} onChange={mudar('data')} /></label>
        {f.dias.length > 0 && !f.data && (
          <label className="chave"><input type="checkbox" checked={f.avisar} onChange={mudar('avisar')} /><span>Avisar no cardápio nos outros dias ("Toda quarta")</span></label>
        )}
      </fieldset>
      <label className="chave"><input type="checkbox" checked={f.ativa} onChange={mudar('ativa')} /><span>Promoção ligada</span></label>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <button type="submit" className="botao botao-largo" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar promoção'}</button>
    </form>
  )
}

export default function Promocoes({ promocoes, produtos, loja }) {
  const [editando, setEditando] = useState(null)
  const [erro, setErro] = useState('')

  const agir = (fn) => fn().then(() => setErro('')).catch((e) => setErro(e.message))

  return (
    <section aria-label="Promoções">
      <div className="barra-ferramentas">
        <p className="dica">Viram banner no topo do cardápio nos dias marcados. As de preço mudam o valor direto nos itens.</p>
        <button type="button" className="botao" onClick={() => setEditando(VAZIA)}>Nova promoção</button>
      </div>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      {!promocoes.length && <Vazio texto="Nenhuma promoção cadastrada ainda." />}

      <ul className="lista-promocoes">
        {promocoes.map((p) => (
          <li key={p.id} className={p.ativa ? '' : 'desligada'}>
            <Foto src={p.foto} alt={p.titulo} className="miniatura" />
            <div>
              <b>{p.titulo}</b>
              <small>{p.tipo === 'preco' ? 'Preço' : 'Combo'} · {resumo(p, produtos)} · {quandoVale(p)}</small>
              {valeHoje(p) && <span className="etiqueta-hoje">No ar hoje</span>}
            </div>
            <label className="chave">
              <input type="checkbox" checked={p.ativa} onChange={(e) => agir(() => salvarPromocao({ ...p, ativa: e.target.checked }))} />
              <span>{p.ativa ? 'Ligada' : 'Desligada'}</span>
            </label>
            <div className="linha-botoes">
              <button type="button" className="botao botao-secundario" onClick={() => setEditando(paraFormulario(p))}>Editar</button>
              <button type="button" className="botao-texto" onClick={() => window.confirm(`Apagar "${p.titulo}"?`) && agir(() => removerPromocao(p.id))}>
                Apagar
              </button>
            </div>
          </li>
        ))}
      </ul>

      <Folha aberta={Boolean(editando)} aoFechar={() => setEditando(null)} titulo={editando?.id ? 'Editar promoção' : 'Nova promoção'}>
        {editando && <Formulario inicial={editando} produtos={produtos} loja={loja} aoFechar={() => setEditando(null)} />}
      </Folha>

      <BannerLoja loja={loja} />
    </section>
  )
}
