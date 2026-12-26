// Adaptador de teste: faz o papel do TEF sem pinpad e sem cobrar nada.
// Serve para testar o caminho inteiro (site > agente > resposta) no próprio totem.
// Valores terminados em ,13 são negados, para testar a recusa.

let interromper = null

export async function status() {
  return { ok: true, mensagem: 'Simulador: nenhuma cobrança real.' }
}

export function pagar({ valor, tipo }) {
  return new Promise((pronto) => {
    const t = setTimeout(() => {
      interromper = null
      if (Math.round(valor * 100) % 100 === 13) return pronto({ aprovado: false, mensagem: 'Transação negada (simulação).' })
      pronto({
        aprovado: true,
        nsu: String(Date.now()).slice(-6),
        autorizacao: 'SIM' + String(Math.floor(Math.random() * 1000)).padStart(3, '0'),
        bandeira: 'SIMULAÇÃO',
        comprovante: `PAGAMENTO SIMULADO\n${tipo.toUpperCase()} R$ ${valor.toFixed(2).replace('.', ',')}\nSEM VALOR FISCAL`
      })
    }, 5000)
    interromper = () => { clearTimeout(t); pronto({ aprovado: false, mensagem: 'Pagamento cancelado.' }) }
  })
}

export async function cancelar() {
  return { ok: true }
}

export async function abortar() {
  interromper?.()
}
