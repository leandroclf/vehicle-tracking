import { NextResponse } from 'next/server';

/** Sem despachante ativo no tracker, o comando ficaria parado na fila. */
export function commandDispatchUnavailable(): NextResponse | null {
  if (process.env.COMMANDS_DISPATCH_ENABLED === 'true') return null;
  return NextResponse.json(
    { error: 'O envio de comandos está desativado nesta instalação', code: 'DISPATCH_DISABLED' },
    { status: 503 }
  );
}
