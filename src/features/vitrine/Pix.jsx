import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import Icone from '../../components/Icone.jsx'
import { LOJA } from '../../lib/config.js'
import { brl, linkWhatsApp, senhaDe } from '../../lib/formato.js'
import { codigoPix } from '../../lib/pix.js'

// Pagamento por Pix depois do pedido: QR para quem está em outro aparelho,
// "copia e cola" e a chave para quem está no celular. O comprovante vai pelo WhatsApp.
export default function Pix({ pedido: p, codigo }) {
  const copiaECola = codigoPix({ ...LOJA.pix, valor: p.totais.total, identificador: codigo })
  const [qr, setQr] = useState('')
  const [copiado, setCopiado] = useState('')

  useEffect(() => {
    QRCode.toDataURL(copiaECola, { width: 440, margin: 1, color: { dark: '#1D1D21', light: '#FFFFFF' } }).then(setQr).catch(() => setQr(''))
  }, [copiaECola])

  async function copiar(texto, qual) {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(qual)
      setTimeout(() => setCopiado(''), 2500)
    } catch {
      setCopiado('')
    }
  }

  const comprovante = `Olá! Segue o comprovante do Pix do pedido ${codigo} (senha ${senhaDe(p)}), no valor de ${brl(p.totais.total)}.`

  return (
    <section className="pix" aria-labelledby="titulo-pix">
      <h2 id="titulo-pix">Pagar com Pix</h2>
      <p className="dica">O valor de {brl(p.totais.total)} já vai preenchido. Depois de pagar, mande o comprovante pelo WhatsApp da loja ou mostre no balcão na retirada.</p>
      {qr && <img className="pix-qr" src={qr} alt="QR Code do Pix" width="220" height="220" />}
      <div className="pix-acoes">
        <button type="button" className="botao botao-largo" onClick={() => copiar(copiaECola, 'codigo')}>
          {copiado === 'codigo' ? 'Código copiado' : 'Copiar código Pix'}
        </button>
        <button type="button" className="botao botao-secundario botao-largo" onClick={() => copiar(LOJA.pix.chave, 'chave')}>
          {copiado === 'chave' ? 'Chave copiada' : `Copiar chave: ${LOJA.pix.exibicao}`}
        </button>
        <a className="botao botao-secundario botao-largo botao-whatsapp" href={linkWhatsApp(LOJA.whatsapp, comprovante)} target="_blank" rel="noopener noreferrer">
          <Icone nome="seta" tamanho={18} />Enviar comprovante no WhatsApp
        </a>
      </div>
    </section>
  )
}
