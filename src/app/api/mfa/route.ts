import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/auth-middleware';

/** MFA fora do ciclo atual (openspec/ROADMAP.md): não há armazenamento de fatores nem canal de envio de código. */
async function unavailable(request: NextRequest): Promise<NextResponse> {
  const auth = await verifyAuth(request);
  if (!auth.user) return NextResponse.json({ error: auth.error || 'Não autorizado' }, { status: auth.status || 401 });
  return NextResponse.json(
    { success: false, error: 'Autenticação em dois fatores não está disponível nesta versão' },
    { status: 501 }
  );
}

export const GET = unavailable;
export const POST = unavailable;
export const PUT = unavailable;
export const DELETE = unavailable;
