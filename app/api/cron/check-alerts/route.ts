// app/api/cron/check-alerts/route.ts
// Rotina diária (Vercel Cron, 0 11 * * * = 08:00 em Brasília).
//
// Segurança:
//  - Exige Authorization: Bearer CRON_SECRET (a Vercel envia automaticamente).
//  - Só envia e-mails de verdade com ALERTS_ENABLED=true. Sem isso roda em modo
//    simulação: calcula tudo, não envia e não grava logs.
// Idempotência: antes de enviar, consulta alert_logs; o mesmo alerta (evento + tipo +
// destinatário) não é reenviado dentro da janela definida em lib/alerts.ts.
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { sendEmail } from '@/lib/email'
import { escapeHtml } from '@/lib/auth/require-role'
import { EVENT_TYPE_LABELS } from '@/lib/constants'
import {
  ALERT_DAYS_BEFORE_DUE,
  addDays,
  alertKey,
  classifyInstallment,
  dedupeSince,
  formatBRL,
  formatDateBR,
  todayInSaoPaulo,
  type InstallmentAlertType,
} from '@/lib/alerts'

export const runtime = 'nodejs' // Microsoft Graph (lib/email.ts) não roda no runtime edge
export const dynamic = 'force-dynamic'

const MAX_FAILED_ATTEMPTS = 3

interface AlertItem {
  eventId: string
  eventName: string
  eventType: string
  installmentNumber: number
  amount: number
  dueDate: string
  type: InstallmentAlertType
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const sendEnabled = process.env.ALERTS_ENABLED === 'true'

  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    )

    const today = todayInSaoPaulo()

    // 1) Parcelas não pagas vencidas ou que vencem nos próximos N dias
    const { data: installments, error: instError } = await supabase
      .from('contract_installments')
      .select('event_id, installment_number, amount, due_date, payment_status, event:events(name, event_type)')
      .eq('payment_status', 'NAO_PAGO')
      .lte('due_date', addDays(today, ALERT_DAYS_BEFORE_DUE))
      .order('due_date', { ascending: true })
    if (instError) throw instError

    const items: AlertItem[] = []
    for (const inst of installments ?? []) {
      const type = classifyInstallment(inst, today)
      if (!type) continue
      const ev = (Array.isArray(inst.event) ? inst.event[0] : inst.event) as
        | { name: string; event_type: string }
        | null
      items.push({
        eventId: inst.event_id,
        eventName: ev?.name ?? 'Evento',
        eventType: EVENT_TYPE_LABELS[ev?.event_type ?? ''] ?? ev?.event_type ?? '',
        installmentNumber: inst.installment_number,
        amount: Number(inst.amount),
        dueDate: inst.due_date,
        type,
      })
    }

    // 2) Destinatários: quem optou por alertas. Restrito a ADMIN/EDITOR
    //    (dados financeiros; exposição ao VISUALIZADOR ainda não confirmada).
    const { data: recipientsData, error: recError } = await supabase
      .from('user_profiles')
      .select('notification_email, role')
      .eq('receive_alerts', true)
      .in('role', ['ADMIN', 'EDITOR'])
      .not('notification_email', 'is', null)
    if (recError) throw recError

    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    const recipients = Array.from(
      new Set(
        (recipientsData ?? [])
          .map((r) => String(r.notification_email).trim().toLowerCase())
          .filter((e) => emailRe.test(e)),
      ),
    )

    // 3) Logs recentes para idempotência e limite de tentativas
    const oldestWindow = addDays(today, -ALERT_DAYS_BEFORE_DUE)
    const { data: logs, error: logError } = await supabase
      .from('alert_logs')
      .select('event_id, alert_type, sent_to, status, sent_at')
      .in('alert_type', ['VENCIMENTO_10_DIAS', 'VENCIMENTO_EXPIRADO'])
      .gte('sent_at', `${oldestWindow}T00:00:00-03:00`)
    if (logError) throw logError

    const sentAt = new Map<string, string>() // chave -> data do último envio com sucesso
    const failures = new Map<string, number>()
    for (const l of logs ?? []) {
      const key = alertKey(l.event_id, l.alert_type, l.sent_to)
      if (l.status === 'SENT') {
        const day = todayInSaoPaulo(new Date(l.sent_at))
        if (!sentAt.has(key) || sentAt.get(key)! < day) sentAt.set(key, day)
      } else if (l.status === 'FAILED') {
        failures.set(key, (failures.get(key) ?? 0) + 1)
      }
    }

    // 4) Monta um e-mail por destinatário com o que ainda não foi avisado
    let emailsSent = 0
    let emailsFailed = 0
    let alertsPlanned = 0
    let alertsSkipped = 0

    for (const to of recipients) {
      const pending = items.filter((it) => {
        const key = alertKey(it.eventId, it.type, to)
        const last = sentAt.get(key)
        if (last && last >= dedupeSince(it.type, today)) return false
        if ((failures.get(key) ?? 0) >= MAX_FAILED_ATTEMPTS) return false
        return true
      })
      alertsSkipped += items.length - pending.length
      if (pending.length === 0) continue
      alertsPlanned += pending.length

      if (!sendEnabled) continue // modo simulação

      const result = await sendEmail({
        to,
        subject: buildSubject(pending),
        html: buildHtml(pending, today),
        importance: pending.some((p) => p.type === 'VENCIMENTO_EXPIRADO') ? 'high' : 'normal',
      })

      // Um registro por evento/tipo (alert_logs.event_id é obrigatório)
      const uniq = new Map<string, AlertItem>()
      for (const p of pending) uniq.set(`${p.eventId}|${p.type}`, p)
      const rows = Array.from(uniq.values()).map((p) => ({
        event_id: p.eventId,
        alert_type: p.type,
        sent_to: to,
        sent_at: new Date().toISOString(),
        status: result.success ? 'SENT' : 'FAILED',
        error_message: result.success ? null : 'Falha no provedor de e-mail',
        retry_count: result.success ? 0 : (failures.get(alertKey(p.eventId, p.type, to)) ?? 0) + 1,
      }))
      const { error: insError } = await supabase.from('alert_logs').insert(rows)
      if (insError) console.error('Falha ao gravar alert_logs')

      if (result.success) emailsSent++
      else emailsFailed++
    }

    return NextResponse.json({
      success: true,
      mode: sendEnabled ? 'envio' : 'simulacao',
      date: today,
      installmentsMatched: items.length,
      recipients: recipients.length,
      alertsPlanned,
      alertsSkipped,
      emailsSent,
      emailsFailed,
    })
  } catch {
    console.error('CRON check-alerts: falha na execução')
    return NextResponse.json({ success: false, error: 'Falha na rotina de alertas' }, { status: 500 })
  }
}

