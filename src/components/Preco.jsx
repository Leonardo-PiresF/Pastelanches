import { vendidoPor } from '../lib/formato.js'

export const Por = ({ item }) => <small className="preco-por">{vendidoPor(item)}</small>

// Congelado precisa saltar aos olhos: há coxinha pronta e coxinha congelada no mesmo cardápio.
export const SeloCongelado = ({ item }) => (item.preparo === 'congelado' ? <span className="selo-congelado">Congelado</span> : null)
