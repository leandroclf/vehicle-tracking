import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/auth-middleware';
import { db } from '@/lib/database';
import { reports } from '@/lib/schema';
import { z } from 'zod';
import { periodEnd } from '@/lib/date-range';
import { generateReportContent, getOwnedVehicles, listCustomRecords, MAX_CUSTOM_ROWS } from '@/lib/reports/report-service';
import { CUSTOM_FIELD_IDS, FILTER_FIELD_IDS, FILTERABLE, isTextFilter, Operator, OPERATORS } from '@/lib/reports/report-types';

const filterSchema = z.object({
  field: z.enum(FILTER_FIELD_IDS),
  operator: z.enum(Object.keys(OPERATORS) as [Operator, ...Operator[]]),
  value: z.union([z.string().min(1), z.number().finite()]),
}).refine(
  ({ field, operator, value }) => FILTERABLE[field].includes(operator) && typeof value === (isTextFilter(field) ? 'string' : 'number'),
  { message: 'Operador ou valor incompatível com o campo' }
);

const customReportSchema = z.object({
  title: z.string().min(1),
  vehicleIds: z.array(z.coerce.number().int().positive()).min(1),
  startDate: z.coerce.date(),
  endDate: periodEnd,
  format: z.enum(['pdf', 'excel', 'csv']).default('pdf'),
  customFields: z.array(z.enum(CUSTOM_FIELD_IDS)).min(1),
  customFilters: z.array(filterSchema).max(20).default([]),
  reportType: z.literal('custom').optional().default('custom'),
});

/**
 * POST /api/reports/custom - Gera e persiste um relatório customizado
 * com dados reais (trips/events/alerts) para o período e veículos.
 */
export async function POST(request: NextRequest) {
  try {
    const authResult = await verifyAuth(request);
    if (!authResult.user) {
      return NextResponse.json(
        { error: authResult.error || 'Não autorizado' },
        { status: authResult.status || 401 }
      );
    }
    const userId = authResult.user.id;

    const body = await request.json();
    const parsed = customReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { title, vehicleIds, startDate, endDate, format, customFields, customFilters } = parsed.data;
    if (startDate > endDate) {
      return NextResponse.json({ error: 'Período inválido' }, { status: 400 });
    }

    const owned = await getOwnedVehicles(userId, vehicleIds);
    if (owned.length === 0) {
      return NextResponse.json(
        { error: 'Nenhum veículo válido para o relatório' },
        { status: 404 }
      );
    }

    const records = await listCustomRecords(owned.map((vehicle) => vehicle.id), startDate, endDate, customFilters);
    if (!records) {
      return NextResponse.json({ error: `O relatório tem mais de ${MAX_CUSTOM_ROWS} registros. Reduza o período ou use filtros.` }, { status: 413 });
    }
    const content = { ...(await generateReportContent(owned, startDate, endDate)), records };

    const [row] = await db
      .insert(reports)
      .values({
        userId,
        title,
        type: 'custom',
        params: {
          start_date: startDate.toISOString(),
          end_date: endDate.toISOString(),
          vehicle_ids: owned.map(v => String(v.id)),
          format,
          custom_fields: customFields,
          custom_filters: customFilters,
        },
        status: 'completed',
        content,
      })
      .returning();

    return NextResponse.json({ report: { id: String(row.id) } }, { status: 201 });
  } catch (error) {
    console.error('Erro ao gerar relatório customizado:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
