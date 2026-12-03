// app/api/email/verify/route.ts
import { NextResponse } from 'next/server';
import { verifyEmailConfiguration } from '@/lib/email';
import { requireRole } from '@/lib/auth/require-role';

export async function GET() {
  try {
    const auth = await requireRole(['ADMIN']);
    if (!auth.ok) return auth.response;

    const result = await verifyEmailConfiguration();
    
    return NextResponse.json({
      ...result,
      provider: 'Microsoft Graph API',
      fromEmail: process.env.EMAIL_FROM,
    });
  } catch (error: any) {
    return NextResponse.json({ 
      success: false,
      error: 'Não foi possível verificar a configuração de e-mail'
    }, { status: 500 });
  }
}