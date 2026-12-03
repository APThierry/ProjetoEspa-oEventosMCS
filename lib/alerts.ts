// lib/alerts.ts
// Regras dos alertas de parcelas (funções puras, sem acesso ao banco — testadas em lib/alerts.test.ts).

export type InstallmentAlertType = 'VENCIMENTO_10_DIAS' | 'VENCIMENTO_EXPIRADO'

export const ALERT_DAYS_BEFORE_DUE = 10
/** Parcela vencida é lembrada novamente a cada N dias (evita e-mail diário repetido). */
export const OVERDUE_REPEAT_DAYS = 7

/** Data de hoje (YYYY-MM-DD) no fuso de Brasília, independente do fuso do servidor. */
export function todayInSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** Diferença em dias entre duas datas YYYY-MM-DD (b - a), sem efeito de fuso. */
export function daysBetween(a: string, b: string): number {
  const toUtc = (s: string) => {
    const [y, m, d] = s.slice(0, 10).split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000)
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Qual alerta (se algum) uma parcela gera hoje. Parcelas pagas nunca geram alerta. */
export function classifyInstallment(
  inst: { due_date: string; payment_status: string },
  today: string,
  daysBefore = ALERT_DAYS_BEFORE_DUE,
): InstallmentAlertType | null {
  if (inst.payment_status === 'PAGO') return null
  const daysUntilDue = daysBetween(today, inst.due_date)
  if (daysUntilDue < 0) return 'VENCIMENTO_EXPIRADO'
  if (daysUntilDue <= daysBefore) return 'VENCIMENTO_10_DIAS'
  return null
}

/**
 * Janela de idempotência: se já existe alerta ENVIADO do mesmo tipo, para o mesmo
 * evento e destinatário, a partir desta data, não envia de novo.
 */
export function dedupeSince(type: InstallmentAlertType, today: string): string {
  return type === 'VENCIMENTO_EXPIRADO'
    ? addDays(today, -(OVERDUE_REPEAT_DAYS - 1))
    : addDays(today, -ALERT_DAYS_BEFORE_DUE)
}

export function alertKey(eventId: string, type: string, recipient: string): string {
  return `${eventId}|${type}|${recipient.toLowerCase()}`
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
}

export function formatDateBR(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}
