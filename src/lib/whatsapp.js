import { linkWhatsApp, somenteDigitos } from './formato.js'

// No computador do caixa, toda conversa abre na mesma janelinha do WhatsApp Web, ao lado do
// painel, em vez de uma aba nova a cada envio. No celular, abre o aplicativo pelo wa.me.
// Quando a loja contratar a API oficial da Meta, só o corpo destas funções muda.
const JANELA = 'pastelanches-whatsapp'
const noComputador = () => window.matchMedia('(min-width: 900px) and (pointer: fine)').matches

function abrir(url) {
  if (!noComputador()) return window.open(url, '_blank', 'noopener')
  const largura = 520
  const altura = Math.min(820, window.screen.availHeight - 40)
  const esquerda = window.screenX + window.outerWidth - largura - 20
  window.open(url, JANELA, `popup,width=${largura},height=${altura},left=${Math.max(0, esquerda)},top=40`)
}

const viaWeb = (numero, texto) => {
  const d = somenteDigitos(numero)
  const telefone = d ? `phone=${d.startsWith('55') ? d : `55${d}`}&` : ''
  return `https://web.whatsapp.com/send?${telefone}text=${encodeURIComponent(texto)}`
}

export function abrirWhatsApp(numero, texto) {
  abrir(noComputador() ? viaWeb(numero, texto) : linkWhatsApp(numero, texto))
}

// Sem número: o WhatsApp pergunta para quem mandar.
export function compartilharWhatsApp(texto) {
  abrir(noComputador() ? viaWeb('', texto) : `https://wa.me/?text=${encodeURIComponent(texto)}`)
}
