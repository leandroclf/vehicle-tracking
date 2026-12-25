import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/auth-middleware';
import { getDbPool } from '@/lib/database';
import { z } from 'zod';

// Esquema para validar dados de preferências
const preferencesSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).default('system'),
  sidebar_collapsed: z.boolean().default(false),
  dashboard_layout: z.enum(['compact', 'detailed', 'grid']).default('detailed'),
  favorite_vehicles: z.array(z.string()).default([]),
  default_page: z.enum(['dashboard', 'map', 'vehicles', 'reports']).default('dashboard'),
  distance_unit: z.enum(['km', 'mi']).default('km'),
  language: z.enum(['pt-BR', 'en-US', 'es']).default('pt-BR'),
  map_settings: z.object({
    default_zoom: z.number().int().min(1).max(20).default(13),
    show_traffic: z.boolean().default(true),
    show_weather: z.boolean().default(false),
    style: z.enum(['standard', 'satellite', 'terrain', 'night']).default('standard')
  }).default({})
});

const DEFAULTS = preferencesSchema.parse({});

// Função para estruturar respostas de erro de forma consistente
function errorResponse(message: string, details?: any, status: number = 400) {
  return NextResponse.json({ 
    success: false,
    error: message,
    details: details || undefined
  }, { status });
}

// Função para estruturar respostas de sucesso de forma consistente
function successResponse(data: any, message?: string, status: number = 200) {
  return NextResponse.json({ 
    success: true,
    message,
    data
  }, { status });
}

// Handler para obter preferências do usuário (GET)
export async function GET(request: NextRequest) {
  try {
    // Verificar autenticação do usuário
    const authResult = await verifyAuth(request);
    if (!authResult.user) {
      return errorResponse(
        authResult.error || 'Não autorizado',
        undefined,
        authResult.status || 401
      );
    }
    
    const userId = authResult.user.id;
    
    // Buscar preferências do usuário
    const pool = getDbPool();
    const settingsQuery = `
      SELECT preferences
      FROM user_settings
      WHERE user_id = $1
    `;
    const settingsResult = await pool.query(settingsQuery, [userId]);
    // O registro pode ter só parte das chaves, conforme a tela que o criou
    const stored = settingsResult.rows[0]?.preferences ?? {};
    const preferences = {
      ...DEFAULTS,
      ...stored,
      map_settings: { ...DEFAULTS.map_settings, ...stored.map_settings },
    };

    return successResponse({ preferences });
    
  } catch (error) {
    console.error('Erro ao processar requisição de preferências:', error);
    return errorResponse('Erro interno do servidor', undefined, 500);
  }
}

// Handler para atualizar preferências (PUT)
export async function PUT(request: NextRequest) {
  try {
    // Verificar autenticação do usuário
    const authResult = await verifyAuth(request);
    if (!authResult.user) {
      return errorResponse(
        authResult.error || 'Não autorizado',
        undefined,
        authResult.status || 401
      );
    }
    
    const userId = authResult.user.id;
    
    // Extrair e validar corpo da requisição
    const body = await request.json();
    const preferencesResult = preferencesSchema.safeParse(body);
    
    if (!preferencesResult.success) {
      return errorResponse(
        'Dados inválidos', 
        preferencesResult.error.format()
      );
    }
    
    const preferencesData = preferencesResult.data;
    
    // Mescla com o que já existe, sem perder as chaves de outras telas
    const { rows: [result] } = await getDbPool().query(
      `INSERT INTO user_settings (user_id, preferences, updated_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id) DO UPDATE
       SET preferences = COALESCE(user_settings.preferences, '{}'::jsonb) || EXCLUDED.preferences,
           updated_at = EXCLUDED.updated_at
       RETURNING preferences`,
      [userId, JSON.stringify(preferencesData), new Date().toISOString()]
    );

    return successResponse(
      { preferences: result.preferences },
      'Preferências atualizadas com sucesso'
    );
    
  } catch (error) {
    console.error('Erro ao processar atualização de preferências:', error);
    return errorResponse('Erro interno do servidor', undefined, 500);
  }
}