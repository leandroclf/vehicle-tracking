/**
 * API Endpoints - Dashboard Analytics
 * @description Endpoints para fornecer dados do dashboard analytics
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/auth-middleware';
import { analyticsService } from '@/lib/analytics/analytics-service';
import { analyticsFiltersSchema, ignoredFilters, splitThresholds, toScope } from '@/lib/analytics/analytics-filters';
import { z } from 'zod';
import type {
  FleetMetrics,
  UsageMetrics,
  SecurityMetrics,
  AnalyticsInsight
} from '@/types/analytics';

const thresholdsSchema = z.object({ thresholds: z.record(z.number()).nullish().transform((value) => value ?? {}) });

interface MetricsPayload {
  fleet?: FleetMetrics;
  usage?: UsageMetrics;
  security?: SecurityMetrics;
  insights?: AnalyticsInsight[];
}

/**
 * GET /api/analytics/metrics
 * Retorna métricas consolidadas do dashboard
 */
export async function GET(request: NextRequest) {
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

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'all';

    // Parse filters se fornecidos
    let filters = analyticsFiltersSchema.parse({});
    const filtersParam = searchParams.get('filters');
    if (filtersParam) {
      try {
        filters = analyticsFiltersSchema.parse(JSON.parse(filtersParam));
      } catch {
        return NextResponse.json(
          { success: false, error: 'Filtros inválidos' },
          { status: 400 }
        );
      }
    }

    const scope = toScope(filters);
    const metrics: MetricsPayload = {};

    // Buscar métricas baseadas no tipo solicitado
    if (type === 'all' || type === 'fleet') {
      metrics.fleet = await analyticsService.getFleetMetrics(user.id, scope);
    }

    if (type === 'all' || type === 'usage') {
      metrics.usage = await analyticsService.getUsageMetrics(user.id, scope);
    }

    if (type === 'all' || type === 'security') {
      metrics.security = await analyticsService.getSecurityMetrics(user.id, scope);
    }

    // Gerar insights se solicitado
    if (type === 'all' || type === 'insights') {
      metrics.insights = await analyticsService.generateInsights(user.id);
    }

    return NextResponse.json({
      success: true,
      data: metrics,
      ignoredFilters: ignoredFilters(filters),
      // Sem regra calculável hoje; ver generateInsights
      unavailable: metrics.insights ? ['insights'] : [],
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Erro ao buscar métricas:', error);
    return NextResponse.json(
      { success: false, error: 'Erro interno do servidor' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/analytics/metrics
 * Verifica alertas baseados em thresholds. `evaluated` traz os limites aplicados e quantos
 * veículos tinham leitura; `notEvaluated`, os que não têm regra ou vieram zerados.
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

    const body = thresholdsSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return NextResponse.json(
        { success: false, error: 'Limites inválidos' },
        { status: 400 }
      );
    }
    const { thresholds } = body.data;

    const { evaluated, notEvaluated } = splitThresholds(thresholds);
    const [alerts, coverage] = await Promise.all([
      analyticsService.checkAlerts(user.id, thresholds),
      analyticsService.thresholdCoverage(user.id)
    ]);

    return NextResponse.json({
      success: true,
      data: { alerts },
      evaluated: Object.fromEntries(evaluated.map((name) => [name, { vehiclesWithData: coverage[name], vehicles: coverage.vehicles }])),
      notEvaluated,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Erro ao verificar alertas:', error);
    return NextResponse.json(
      { success: false, error: 'Erro interno do servidor' },
      { status: 500 }
    );
  }
}