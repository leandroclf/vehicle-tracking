import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAuth } from '@/lib/auth-middleware';
import { periodEnd } from '@/lib/date-range';
import { ownsVehicle } from './vehicle-history';

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  from: z.coerce.date().optional(),
  to: periodEnd.optional(),
  type: z.string().max(50).optional(),
});

type Query = z.infer<typeof querySchema>;
type Context = { params: Promise<{ id: string }> };

/** Consulta de histórico: autentica, valida os filtros e confirma o dono do veículo. */
export function vehicleHistoryRoute(load: (vehicleId: number, query: Query) => Promise<Record<string, unknown>>) {
  return async (request: NextRequest, context: Context): Promise<NextResponse> => {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: auth.error || 'Não autorizado' }, { status: auth.status || 401 });

    const vehicleId = z.coerce.number().int().positive().max(2147483647).safeParse((await context.params).id);
    const query = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams.entries()));
    if (!vehicleId.success || !query.success) {
      return NextResponse.json({ error: 'Parâmetros inválidos', details: query.error?.format() }, { status: 400 });
    }

    try {
      if (!(await ownsVehicle(auth.user.id, vehicleId.data))) {
        return NextResponse.json({ error: 'Veículo não encontrado' }, { status: 404 });
      }
      return NextResponse.json(await load(vehicleId.data, query.data));
    } catch (error) {
      console.error('Erro ao consultar histórico do veículo:', error);
      return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
    }
  };
}
