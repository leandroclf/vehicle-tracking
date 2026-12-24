/**
 * API Endpoints - Dashboard Configuration
 * @description Endpoints para gerenciar configurações do dashboard
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/auth-middleware';
import { getDbPool } from '@/lib/database';
import { z } from 'zod';

// Schema para configuração de dashboard
const dashboardConfigSchema = z.object({
  layout: z.array(z.object({
    id: z.string(),
    type: z.string(),
    position: z.object({
      x: z.number(),
      y: z.number(),
      w: z.number(),
      h: z.number()
    }),
    config: z.record(z.unknown()).optional()
  })),
  filters: z.object({
    dateRange: z.object({
      start: z.string().optional(),
      end: z.string().optional(),
      preset: z.enum(['today', 'week', 'month', 'quarter', 'year']).optional()
    }).optional(),
    vehicles: z.array(z.string()).optional(),
    drivers: z.array(z.string()).optional(),
    routes: z.array(z.string()).optional()
  }).optional(),
  refreshInterval: z.number().optional(),
  theme: z.enum(['light', 'dark']).optional()
});

// Chave em user_settings.preferences
const PREFERENCE_KEY = 'analytics_dashboard';

// Usada enquanto o usuário não salvou a própria configuração
const DEFAULT_DASHBOARD_CONFIG = {
  layout: [
    {
      id: 'fleet-overview',
      type: 'fleet_metrics',
      position: { x: 0, y: 0, w: 6, h: 4 }
    },
    {
      id: 'usage-chart',
      type: 'usage_chart',
      position: { x: 6, y: 0, w: 6, h: 4 }
    },
    {
      id: 'security-alerts',
      type: 'security_metrics',
      position: { x: 0, y: 4, w: 4, h: 3 }
    },
    {
      id: 'recent-insights',
      type: 'insights_list',
      position: { x: 4, y: 4, w: 8, h: 3 }
    }
  ],
  refreshInterval: 30000, // 30 segundos
  theme: 'light'
};

/**
 * GET /api/analytics/dashboard/config
 * Retorna configuração do dashboard do usuário
 */
export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }

    if (!authResult.user) {
      return NextResponse.json(
        { success: false, error: 'Não autorizado' },
        { status: 401 }
      );
    }

    const { rows } = await getDbPool().query(
      'SELECT preferences->$2::text AS config FROM user_settings WHERE user_id = $1',
      [authResult.user.id, PREFERENCE_KEY]
    );
    return NextResponse.json({
      success: true,
      data: rows[0]?.config ?? DEFAULT_DASHBOARD_CONFIG
    });

  } catch (error) {
    console.error('Erro ao buscar configuração do dashboard:', error);
    return NextResponse.json(
      { success: false, error: 'Erro interno do servidor' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/analytics/dashboard/config
 * Atualiza configuração do dashboard do usuário
 */
export async function PUT(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }

    if (!authResult.user) {
      return NextResponse.json(
        { success: false, error: 'Não autorizado' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const config = dashboardConfigSchema.parse(body);

    await getDbPool().query(
      `INSERT INTO user_settings (user_id, preferences, updated_at)
       VALUES ($1, jsonb_build_object($2::text, $3::jsonb), now())
       ON CONFLICT (user_id) DO UPDATE SET
         preferences = COALESCE(user_settings.preferences, '{}'::jsonb) || EXCLUDED.preferences,
         updated_at = now()`,
      [authResult.user.id, PREFERENCE_KEY, JSON.stringify(config)]
    );
    return NextResponse.json({
      success: true,
      data: config
    });

  } catch (error) {
    console.error('Erro ao salvar configuração do dashboard:', error);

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
