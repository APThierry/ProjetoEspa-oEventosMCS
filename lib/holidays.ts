// lib/holidays.ts
// Feriados calculados em código para qualquer ano (fixos + móveis).
// Não grava nada no banco: os feriados da tabela `holidays` continuam valendo
// e têm prioridade quando caem na mesma data.

import { FERIADOS_NACIONAIS } from './constants'

export interface HolidayEntry {
  id: string
  name: string
  date: string // YYYY-MM-DD
  is_national: boolean
  year: number
  created_at?: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`

/** Domingo de Páscoa (calendário gregoriano, algoritmo de Meeus/Jones/Butcher). */
export function easterSunday(year: number): string {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return ymd(year, month, day)
}

/** Soma dias a uma data YYYY-MM-DD sem depender do fuso do navegador. */
function shift(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + days))
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

/**
 * Feriados do ano:
 * - Nacionais fixos (Lei 662/1949 e posteriores) e Consciência Negra (20/11, nacional desde 2024, Lei 14.759/2023)
 * - Sexta-feira Santa (Páscoa − 2), feriado
 * - Carnaval (Páscoa − 48 e − 47) e Corpus Christi (Páscoa + 60), pontos facultativos nacionais
 */
export function getHolidaysForYear(year: number): HolidayEntry[] {
  const list: Omit<HolidayEntry, 'id' | 'year'>[] = FERIADOS_NACIONAIS.map((f) => ({
    name: f.name,
    date: ymd(year, f.month, f.day),
    is_national: true,
  }))

  if (year >= 2024) {
    list.push({ name: 'Dia Nacional de Zumbi e da Consciência Negra', date: ymd(year, 11, 20), is_national: true })
  }

  const easter = easterSunday(year)
  list.push(
    { name: 'Carnaval (ponto facultativo)', date: shift(easter, -48), is_national: false },
    { name: 'Carnaval (ponto facultativo)', date: shift(easter, -47), is_national: false },
    { name: 'Sexta-feira Santa', date: shift(easter, -2), is_national: true },
    { name: 'Corpus Christi (ponto facultativo)', date: shift(easter, 60), is_national: false },
  )

  return list
    .map((h) => ({ ...h, id: `auto-${h.date}`, year }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** Feriados do banco + calculados para o ano. O cadastro do banco prevalece na mesma data. */
export function mergeHolidays<T extends HolidayEntry>(fromDb: T[], year: number): HolidayEntry[] {
  const dbYear = fromDb.filter((h) => h.date.slice(0, 4) === String(year))
  const taken = new Set(dbYear.map((h) => h.date.slice(0, 10)))
  const computed = getHolidaysForYear(year).filter((h) => !taken.has(h.date))
  return [...dbYear, ...computed].sort((a, b) => a.date.localeCompare(b.date))
}
