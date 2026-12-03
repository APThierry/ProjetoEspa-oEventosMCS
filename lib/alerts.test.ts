import { describe, expect, it } from 'vitest'
import {
  addDays,
  alertKey,
  classifyInstallment,
  daysBetween,
  dedupeSince,
  formatBRL,
  formatDateBR,
  todayInSaoPaulo,
} from './alerts'
import { parseCurrency } from './constants'

describe('datas', () => {
  it('usa o fuso de Brasília (23:30 de 02/12 em SP ainda é dia 02)', () => {
    expect(todayInSaoPaulo(new Date('2026-12-03T02:30:00Z'))).toBe('2026-12-02')
    expect(todayInSaoPaulo(new Date('2026-12-03T03:30:00Z'))).toBe('2026-12-03')
  })
  it('calcula dias entre datas, inclusive ano bissexto', () => {
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2)
    expect(daysBetween('2027-02-28', '2027-03-01')).toBe(1)
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1)
  })
  it('soma dias atravessando o ano', () => {
    expect(addDays('2026-12-28', 10)).toBe('2027-01-07')
    expect(addDays('2026-01-05', -10)).toBe('2025-12-26')
  })
  it('formata data em DD/MM/AAAA', () => {
    expect(formatDateBR('2027-02-10')).toBe('10/02/2027')
  })
})

describe('classificação de parcelas', () => {
  const today = '2027-01-31'
  it('parcela paga nunca gera alerta', () => {
    expect(classifyInstallment({ due_date: '2027-01-01', payment_status: 'PAGO' }, today)).toBeNull()
  })
  it('vence em 10 dias gera alerta de vencimento', () => {
    expect(classifyInstallment({ due_date: '2027-02-10', payment_status: 'NAO_PAGO' }, today)).toBe('VENCIMENTO_10_DIAS')
  })
  it('vence hoje ainda é "a vencer"', () => {
    expect(classifyInstallment({ due_date: today, payment_status: 'NAO_PAGO' }, today)).toBe('VENCIMENTO_10_DIAS')
  })
  it('vence em 11 dias não gera alerta', () => {
    expect(classifyInstallment({ due_date: '2027-02-11', payment_status: 'NAO_PAGO' }, today)).toBeNull()
  })
  it('vencida ontem gera alerta de atraso', () => {
    expect(classifyInstallment({ due_date: '2027-01-30', payment_status: 'NAO_PAGO' }, today)).toBe('VENCIMENTO_EXPIRADO')
  })
})

describe('idempotência', () => {
  it('janela de repetição: vencidas a cada 7 dias, a vencer uma vez', () => {
    expect(dedupeSince('VENCIMENTO_EXPIRADO', '2027-01-31')).toBe('2027-01-25')
    expect(dedupeSince('VENCIMENTO_10_DIAS', '2027-01-31')).toBe('2027-01-21')
  })
  it('chave ignora maiúsculas no e-mail', () => {
    expect(alertKey('e1', 'VENCIMENTO_10_DIAS', 'A@B.com')).toBe(alertKey('e1', 'VENCIMENTO_10_DIAS', 'a@b.com'))
  })
})

describe('moeda brasileira', () => {
  it('interpreta valores em formato brasileiro', () => {
    expect(parseCurrency('R$ 1.234,56')).toBe(1234.56)
    expect(parseCurrency('15.000,00')).toBe(15000)
    expect(parseCurrency('5000')).toBe(5000)
    expect(parseCurrency('1.234')).toBe(1234)
    expect(parseCurrency('0,10')).toBe(0.1)
    expect(parseCurrency('')).toBe(0)
  })
  it('formata em reais', () => {
    expect(formatBRL(15000).replace(/\s/g, ' ')).toBe('R$ 15.000,00')
  })
})
