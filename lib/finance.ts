// lib/finance.ts
// Resumo financeiro de um evento a partir das parcelas (fonte única da regra).
// Cálculos em centavos inteiros para evitar erro de ponto flutuante.

export type FinancialStatus = 'SEM_PARCELAS' | 'NAO_PAGO' | 'PARCIAL' | 'PAGO'

export const FINANCIAL_STATUS_LABELS: Record<FinancialStatus, string> = {
  SEM_PARCELAS: 'Sem parcelas cadastradas',
  NAO_PAGO: 'Não pago',
  PARCIAL: 'Parcialmente pago',
  PAGO: 'Integralmente pago',
}

export interface InstallmentLike {
  amount: number | string | null
  due_date: string
  payment_status: string
}

export interface FinancialSummary {
  contracted: number
  received: number
  pending: number
  overdue: number
  percentReceived: number
  paidCount: number
  pendingCount: number
  overdueCount: number
  status: FinancialStatus
}

const toCents = (v: number | string | null) => Math.round(Number(v ?? 0) * 100)

/** Parcela não paga com vencimento anterior a hoje (YYYY-MM-DD). */
export function isOverdue(inst: InstallmentLike, today: string): boolean {
  return inst.payment_status !== 'PAGO' && inst.due_date.slice(0, 10) < today
}

export function summarizeInstallments(list: InstallmentLike[], today: string): FinancialSummary {
  let contracted = 0
  let received = 0
  let overdue = 0
  let paidCount = 0
  let overdueCount = 0

  for (const inst of list) {
    const c = toCents(inst.amount)
    contracted += c
    if (inst.payment_status === 'PAGO') {
      received += c
      paidCount++
    } else if (isOverdue(inst, today)) {
      overdue += c
      overdueCount++
    }
  }

  const pendingCount = list.length - paidCount
  let status: FinancialStatus = 'SEM_PARCELAS'
  if (list.length > 0) {
    status = paidCount === 0 ? 'NAO_PAGO' : pendingCount === 0 ? 'PAGO' : 'PARCIAL'
  }

  return {
    contracted: contracted / 100,
    received: received / 100,
    pending: (contracted - received) / 100,
    overdue: overdue / 100,
    // Divisão por zero tratada: sem valor contratado = 0%
    percentReceived: contracted > 0 ? Math.round((received / contracted) * 10000) / 100 : 0,
    paidCount,
    pendingCount,
    overdueCount,
    status,
  }
}
