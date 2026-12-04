import { describe, expect, it } from 'vitest'
import { summarizeInstallments } from './finance'

const today = '2027-02-15'

describe('resumo financeiro do evento', () => {
  it('evento sem parcelas', () => {
    const s = summarizeInstallments([], today)
    expect(s.status).toBe('SEM_PARCELAS')
    expect(s.contracted).toBe(0)
    expect(s.percentReceived).toBe(0) // sem divisão por zero
  })

  it('exemplo do Show de Stand Up: 1 de 3 parcelas paga', () => {
    const s = summarizeInstallments(
      [
        { amount: 5000, due_date: '2027-01-10', payment_status: 'PAGO' },
        { amount: 5000, due_date: '2027-02-10', payment_status: 'NAO_PAGO' },
        { amount: 5000, due_date: '2027-03-10', payment_status: 'NAO_PAGO' },
      ],
      today,
    )
    expect(s.contracted).toBe(15000)
    expect(s.received).toBe(5000)
    expect(s.pending).toBe(10000)
    expect(s.overdue).toBe(5000) // parcela de 10/02 vencida em 15/02
    expect(s.overdueCount).toBe(1)
    expect(s.percentReceived).toBe(33.33)
    expect(s.status).toBe('PARCIAL')
  })

  it('vencimento hoje não conta como vencido', () => {
    const s = summarizeInstallments([{ amount: 100, due_date: today, payment_status: 'NAO_PAGO' }], today)
    expect(s.overdue).toBe(0)
    expect(s.status).toBe('NAO_PAGO')
  })

  it('integralmente pago', () => {
    const s = summarizeInstallments(
      [
        { amount: '1234.56', due_date: '2027-01-01', payment_status: 'PAGO' },
        { amount: '0.44', due_date: '2027-01-02', payment_status: 'PAGO' },
      ],
      today,
    )
    expect(s.contracted).toBe(1235)
    expect(s.pending).toBe(0)
    expect(s.percentReceived).toBe(100)
    expect(s.status).toBe('PAGO')
  })

  it('centavos sem erro de ponto flutuante (0,1 + 0,2)', () => {
    const s = summarizeInstallments(
      [
        { amount: 0.1, due_date: '2027-03-01', payment_status: 'PAGO' },
        { amount: 0.2, due_date: '2027-03-01', payment_status: 'PAGO' },
      ],
      today,
    )
    expect(s.received).toBe(0.3)
  })
})
