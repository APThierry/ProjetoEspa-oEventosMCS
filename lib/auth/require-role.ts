// lib/auth/require-role.ts
// Verificação de perfil no servidor (Route Handlers).
// Não confie apenas em botões escondidos no frontend: toda API sensível deve chamar isto.
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { UserRole } from '@/lib/types'

type RoleCheck =
  | { ok: true; userId: string; role: UserRole }
  | { ok: false; response: NextResponse }

export async function requireRole(allowed: UserRole[]): Promise<RoleCheck> {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) {
    return { ok: false, response: NextResponse.json({ error: 'Sua sessão expirou. Faça login novamente.' }, { status: 401 }) }
  }

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('user_id', user.id)
    .single()

  const role = profile?.role as UserRole | undefined
  if (!role || !allowed.includes(role)) {
    return { ok: false, response: NextResponse.json({ error: 'Você não possui permissão para realizar esta ação.' }, { status: 403 }) }
  }

  return { ok: true, userId: user.id, role }
}

/** Escapa texto antes de interpolar em HTML (e-mails). */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
