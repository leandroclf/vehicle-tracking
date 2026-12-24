import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAuth } from '@/lib/auth-middleware';
import { getDbPool } from '@/lib/database';
import { GeofenceShape, isInsideGeofence } from '@/lib/geofence-geometry';

const id = z.coerce.number().int().positive().max(2147483647);
const querySchema = z.object({
  vehicle_id: id,
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  geofence_id: id.optional(),
});

/**
 * Informa em quais geocercas ativas do usuário o ponto está. Somente leitura:
 * eventos e alertas de entrada e saída são registrados pelo tracker.
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: auth.error || 'Não autorizado' }, { status: auth.status || 401 });

    const params = new URL(request.url).searchParams;
    const query = querySchema.safeParse({
      vehicle_id: params.get('vehicle_id') ?? params.get('vehicleId') ?? undefined,
      lat: params.get('lat') || undefined,
      lng: params.get('lng') || undefined,
      geofence_id: params.get('geofence_id') ?? params.get('geofenceId') ?? undefined,
    });
    if (!query.success) {
      return NextResponse.json({ error: 'Parâmetros de consulta inválidos', details: query.error.format() }, { status: 400 });
    }

    const { vehicle_id, lat, lng, geofence_id } = query.data;
    const pool = getDbPool();
    const vehicle = await pool.query('SELECT id FROM vehicles WHERE id = $1 AND user_id = $2', [vehicle_id, auth.user.id]);
    if (vehicle.rows.length === 0) {
      return NextResponse.json({ error: 'Veículo não encontrado ou não pertence ao usuário' }, { status: 404 });
    }

    const { rows } = await pool.query(
      `SELECT id, name, type, coordinates, radius FROM geofences
       WHERE user_id = $1 AND is_active AND ($2::int IS NULL OR id = $2::int)`,
      [auth.user.id, geofence_id ?? null]
    );
    const inside = (rows as Array<GeofenceShape & { id: number; name: string }>).filter((geofence) => isInsideGeofence({ lat, lng }, geofence));
    return NextResponse.json({
      inside: inside.length > 0,
      count: inside.length,
      geofences: inside.map(({ id: geofenceId, name, type }) => ({ id: geofenceId, name, type })),
    });
  } catch (error) {
    console.error('Erro ao verificar geocercas:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
