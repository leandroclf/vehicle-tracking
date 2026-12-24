import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { errorResponse } from '@/lib/api-helpers';
import { verifyAuth } from '@/lib/auth-middleware';
import { createDriver, deleteDriver, DriverError, listDrivers, updateDriver } from '@/lib/drivers/driver-service';

// O formulário envia string vazia nos campos opcionais não preenchidos.
const optional = <T extends z.ZodTypeAny>(schema: T) => z.preprocess((value) => (value === '' || value === null ? undefined : value), schema.optional());

const driverSchema = z.object({
  name: z.string().trim().min(3, 'Nome deve ter pelo menos 3 caracteres').max(100, 'Nome não pode exceder 100 caracteres'),
  license_number: z.string().regex(/^\d{9,11}$/, 'O número da CNH deve ter de 9 a 11 dígitos'),
  license_type: optional(z.enum(['A', 'B', 'C', 'D', 'E', 'AB', 'AC', 'AD', 'AE'])),
  license_expiry: optional(z.string().date('Data de validade deve ser uma data no formato YYYY-MM-DD')),
  phone: optional(z.string().regex(/^(\+\d{1,3})?\s?\(?\d{2,3}\)?[\s.-]?\d{4,5}[\s.-]?\d{4}$/, 'Formato de telefone inválido')),
  email: optional(z.string().email('Email inválido')),
  status: z.enum(['active', 'inactive']).default('active'),
  notes: optional(z.string().max(500, 'Observações não podem exceder 500 caracteres')),
});

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(10),
  offset: z.coerce.number().int().min(0).default(0),
  search: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

const idSchema = z.coerce.number().int().positive().max(2147483647);

async function handle(request: NextRequest, action: (userId: string) => Promise<NextResponse>): Promise<NextResponse> {
  const auth = await verifyAuth(request);
  if (!auth.user) return errorResponse(auth.error || 'Não autorizado', undefined, auth.status || 401);
  try {
    return await action(auth.user.id);
  } catch (error) {
    if (error instanceof DriverError) return errorResponse(error.message, undefined, error.status);
    if (error instanceof z.ZodError) return errorResponse('Dados inválidos', error.format(), 400);
    if (error instanceof SyntaxError) return errorResponse('Corpo da requisição inválido', undefined, 400);
    console.error('Erro na API de motoristas:', error);
    return errorResponse('Erro interno do servidor', undefined, 500);
  }
}

export async function GET(request: NextRequest) {
  return handle(request, async (userId) => {
    const query = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams.entries()));
    const { drivers, total } = await listDrivers(userId, query);
    return NextResponse.json({ drivers, pagination: { total, limit: query.limit, offset: query.offset } });
  });
}

export async function POST(request: NextRequest) {
  return handle(request, async (userId) => {
    const driver = await createDriver(userId, driverSchema.parse(await request.json()));
    return NextResponse.json({ driver }, { status: 201 });
  });
}

export async function PUT(request: NextRequest) {
  return handle(request, async (userId) => {
    const body = (await request.json()) as { id?: unknown } | null;
    const id = idSchema.parse(new URL(request.url).searchParams.get('id') ?? body?.id);
    return NextResponse.json({ driver: await updateDriver(userId, id, driverSchema.parse(body)) });
  });
}

export async function DELETE(request: NextRequest) {
  return handle(request, async (userId) => {
    await deleteDriver(userId, idSchema.parse(new URL(request.url).searchParams.get('id')));
    return NextResponse.json({ success: true });
  });
}
