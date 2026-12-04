'use client'

// Página de detalhe do evento: /eventos/{id}
// Mostra dados do evento, situação contratual/financeira (calculada das parcelas)
// e o histórico de alterações gravado pelo trigger log_event_changes.

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Edit,
  FileText,
  History,
  Users,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EventForm } from '@/components/events/EventForm'
import { usePermissions } from '@/hooks/usePermissions'
import {
  EVENT_CATEGORY_LABELS,
  EVENT_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  RESERVATION_STATUS_COLORS,
  RESERVATION_STATUS_LABELS,
} from '@/lib/constants'
import { FINANCIAL_STATUS_LABELS, isOverdue, summarizeInstallments } from '@/lib/finance'
import { formatBRL, todayInSaoPaulo } from '@/lib/alerts'

interface EventRow {
  id: string
  name: string
  event_date: string
  event_type: string
  event_category: string
  reservation_status: string
  has_contract: boolean
  estimated_audience: number | null
  observations: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

interface InstallmentRow {
  id: string
  installment_number: number
  amount: number
  due_date: string
  payment_status: string
  paid_at: string | null
  payment_method: string | null
  notes: string | null
}

interface HistoryRow {
  id: string
  field_changed: string
  old_value: string | null
  new_value: string | null
  changed_by: string | null
  changed_at: string
}

const FIELD_LABELS: Record<string, string> = {
  name: 'Nome',
  event_date: 'Data',
  event_type: 'Tipo',
  event_category: 'Categoria',
  reservation_status: 'Status da reserva',
  has_contract: 'Possui contrato',
  estimated_audience: 'Público estimado',
  observations: 'Observações',
}

// Converte valores técnicos do histórico em texto legível
function readableValue(field: string, value: string | null): string {
  if (value === null || value === '') return '—'
  if (field === 'reservation_status') return RESERVATION_STATUS_LABELS[value] ?? value
  if (field === 'event_type') return EVENT_TYPE_LABELS[value] ?? value
  if (field === 'event_category') return EVENT_CATEGORY_LABELS[value] ?? value
  if (field === 'has_contract') return value === 'true' ? 'Sim' : 'Não'
  if (field === 'event_date') return formatDay(value)
  return value
}

function formatDay(value: string): string {
  try {
    return format(parseISO(value.slice(0, 10)), 'dd/MM/yyyy')
  } catch {
    return value
  }
}

function formatDateTime(value: string): string {
  try {
    return format(parseISO(value), "dd/MM/yyyy 'às' HH:mm")
  } catch {
    return value
  }
}

export default function EventoDetalhePage() {
  const params = useParams<{ id: string }>()
  const eventId = params.id
  const supabase = useMemo(() => createClient(), [])
  const { canEditEvent } = usePermissions()

  const [event, setEvent] = useState<EventRow | null>(null)
  const [installments, setInstallments] = useState<InstallmentRow[]>([])
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [editing, setEditing] = useState(false)

  const load = useCallback(async () => {
    setLoadError(false)
    try {
      const { data: ev, error } = await supabase
        .from('events')
        .select(
          'id, name, event_date, event_type, event_category, reservation_status, has_contract, estimated_audience, observations, created_by, created_at, updated_at',
        )
        .eq('id', eventId)
        .maybeSingle()
      if (error) throw error
      if (!ev) {
        setNotFound(true)
        return
      }
      setEvent(ev)

      const [{ data: inst, error: instErr }, { data: hist }] = await Promise.all([
        supabase
          .from('contract_installments')
          .select('id, installment_number, amount, due_date, payment_status, paid_at, payment_method, notes')
          .eq('event_id', eventId)
          .order('installment_number', { ascending: true }),
        supabase
          .from('event_history')
          .select('id, field_changed, old_value, new_value, changed_by, changed_at')
          .eq('event_id', eventId)
          .order('changed_at', { ascending: false })
          .limit(50),
      ])
      if (instErr) throw instErr
      setInstallments(inst ?? [])
      setHistory(hist ?? [])

      const userIds = Array.from(
        new Set([ev.created_by, ...(hist ?? []).map((h) => h.changed_by)].filter(Boolean) as string[]),
      )
      if (userIds.length) {
        const { data: profiles } = await supabase
          .from('user_profiles')
          .select('user_id, full_name')
          .in('user_id', userIds)
        setNames(Object.fromEntries((profiles ?? []).map((p) => [p.user_id, p.full_name])))
      }
    } catch {
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [eventId, supabase])

  useEffect(() => {
    load()
  }, [load])

  const today = todayInSaoPaulo()
  const summary = useMemo(() => summarizeInstallments(installments, today), [installments, today])

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-64 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    )
  }

  if (notFound || loadError || !event) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
        <AlertTriangle className="h-10 w-10 text-muted-foreground" />
        <div>
          <h1 className="text-xl font-semibold">
            {notFound ? 'Evento não encontrado' : 'Não foi possível carregar o evento'}
          </h1>
          <p className="text-muted-foreground">
            {notFound
              ? 'Ele pode ter sido excluído ou o link está incorreto.'
              : 'Verifique sua conexão e tente novamente.'}
          </p>
        </div>
        <div className="flex gap-2">
          {loadError && <Button onClick={() => { setLoading(true); load() }}>Tentar novamente</Button>}
          <Button variant="outline" asChild>
            <Link href="/eventos">Voltar para Eventos</Link>
          </Button>
        </div>
      </div>
    )
  }

  const statusColor = RESERVATION_STATUS_COLORS[event.reservation_status] ?? '#9CA3AF'

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <Button variant="ghost" size="icon" asChild aria-label="Voltar para Eventos">
          <Link href="/eventos">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">
            <Link href="/eventos" className="hover:underline">Eventos</Link> / Detalhes
          </p>
          <h1 className="break-words text-2xl font-bold tracking-tight sm:text-3xl">{event.name}</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge style={{ backgroundColor: statusColor, color: '#fff' }}>
              {RESERVATION_STATUS_LABELS[event.reservation_status] ?? event.reservation_status}
            </Badge>
            <Badge variant="outline">{EVENT_TYPE_LABELS[event.event_type] ?? event.event_type}</Badge>
            <Badge variant="outline">{EVENT_CATEGORY_LABELS[event.event_category] ?? event.event_category}</Badge>
          </div>
        </div>
        {canEditEvent && (
          <Button onClick={() => setEditing(true)}>
            <Edit className="mr-2 h-4 w-4" />
            Editar
          </Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Informações */}
          <Card>
            <CardHeader>
              <CardTitle>Informações do evento</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-sm text-muted-foreground">Data</dt>
                  <dd className="flex items-center gap-2 font-medium">
                    <Calendar className="h-4 w-4" />
                    {format(parseISO(event.event_date), "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Público estimado</dt>
                  <dd className="flex items-center gap-2 font-medium">
                    <Users className="h-4 w-4" />
                    {event.estimated_audience != null
                      ? event.estimated_audience.toLocaleString('pt-BR') + ' pessoas'
                      : 'Não informado'}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Contrato</dt>
                  <dd className="flex items-center gap-2 font-medium">
                    <FileText className="h-4 w-4" />
                    {event.has_contract ? 'Possui contrato' : 'Não possui contrato'}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Cadastrado por</dt>
                  <dd className="font-medium">
                    {(event.created_by && names[event.created_by]) || '—'}
                    <span className="block text-xs font-normal text-muted-foreground">
                      em {formatDateTime(event.created_at)} · atualizado em {formatDateTime(event.updated_at)}
                    </span>
                  </dd>
                </div>
              </dl>
              {event.observations && (
                <div className="border-t pt-4">
                  <p className="mb-1 text-sm text-muted-foreground">Observações</p>
                  <p className="whitespace-pre-wrap">{event.observations}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Parcelas */}
          <Card>
            <CardHeader>
              <CardTitle>Parcelas</CardTitle>
            </CardHeader>
            <CardContent>
              {installments.length === 0 ? (
                <p className="py-6 text-center text-muted-foreground">Nenhuma parcela cadastrada.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="py-2 pr-2">Parcela</th>
                        <th className="py-2 pr-2 text-right">Valor</th>
                        <th className="py-2 pr-2">Vencimento</th>
                        <th className="py-2 pr-2">Situação</th>
                        <th className="py-2">Pagamento</th>
                      </tr>
                    </thead>
                    <tbody>
                      {installments.map((i) => {
                        const late = isOverdue(i, today)
                        return (
                          <tr key={i.id} className="border-b last:border-0">
                            <td className="py-2 pr-2">
                              {i.installment_number} de {installments.length}
                            </td>
                            <td className="py-2 pr-2 text-right tabular-nums">{formatBRL(Number(i.amount))}</td>
                            <td className="py-2 pr-2">{formatDay(i.due_date)}</td>
                            <td className="py-2 pr-2">
                              {i.payment_status === 'PAGO' ? (
                                <Badge className="bg-green-100 text-green-800 hover:bg-green-100">
                                  <CheckCircle2 className="mr-1 h-3 w-3" /> Pago
                                </Badge>
                              ) : late ? (
                                <Badge className="bg-red-100 text-red-800 hover:bg-red-100">
                                  <AlertTriangle className="mr-1 h-3 w-3" /> Vencido
                                </Badge>
                              ) : (
                                <Badge variant="outline">{PAYMENT_STATUS_LABELS[i.payment_status] ?? i.payment_status}</Badge>
                              )}
                            </td>
                            <td className="py-2 text-muted-foreground">
                              {i.paid_at ? formatDay(i.paid_at) : '—'}
                              {i.payment_method ? ` · ${i.payment_method}` : ''}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Histórico */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="h-5 w-5" /> Histórico de alterações
              </CardTitle>
            </CardHeader>
            <CardContent>
              {history.length === 0 ? (
                <p className="py-4 text-center text-muted-foreground">Nenhuma alteração registrada.</p>
              ) : (
                <ol className="space-y-3">
                  {history.map((h) => (
                    <li key={h.id} className="flex gap-3 text-sm">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <div>
                        <p>
                          <span className="font-medium">{FIELD_LABELS[h.field_changed] ?? h.field_changed}</span>
                          {': '}
                          {readableValue(h.field_changed, h.old_value)} → {readableValue(h.field_changed, h.new_value)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateTime(h.changed_at)}
                          {h.changed_by && names[h.changed_by] ? ` · ${names[h.changed_by]}` : ''}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Resumo financeiro */}
        <Card className={summary.overdueCount > 0 ? 'border-red-300' : ''}>
          <CardHeader>
            <CardTitle>Situação financeira</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Badge variant="outline" className="text-sm">{FINANCIAL_STATUS_LABELS[summary.status]}</Badge>
            {summary.overdueCount > 0 && (
              <p className="flex items-center gap-2 rounded-md bg-red-50 p-2 text-red-700">
                <AlertTriangle className="h-4 w-4" />
                {summary.overdueCount} parcela{summary.overdueCount > 1 ? 's' : ''} vencida
                {summary.overdueCount > 1 ? 's' : ''}
              </p>
            )}
            <dl className="space-y-2">
              {[
                ['Valor contratado', summary.contracted],
                ['Recebido', summary.received],
                ['A receber', summary.pending],
                ['Vencido', summary.overdue],
              ].map(([label, value]) => (
                <div key={label as string} className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-medium tabular-nums">{formatBRL(value as number)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-2 border-t pt-2">
                <dt className="text-muted-foreground">Percentual recebido</dt>
                <dd className="font-medium tabular-nums">
                  {summary.percentReceived.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Editar evento</DialogTitle>
            <DialogDescription>Faça as alterações necessárias no evento.</DialogDescription>
          </DialogHeader>
          <EventForm
            date={parseISO(event.event_date)}
            event={event}
            onCancel={() => setEditing(false)}
            onSuccess={() => {
              setEditing(false)
              load()
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
