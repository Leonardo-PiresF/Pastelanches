import { useEffect, useState } from 'react'
import { recebimento } from '../lib/agenda.js'

// Diz se a loja está recebendo pedido normal e confere de novo a cada 30 segundos:
// a página aberta fecha e abre sozinha na hora marcada.
export function useRecebimento(loja) {
  const [, conferir] = useState(0)
  useEffect(() => {
    const relogio = setInterval(() => conferir((n) => n + 1), 30000)
    return () => clearInterval(relogio)
  }, [])
  return loja ? recebimento(loja) : null
}
