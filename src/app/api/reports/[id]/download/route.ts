import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/auth-middleware';
import { db } from '@/lib/database';
import { reports } from '@/lib/schema';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { formatDay } from '@/lib/date-range';
import { buildReportFile } from '@/lib/reports/report-file';
import { ReportContent, reportTable } from '@/lib/reports/report-service';
import { REPORT_FILES, reportTypeName } from '@/lib/reports/report-types';

const formatSchema = z.enum(['pdf', 'excel', 'csv', 'json']).default('json');

/**
 * GET /api/reports/[id]/download
 * Exporta o conteúdo persistido do relatório em ?format=pdf|excel|csv|json (padrão json).
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await verifyAuth(request);
    if (!authResult.user) {
      return NextResponse.json(
        { error: authResult.error || 'Não autorizado' },
        { status: authResult.status || 401 }
      );
    }

    const format = formatSchema.safeParse(new URL(request.url).searchParams.get('format') ?? undefined);
    if (!format.success) {
      return NextResponse.json({ error: 'Formato inválido' }, { status: 400 });
    }

    const { id } = await context.params;
    const reportId = parseInt(id, 10);
    if (Number.isNaN(reportId)) {
      return NextResponse.json({ error: 'ID de relatório inválido' }, { status: 400 });
    }

    const [row] = await db
      .select()
      .from(reports)
      .where(and(eq(reports.id, reportId), eq(reports.userId, authResult.user.id)))
      .limit(1);

    if (!row) {
      return NextResponse.json({ error: 'Relatório não encontrado' }, { status: 404 });
    }

    if (!row.content) {
      return NextResponse.json({ error: 'Relatório sem conteúdo disponível' }, { status: 409 });
    }

    const content = row.content as unknown as ReportContent;
    const params = (row.params ?? {}) as { start_date?: string; end_date?: string; custom_fields?: string[] };
    const baseFilename = `relatorio-${row.id}`;

    if (format.data !== 'json') {
      const { extension, contentType } = REPORT_FILES[format.data];
      const file = await buildReportFile(format.data, {
        title: row.type === 'custom' ? row.title : reportTypeName(row.type),
        period: `${formatDay(params.start_date ?? '')} a ${formatDay(params.end_date ?? '')}`,
        ...reportTable(row.type, params.custom_fields ?? [], content),
      });
      return new NextResponse(file, {
        headers: {
          'Content-Type': contentType,
          'Content-Disposition': `attachment; filename="${baseFilename}.${extension}"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    return NextResponse.json(
      { title: row.title, type: row.type, params: row.params, content },
      {
        headers: {
          'Content-Disposition': `attachment; filename="${baseFilename}.json"`,
        },
      }
    );
  } catch (error) {
    console.error('Erro ao baixar relatório:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
