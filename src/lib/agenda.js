import { SEMANA, diaDe, diaDaSemana, horaDe, minutos, momento, paraHora, somarDias } from './tempo.js'

// Janela de retirada de um dia: data especial da dona vence feriado, feriado vence a semana.
export function janelaDoDia(dia, { agenda, especiais, feriados }) {
  const especial = especiais.find((e) => e.data === dia)
  if (especial?.tipo === 'fechado') return { fechado: true, motivo: 'Fechado' }
  if (especial?.tipo === 'aberto') return { ini: especial.ini.slice(0, 5), fim: especial.fim.slice(0, 5) }
  if (feriados[dia]) return { fechado: true, motivo: feriados[dia] }
  const semana = agenda.semana[diaDaSemana(dia)]
  return semana.on ? { ini: semana.ini, fim: semana.fim } : { fechado: true, motivo: 'Fechado' }
}

// Fritos podem ser para o mesmo dia, com meia hora de folga para a cozinha.
// Salgados de forno só a partir do dia seguinte (a mesma regra vale no banco).
export const FOLGA_MESMO_DIA_MIN = 30

export function montarDias({ agenda, especiais, feriados, ocupados, agora = new Date(), quantos = 21, deForno = false }) {
  const lotacao = new Map(ocupados.map((o) => [new Date(o.retirada_em).getTime(), o.qtd]))
  const minimo = agora.getTime() + FOLGA_MESMO_DIA_MIN * 60000
  const hoje = diaDe(agora)

  return Array.from({ length: quantos }, (_, i) => {
    const dia = somarDias(hoje, i)
    if (deForno && i === 0) return { dia, fechado: true, motivo: 'Salgados de forno: só a partir de amanhã', horarios: [] }
    const janela = janelaDoDia(dia, { agenda, especiais, feriados })
    if (janela.fechado) return { dia, fechado: true, motivo: janela.motivo, horarios: [] }

    const horarios = []
    for (let m = minutos(janela.ini); m < minutos(janela.fim); m += agenda.intervalo) {
      const quando = momento(dia, paraHora(m))
      if (quando.getTime() < minimo) continue
      horarios.push({
        hora: paraHora(m),
        iso: quando.toISOString(),
        lotado: (lotacao.get(quando.getTime()) ?? 0) >= agenda.limite
      })
    }
    return { dia, fechado: false, horarios }
  }).filter((d) => d.fechado || d.horarios.length)
}

// Pedido normal (mesa, retirada e delivery pelo site): botão do painel ligado e, se a loja definiu
// horário, dentro dele. O totem não passa por aqui: se está ligado na loja, recebe pedido.
export function recebimento(loja, agora = new Date()) {
  if (!loja.cozinha_aberta) return { aberto: false }
  if (!loja.horario?.ativo) return { aberto: true }
  const { semana } = loja.horario
  const hoje = diaDe(agora)
  const hora = horaDe(agora)
  const janela = semana[diaDaSemana(hoje)]
  if (janela.on && hora >= janela.ini && hora < janela.fim) return { aberto: true, fechaAs: janela.fim }

  // Próxima abertura, para o cliente saber quando voltar.
  for (let i = 0; i <= 7; i++) {
    const dia = somarDias(hoje, i)
    const d = semana[diaDaSemana(dia)]
    if (!d.on || (i === 0 && hora >= d.ini)) continue
    const quando = i === 0 ? 'hoje' : i === 1 ? 'amanhã' : SEMANA[diaDaSemana(dia)].toLowerCase()
    return { aberto: false, foraDoHorario: true, volta: `${quando} às ${d.ini}` }
  }
  return { aberto: false, foraDoHorario: true }
}
