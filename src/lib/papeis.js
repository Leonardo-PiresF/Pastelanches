// Cada computador da loja entra com o próprio usuário. O papel vem do Supabase
// (app_metadata.papel, que só o dono do projeto altera) e o banco aplica as mesmas
// regras pelas políticas de segurança. Aqui fica só o que cada tela mostra.
export const PAPEIS = {
  gerente: {
    nome: 'Gerente',
    abas: ['pedidos', 'encomendas', 'vendas', 'cardapio', 'promocoes', 'agenda', 'loja'],
    tipos: null
  },
  delivery: {
    nome: 'Delivery e encomendas',
    abas: ['pedidos', 'encomendas'],
    tipos: ['delivery', 'encomenda']
  },
  cozinha: {
    nome: 'Cozinha',
    abas: ['pedidos', 'encomendas'],
    tipos: null,
    cozinha: true
  },
  balcao: {
    nome: 'Balcão',
    abas: ['pedidos'],
    tipos: ['mesa', 'retirada']
  }
}

export function papelDe(sessao) {
  const papel = sessao?.user?.app_metadata?.papel ?? sessao?.papel
  return PAPEIS[papel] ? papel : null
}

export const vePedido = (papel, pedido) => !PAPEIS[papel].tipos || PAPEIS[papel].tipos.includes(pedido.tipo)
