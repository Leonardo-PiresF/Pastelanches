import Icone from '../../components/Icone.jsx'
import { SeloCongelado } from '../../components/Preco.jsx'
import { brl, nomeItem } from '../../lib/formato.js'

// Quantidade com botões grandes. Com 1 unidade, o "menos" vira lixeira: um toque tira o item.
export function Quantidade({ valor, aoMudar, rotulo }) {
  return (
    <span className="totem-qtd" role="group" aria-label={`Quantidade de ${rotulo}`}>
      <button type="button" className={valor === 1 ? 'tirar' : ''} aria-label={valor === 1 ? `Tirar ${rotulo}` : `Um a menos de ${rotulo}`} onClick={() => aoMudar(valor - 1)}>
        <Icone nome={valor === 1 ? 'lixeira' : 'menos'} tamanho={26} />
      </button>
      <output aria-live="polite">{valor}</output>
      <button type="button" aria-label={`Mais um de ${rotulo}`} disabled={valor >= 99} onClick={() => aoMudar(valor + 1)}><Icone nome="mais" tamanho={26} /></button>
    </span>
  )
}

// Itens do pedido, o último adicionado primeiro. É a mesma lista no cardápio e no pagamento.
export default function Bandeja({ carrinho }) {
  return (
    <ul className="totem-bandeja">
      {[...carrinho.itens].reverse().map((it) => (
        <li key={it.chave}>
          <span className="totem-bandeja-texto">
            <SeloCongelado item={it} />
            <b>{nomeItem(it)}</b>
            <small>{it.obs && `${it.obs} · `}{brl(it.preco * it.qtd)}</small>
          </span>
          <Quantidade valor={it.qtd} rotulo={it.nome} aoMudar={(q) => carrinho.mudarQuantidade(it.chave, q)} />
        </li>
      ))}
    </ul>
  )
}
