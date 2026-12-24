import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAuth } from '@/lib/auth-middleware';
import { isAdministrator } from '@/lib/auth/admin';
import { createPasswordResetToken } from '@/lib/auth/password-reset-service';

/** POST /api/users/[id]/reset-link: o administrador obtém o link e o entrega ao usuário por um canal confiável. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: auth.error || 'Não autorizado' }, { status: auth.status || 401 });
    if (!(await isAdministrator(auth.user.id))) {
      return NextResponse.json({ error: 'Acesso restrito a administradores' }, { status: 403 });
    }

    const userId = z.string().uuid().safeParse((await context.params).id);
    const reset = userId.success ? await createPasswordResetToken(userId.data, auth.user.id) : null;
    if (!reset) return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 });

    // O fragmento não é enviado ao servidor, então o token não aparece em log de acesso.
    return NextResponse.json(
      { path: `/reset-password#token=${reset.token}`, expires_in_minutes: reset.expiresInMinutes },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('Erro ao gerar link de redefinição:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
