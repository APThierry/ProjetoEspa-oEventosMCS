import { describe, expect, it } from 'vitest'
import { easterSunday, getHolidaysForYear, mergeHolidays } from './holidays'

const dateOf = (year: number, name: string) =>
  getHolidaysForYear(year).filter((h) => h.name.startsWith(name)).map((h) => h.date)

describe('feriados', () => {
  it('Páscoa em anos conhecidos', () => {
    expect(easterSunday(2024)).toBe('2024-03-31')
    expect(easterSunday(2025)).toBe('2025-04-20')
    expect(easterSunday(2026)).toBe('2026-04-05')
    expect(easterSunday(2027)).toBe('2027-03-28')
  })

  it('feriados móveis de 2026', () => {
    expect(dateOf(2026, 'Carnaval')).toEqual(['2026-02-16', '2026-02-17'])
    expect(dateOf(2026, 'Sexta-feira Santa')).toEqual(['2026-04-03'])
    expect(dateOf(2026, 'Corpus Christi')).toEqual(['2026-06-04'])
  })

  it('Consciência Negra só a partir de 2024', () => {
    expect(dateOf(2026, 'Dia Nacional de Zumbi')).toEqual(['2026-11-20'])
    expect(dateOf(2023, 'Dia Nacional de Zumbi')).toEqual([])
  })

  it('cadastro do banco prevalece na mesma data e outros anos são ignorados', () => {
    const db = [
      { id: 'db1', name: 'Natal (banco)', date: '2026-12-25', is_national: true, year: 2026 },
      { id: 'db2', name: 'Feriado municipal (exemplo)', date: '2026-12-21', is_national: false, year: 2026 },
      { id: 'db3', name: 'Natal', date: '2025-12-25', is_national: true, year: 2025 },
    ]
    const merged = mergeHolidays(db, 2026)
    expect(merged.filter((h) => h.date === '2026-12-25')).toEqual([db[0]])
    expect(merged.some((h) => h.id === 'db2')).toBe(true)
    expect(merged.some((h) => h.id === 'db3')).toBe(false)
    expect(new Set(merged.map((h) => h.date)).size).toBe(merged.length)
  })
})
