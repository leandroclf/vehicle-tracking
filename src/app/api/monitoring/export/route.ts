import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAuth } from '@/lib/auth-middleware';
import { getDbPool } from '@/lib/database';
import { periodEnd } from '@/lib/date-range';
import { neutralizeFormula, Row, toCsv } from '@/lib/export/tabular';

const MAX_ROWS = 50000;
const MAX_PERIOD_MS = 92 * 24 * 60 * 60 * 1000;
const COLUMNS = ['registro', 'data_hora_utc', 'tipo', 'latitude', 'longitude', 'velocidade_kmh', 'direcao_graus', 'descricao'];

const exportSchema = z.object({
  vehicle_id: z.coerce.number().int().positive().max(2147483647),
  start_date: z.coerce.date(),
  end_date: periodEnd,
  format: z.enum(['csv', 'json', 'xlsx']).default('csv'),
  include_events: z.boolean().default(false),
  include_alerts: z.boolean().default(false),
}).refine((data) => data.end_date >= data.start_date, { message: 'A data final deve ser posterior à inicial', path: ['end_date'] })
  .refine((data) => data.end_date.getTime() - data.start_date.getTime() <= MAX_PERIOD_MS, { message: 'O período máximo é de 92 dias', path: ['end_date'] });

const TIME = (column: string) => `to_char(${column}, 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

/** Devolve o arquivo na própria resposta. */
export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: auth.error || 'Não autorizado' }, { status: auth.status || 401 });

    const parsed = exportSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Dados inválidos', details: parsed.error.format() }, { status: 400 });
    }
    const { vehicle_id, start_date, end_date, format, include_events, include_alerts } = parsed.data;

    const pool = getDbPool();
    const vehicle = (await pool.query('SELECT id, name, plate FROM vehicles WHERE id = $1 AND user_id = $2', [vehicle_id, auth.user.id])).rows[0];
    if (!vehicle) return NextResponse.json({ error: 'Veículo não encontrado ou não pertence ao usuário' }, { status: 404 });

    // Uma linha além do limite distingue "coube tudo" de "há mais dados".
    const { rows } = await pool.query(
      `SELECT registro, data_hora_utc, tipo, latitude, longitude, velocidade_kmh, direcao_graus, descricao FROM (
         SELECT CASE WHEN e.type = 'location_update' THEN 'posicao' ELSE 'evento' END AS registro,
                e.timestamp AS ordem, ${TIME('e.timestamp')} AS data_hora_utc, e.type AS tipo,
                e.lat AS latitude, e.lng AS longitude, e.speed AS velocidade_kmh, e.heading AS direcao_graus,
                e.attributes->>'geofence_name' AS descricao
         FROM events e
         WHERE e.vehicle_id = $1 AND e.timestamp BETWEEN $2::timestamp AND $3::timestamp
           AND (e.type = 'location_update' OR $4::boolean)
         UNION ALL
         SELECT 'alerta', a.created_at, ${TIME('a.created_at')}, a.type, NULL, NULL, NULL, NULL, concat_ws(': ', a.title, a.message)
         FROM alerts a
         WHERE $5::boolean AND a.vehicle_id = $1 AND a.created_at BETWEEN $2::timestamp AND $3::timestamp
       ) dados ORDER BY ordem LIMIT $6`,
      [vehicle_id, start_date.toISOString(), end_date.toISOString(), include_events, include_alerts, MAX_ROWS + 1]
    );
    if (rows.length > MAX_ROWS) {
      return NextResponse.json({ error: `O período tem mais de ${MAX_ROWS} registros. Reduza o intervalo.` }, { status: 413 });
    }

    const filename = `monitoramento_${vehicle_id}_${start_date.toISOString().slice(0, 10)}_${end_date.toISOString().slice(0, 10)}.${format}`;
    const headers = { 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'no-store', 'X-Total-Count': String(rows.length) };
    if (format === 'json') return NextResponse.json({ vehicle, records: rows }, { headers });
    if (format === 'csv') {
      return new NextResponse(toCsv(COLUMNS, rows as Row[]), { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8' } });
    }

    const XLSX = await import('xlsx');
    const table = [COLUMNS, ...(rows as Row[]).map((row) => COLUMNS.map((column) => neutralizeFormula(row[column])))];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(table), 'Monitoramento');
    const content = XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    return new NextResponse(content, {
      headers: { ...headers, 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    });
  } catch (error) {
    console.error('Erro ao exportar monitoramento:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
