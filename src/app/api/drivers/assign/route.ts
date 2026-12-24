import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { errorResponse } from '@/lib/api-helpers';
import { verifyAuth } from '@/lib/auth-middleware';
import { assignVehicle, DriverError, listAssignments, removeAssignment, setDriverVehicles } from '@/lib/drivers/driver-service';

const idSchema = z.coerce.number().int().positive().max(2147483647);
const dateSchema = z.string().date('Data deve estar no formato YYYY-MM-DD').optional();

const vehicleSetSchema = z.object({
  driver_id: idSchema,
  vehicle_ids: z.array(idSchema).max(200, 'Máximo de 200 veículos por motorista'),
});

const assignmentSchema = z.object({
  driver_id: idSchema,
  vehicle_id: idSchema,
  start_date: dateSchema,
  end_date: dateSchema,
  is_primary: z.boolean().default(false),
}).refine((data) => !data.end_date || data.end_date >= (data.start_date ?? new Date().toISOString().slice(0, 10)), {
  message: 'A data de término não pode ser anterior à data de início',
  path: ['end_date'],
});

async function handle(request: NextRequest, action: (userId: string) => Promise<NextResponse>): Promise<NextResponse> {
  const auth = await verifyAuth(request);
  if (!auth.user) return errorResponse(auth.error || 'Não autorizado', undefined, auth.status || 401);
  try {
    return await action(auth.user.id);
  } catch (error) {
    if (error instanceof DriverError) return errorResponse(error.message, undefined, error.status);
    if (error instanceof z.ZodError) return errorResponse('Dados inválidos', error.format(), 400);
    if (error instanceof SyntaxError) return errorResponse('Corpo da requisição inválido', undefined, 400);
    console.error('Erro na API de vínculos de motoristas:', error);
    return errorResponse('Erro interno do servidor', undefined, 500);
  }
}

export async function GET(request: NextRequest) {
  return handle(request, async (userId) => {
    const { searchParams } = new URL(request.url);
    const driverId = searchParams.get('driver_id');
    const vehicleId = searchParams.get('vehicle_id');
    if (!driverId && !vehicleId) return errorResponse('É necessário fornecer driver_id ou vehicle_id');
    const assignments = await listAssignments(userId, {
      driverId: driverId ? idSchema.parse(driverId) : undefined,
      vehicleId: vehicleId ? idSchema.parse(vehicleId) : undefined,
    });
    return NextResponse.json({ assignments });
  });
}

/** Com vehicle_ids, define o conjunto completo de veículos; com vehicle_id, cria ou ajusta um vínculo. */
export async function POST(request: NextRequest) {
  return handle(request, async (userId) => {
    const body = (await request.json()) as { vehicle_ids?: unknown } | null;
    if (Array.isArray(body?.vehicle_ids)) {
      const { driver_id, vehicle_ids } = vehicleSetSchema.parse(body);
      return NextResponse.json({ driver: await setDriverVehicles(userId, driver_id, vehicle_ids) });
    }
    const assignment = await assignVehicle(userId, assignmentSchema.parse(body));
    return NextResponse.json({ assignment }, { status: 201 });
  });
}

export async function DELETE(request: NextRequest) {
  return handle(request, async (userId) => {
    await removeAssignment(userId, idSchema.parse(new URL(request.url).searchParams.get('id')));
    return NextResponse.json({ success: true });
  });
}
