/**
 * API Endpoints - Data Export
 * @description Endpoints para exportação de dados analytics
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/auth-middleware';
import { analyticsService } from '@/lib/analytics/analytics-service';
import { analyticsFiltersSchema, ignoredFilters, toScope } from '@/lib/analytics/analytics-filters';
import { z } from 'zod';

// Schema para exportação
const exportSchema = z.object({
  type: z.enum(['analytics', 'raw_data', 'report']),
  format: z.enum(['csv', 'excel', 'json']),
  filters: analyticsFiltersSchema.default({}),
  includeCharts: z.boolean().optional()
});

/**
 * POST /api/analytics/export
 * Inicia processo de exportação de dados
 */
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }

    const user = authResult.user;
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Não autorizado' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const exportRequest = exportSchema.parse(body);

    // Gerar exportação de forma síncrona (não há tabela de exports no schema)
    const result = await analyticsService.exportData(
      user.id,
      exportRequest.type,
      exportRequest.format,
      toScope(exportRequest.filters)
    );

    if (!result.success || !result.data) {
      return NextResponse.json(
        { success: false, error: result.error || 'Erro ao exportar dados' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: result.data,
      ignoredFilters: ignoredFilters(exportRequest.filters)
    });

  } catch (error) {
    console.error('Erro ao exportar dados:', error);

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Dados inválidos', details: error.errors },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Erro interno do servidor' },
      { status: 500 }
    );
  }
}