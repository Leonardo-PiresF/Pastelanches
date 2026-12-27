import Icone from '../../components/Icone.jsx'

// Teclado próprio: o totem não tem teclado físico, e o do Windows nem sempre abre em tela cheia.
const FILEIRAS = ['QWERTYUIOP', 'ASDFGHJKLÇ', 'ZXCVBNM', 'ÁÂÃÉÊÍÓÔÕÚ']

export default function Teclado({ valor, aoMudar, maximo, aoFechar }) {
  // Maiúscula só no começo de cada palavra do nome ou no começo do texto.
  const digitar = (letra) => valor.length < maximo && aoMudar(valor + (!valor || valor.endsWith(' ') ? letra : letra.toLowerCase()))

  return (
    <div className="totem-teclado" role="group" aria-label="Teclado">
      {FILEIRAS.map((fileira) => (
        <div key={fileira}>
          {[...fileira].map((letra) => <button key={letra} type="button" onClick={() => digitar(letra)}>{letra}</button>)}
          {fileira.startsWith('Z') && (
            <button type="button" className="larga" aria-label="Apagar letra" onClick={() => aoMudar(valor.slice(0, -1))}><Icone nome="apagar" tamanho={30} /></button>
          )}
        </div>
      ))}
      <div>
        <button type="button" className="espaco" onClick={() => valor && !valor.endsWith(' ') && valor.length < maximo && aoMudar(`${valor} `)}>Espaço</button>
        <button type="button" className="pronto" onClick={aoFechar}>Pronto</button>
      </div>
    </div>
  )
}
