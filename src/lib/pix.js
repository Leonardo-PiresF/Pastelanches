// Pix "copia e cola" estático (padrão EMV do Banco Central), gerado no navegador.
// Não passa por banco nem por API: o valor e o código do pedido já vão preenchidos,
// e a loja confere o pagamento pelo comprovante.
const campo = (id, valor) => `${id}${String(valor.length).padStart(2, '0')}${valor}`

const limpar = (texto, max) => texto.normalize('NFD').replace(/[^\x20-\x7E]/g, '').toUpperCase().slice(0, max)

function crc16(texto) {
  let crc = 0xffff
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function codigoPix({ chave, nome, cidade, valor, identificador }) {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', chave)
  const corpo = [
    campo('00', '01'),
    campo('26', conta),
    campo('52', '0000'),
    campo('53', '986'),
    valor ? campo('54', valor.toFixed(2)) : '',
    campo('58', 'BR'),
    campo('59', limpar(nome, 25)),
    campo('60', limpar(cidade, 15)),
    campo('62', campo('05', (identificador || '***').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***')),
    '6304'
  ].join('')
  return corpo + crc16(corpo)
}
