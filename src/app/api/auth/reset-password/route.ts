import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { resetPassword } from '@/lib/auth/password-reset-service';

const resetPasswordSchema = z.object({
  resetToken: z.string().min(1, 'Token de recuperação é obrigatório').max(200),
  newPassword: z.string().min(8, 'Nova senha deve ter pelo menos 8 caracteres').max(72, 'Nova senha deve ter no máximo 72 caracteres'),
});

/** Não há provedor de e-mail: o link é emitido por um administrador em POST /api/users/[id]/reset-link. */
export async function POST() {
  return NextResponse.json(
    { error: 'O envio de link por e-mail não está disponível. Solicite um link de redefinição ao administrador.' },
    { status: 501 }
  );
}

export async function PUT(request: NextRequest) {
  try {
    const parsed = resetPasswordSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Dados inválidos', details: parsed.error.format() }, { status: 400 });
    }
    if (!(await resetPassword(parsed.data.resetToken, parsed.data.newPassword))) {
      return NextResponse.json({ success: false, error: 'Link inválido, expirado ou já utilizado' }, { status: 400 });
    }
    return NextResponse.json({ success: true, message: 'Senha redefinida. Entre com a nova senha.' });
  } catch (error) {
    console.error('Erro ao redefinir senha:', error);
    return NextResponse.json({ success: false, error: 'Erro interno do servidor' }, { status: 500 });
  }
}