function buildSubject(items: AlertItem[]): string {
  const overdue = items.filter((i) => i.type === 'VENCIMENTO_EXPIRADO').length
  const upcoming = items.length - overdue
  const parts: string[] = []
  if (overdue) parts.push(`${overdue} vencida${overdue > 1 ? 's' : ''}`)
  if (upcoming) parts.push(`${upcoming} a vencer`)
  return `[MCS Eventos] Parcelas: ${parts.join(' e ')}`
}

function buildHtml(items: AlertItem[], today: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || ''
  const row = (i: AlertItem) => `
    <tr>
      <td style="padding:8px;border-bottom:1px solid #e5e7eb">${escapeHtml(i.eventName)}</td>
      <td style="padding:8px;border-bottom:1px solid #e5e7eb">${escapeHtml(i.eventType)}</td>
      <td style="padding:8px;border-bottom:1px solid #e5e7eb;text-align:center">${i.installmentNumber}</td>
      <td style="padding:8px;border-bottom:1px solid #e5e7eb;text-align:right">${formatBRL(i.amount)}</td>
      <td style="padding:8px;border-bottom:1px solid #e5e7eb;text-align:center">${formatDateBR(i.dueDate)}</td>
    </tr>`
  const section = (title: string, color: string, list: AlertItem[]) =>
    list.length === 0
      ? ''
      : `<h3 style="color:${color};margin:24px 0 8px">${title}</h3>
         <table width="100%" style="border-collapse:collapse;font-size:14px">
           <tr style="background:#f3f4f6"><th style="padding:8px;text-align:left">Evento</th><th style="padding:8px;text-align:left">Tipo</th><th style="padding:8px">Parcela</th><th style="padding:8px;text-align:right">Valor</th><th style="padding:8px">Vencimento</th></tr>
           ${list.map(row).join('')}
         </table>`

  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
  <body style="font-family:'Segoe UI',Arial,sans-serif;background:#f3f4f6;margin:0;padding:16px">
    <div style="max-width:640px;margin:0 auto;background:#fff;padding:24px;border-radius:8px">
      <p>Olá,</p>
      <p>Resumo das parcelas não pagas em ${formatDateBR(today)}:</p>
      ${section('Parcelas vencidas', '#dc2626', items.filter((i) => i.type === 'VENCIMENTO_EXPIRADO'))}
      ${section(`Vencem nos próximos ${ALERT_DAYS_BEFORE_DUE} dias`, '#d97706', items.filter((i) => i.type === 'VENCIMENTO_10_DIAS'))}
      ${baseUrl ? `<p style="margin-top:24px"><a href="${escapeHtml(baseUrl)}/eventos">Acessar o Sistema de Gerenciamento do Espaço de Eventos</a></p>` : ''}
      <p style="color:#6b7280;font-size:12px;margin-top:24px">Monte Carmo Shopping — este é um e-mail automático.</p>
    </div>
  </body></html>`
}
