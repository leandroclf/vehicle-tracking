import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/auth-middleware';
import { getDbPool } from '@/lib/database';
import { z } from 'zod';

// Esquema para validar dados de notificações
const notificationsSchema = z.object({
  email_notifications: z.boolean().default(true),
  push_notifications: z.boolean().default(true),
  sms_notifications: z.boolean().default(false),
  notification_types: z.array(
    z.enum(['geocerca', 'velocidade', 'bateria', 'ignição', 'movimento'])
  ).default(['geocerca', 'velocidade', 'bateria']),
  time_threshold: z.number().int().min(0).max(60).default(15) // minutos
});

const DEFAULTS = notificationsSchema.parse({});

// Handler para obter configurações de notificações
export async function GET(request: NextRequest) {
  try {
    // Verificar autenticação do usuário
    const authResult = await verifyAuth(request);
    if (!authResult.user) {
      return NextResponse.json({ error: authResult.error || 'Não autorizado' }, { status: authResult.status || 401 });
    }
    
    const userId = authResult.user.id;
    
    // Buscar configurações de notificação existentes
    const pool = getDbPool();
    const settingsQuery = `
      SELECT notifications
      FROM user_settings
      WHERE user_id = $1
    `;
    const settingsResult = await pool.query(settingsQuery, [userId]);
    // O registro pode ter sido criado por outra tela, sem notificações
    const notificationSettings = { ...DEFAULTS, ...settingsResult.rows[0]?.notifications };

    return NextResponse.json({ settings: { notifications: notificationSettings } });
    
  } catch (error) {
    console.error('Erro ao processar requisição:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}

// Handler para atualizar configurações de notificações
export async function PUT(request: NextRequest) {
  try {
    // Verificar autenticação do usuário
    const authResult = await verifyAuth(request);
    if (!authResult.user) {
      return NextResponse.json({ error: authResult.error || 'Não autorizado' }, { status: authResult.status || 401 });
    }
    
    const userId = authResult.user.id;
    
    // Obter e validar corpo da requisição
    const body = await request.json();
    const validationResult = notificationsSchema.safeParse(body);
    
    if (!validationResult.success) {
      return NextResponse.json({ error: 'Dados inválidos', details: validationResult.error.format() }, { status: 400 });
    }
    
    const notificationSettings = validationResult.data;
    
    const { rows: [saved] } = await getDbPool().query(
      `INSERT INTO user_settings (user_id, notifications, updated_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id) DO UPDATE
       SET notifications = EXCLUDED.notifications, updated_at = EXCLUDED.updated_at
       RETURNING notifications`,
      [userId, JSON.stringify(notificationSettings), new Date().toISOString()]
    );

    // Retornar configurações atualizadas
    return NextResponse.json({ 
      settings: { 
        notifications: saved.notifications 
      },
      message: 'Configurações de notificação atualizadas com sucesso'
    });
    
  } catch (error) {
    console.error('Erro ao processar requisição:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}