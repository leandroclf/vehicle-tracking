/**
 * Serviço de Analytics - Versão 2.1 (Refatorado para Drizzle ORM)
 * @description Serviço responsável por calcular métricas, gerar insights e fornecer dados para o dashboard
 */

import { db, getDbPool } from '@/lib/database';
import { vehicles, trips, alerts } from '@/lib/schema';
import { eq, and, gte, inArray } from 'drizzle-orm';
import {
  FleetMetrics,
  UsageMetrics,
  SecurityMetrics,
  AnalyticsInsight,
  AnalyticsAlert,
  TimeSeries,
  DashboardConfig
} from '@/types/analytics';

export class AnalyticsService {
  /**
   * Calcula métricas da frota
   */
  async getFleetMetrics(userId: string, filters?: DashboardConfig['filters']): Promise<FleetMetrics> {
    try {
      // Buscar todos os veículos do usuário
      const userVehicles = await db.query.vehicles.findMany({
        where: eq(vehicles.userId, userId),
        with: {
          status: true
        }
      });

      const totalVehicles = userVehicles.length;
      // A relação `status` encobre a coluna de mesmo nome na consulta acima
      const activeVehicles = (await db.query.vehicles.findMany({
        where: and(eq(vehicles.userId, userId), eq(vehicles.status, 'active')),
        columns: { id: true }
      })).length;
      const userVehicleIds = userVehicles.map(v => v.id);

      // Considerar online se atualizado nos últimos 15 minutos
      const now = new Date();
      const onlineThreshold = new Date(now.getTime() - 15 * 60 * 1000);

      const onlineVehicles = userVehicles.filter(v =>
        v.status?.lastUpdate && new Date(v.status.lastUpdate) > onlineThreshold
      ).length;

      const offlineVehicles = totalVehicles - onlineVehicles;

      // Calcular distância total (baseado nas viagens do dia)
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const userTrips = userVehicleIds.length === 0 ? [] : await db.query.trips.findMany({
        where: and(gte(trips.startTime, todayStart), inArray(trips.vehicleId, userVehicleIds))
      });

      const totalDistance = userTrips.reduce((sum, t) => sum + (t.distance || 0), 0);
      const fuelConsumption = totalDistance * 0.08; // Estimativa 8L/100km

      // Velocidade média (baseada no status atual dos veículos em movimento)
      const movingVehicles = userVehicles.filter(v => v.status?.isMoving);
      const averageSpeed = movingVehicles.length > 0
        ? movingVehicles.reduce((sum, v) => sum + (v.status?.speed || 0), 0) / movingVehicles.length
        : 0;

      return {
        totalVehicles: { value: totalVehicles, unit: 'veículos' },
        activeVehicles: { value: activeVehicles, unit: 'veículos' },
        onlineVehicles: { value: onlineVehicles, unit: 'veículos' },
        offlineVehicles: { value: offlineVehicles, unit: 'veículos' },
        averageSpeed: { value: Math.round(averageSpeed), unit: 'km/h' },
        totalDistance: { value: Math.round(totalDistance), unit: 'km' },
        fuelConsumption: { value: Math.round(fuelConsumption), unit: 'L' }
      };
    } catch (error) {
      console.error('Erro ao calcular métricas da frota:', error);
      throw error;
    }
  }

  /**
   * Calcula métricas de utilização
   */
  async getUsageMetrics(userId: string, filters?: DashboardConfig['filters']): Promise<UsageMetrics> {
    try {
      const pool = getDbPool();
      const [daily, weekly, monthly, speeds] = await Promise.all([
        pool.query(
          `SELECT to_char(date_trunc('day', t.start_time), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS bucket, count(DISTINCT t.vehicle_id)::int AS value
           FROM trips t JOIN vehicles v ON v.id = t.vehicle_id
           WHERE v.user_id = $1 AND t.start_time >= CURRENT_DATE - 6 GROUP BY 1 ORDER BY 1`,
          [userId]
        ),
        pool.query(
          `SELECT to_char(date_trunc('week', t.start_time), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS bucket, round(sum(t.distance)::numeric, 1)::float AS value
           FROM trips t JOIN vehicles v ON v.id = t.vehicle_id
           WHERE v.user_id = $1 AND t.start_time >= date_trunc('week', CURRENT_DATE) - interval '7 weeks' GROUP BY 1 ORDER BY 1`,
          [userId]
        ),
        pool.query(
          `SELECT to_char(date_trunc('month', t.start_time), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS bucket, round(sum(t.fuel_consumed)::numeric, 1)::float AS value
           FROM trips t JOIN vehicles v ON v.id = t.vehicle_id
           WHERE v.user_id = $1 AND t.fuel_consumed IS NOT NULL
             AND t.start_time >= date_trunc('month', CURRENT_DATE) - interval '5 months' GROUP BY 1 ORDER BY 1`,
          [userId]
        ),
        pool.query(
          `SELECT width_bucket(t.max_speed::float8, ARRAY[31, 61, 91, 121]::float8[])::int AS bucket, count(*)::int AS value
           FROM trips t JOIN vehicles v ON v.id = t.vehicle_id
           WHERE v.user_id = $1 AND t.start_time >= CURRENT_DATE - 29 AND t.max_speed IS NOT NULL GROUP BY 1`,
          [userId]
        ),
      ]);
      const series = (rows: Array<{ bucket: string; value: number }>) =>
        rows.map(({ bucket, value }) => ({ timestamp: bucket, value }));

      const dailyActiveVehicles: TimeSeries = { name: 'Veículos Ativos Diários', data: series(daily.rows) };
      const weeklyDistance: TimeSeries = { name: 'Distância Semanal', data: series(weekly.rows), unit: 'km' };
      const monthlyFuelConsumption: TimeSeries = { name: 'Consumo Mensal de Combustível', data: series(monthly.rows), unit: 'L' };

      // Viagens dos últimos 30 dias por faixa de velocidade máxima
      const speedDistribution = { ranges: ['0-30', '31-60', '61-90', '91-120', '120+'], values: [0, 0, 0, 0, 0] };
      for (const { bucket, value } of speeds.rows as Array<{ bucket: number; value: number }>) {
        speedDistribution.values[bucket] = value;
      }

      return { dailyActiveVehicles, weeklyDistance, monthlyFuelConsumption, speedDistribution };
    } catch (error) {
      console.error('Erro ao calcular métricas de utilização:', error);
      throw error;
    }
  }

  /**
   * Calcula métricas de segurança
   */
  async getSecurityMetrics(userId: string, filters?: DashboardConfig['filters']): Promise<SecurityMetrics> {
    try {
      const userVehicles = await db.query.vehicles.findMany({ where: eq(vehicles.userId, userId), columns: { id: true } });
      const recentAlerts = userVehicles.length === 0 ? [] : await db.query.alerts.findMany({
        where: and(inArray(alerts.vehicleId, userVehicles.map(v => v.id)), eq(alerts.isResolved, false)),
        columns: { type: true }
      });

      // Contagem por tipo
      const speedingViolations = recentAlerts.filter(a => a.type === 'speed').length;
      const geofenceViolations = recentAlerts.filter(a => a.type === 'geofence').length;
      const unauthorizedAccess = recentAlerts.filter(a => a.type === 'security').length;
      const emergencyAlerts = recentAlerts.filter(a => a.type === 'sos').length;

      const totalViolations = speedingViolations + geofenceViolations + unauthorizedAccess;
      const riskScore = Math.max(0, 100 - (totalViolations * 5));

      return {
        speedingViolations: { value: speedingViolations, unit: 'violações' },
        geofenceViolations: { value: geofenceViolations, unit: 'violações' },
        unauthorizedAccess: { value: unauthorizedAccess, unit: 'eventos' },
        emergencyAlerts: { value: emergencyAlerts, unit: 'alertas' },
        riskScore: { value: riskScore, unit: 'pontos' }
      };
    } catch (error) {
      console.error('Erro ao calcular métricas de segurança:', error);
      throw error;
    }
  }

  /**
   * Gera insights automáticos
   */
  async generateInsights(userId: string): Promise<AnalyticsInsight[]> {
    return []; // Retornar vazio por enquanto para evitar erros
  }

  /**
   * Verifica alertas
   */
  async checkAlerts(userId: string, thresholds: Record<string, number>): Promise<AnalyticsAlert[]> {
    return []; // Retornar vazio por enquanto
  }

  /**
   * Exporta dados de analytics de forma síncrona.
   * Não há tabela de exports no schema; o arquivo é gerado em memória e
   * devolvido como data URI para download imediato.
   */
  async exportData(
    userId: string,
    type: 'analytics' | 'raw_data' | 'report',
    format: 'csv' | 'excel' | 'json'
  ): Promise<{
    success: boolean;
    data?: { id: string; status: 'completed'; downloadUrl: string; expiresAt: string };
    error?: string;
  }> {
    try {
      const [fleet, usage, security] = await Promise.all([
        this.getFleetMetrics(userId),
        this.getUsageMetrics(userId),
        this.getSecurityMetrics(userId)
      ]);

      const generatedAt = new Date();
      let content: Buffer;
      let mimeType: string;

      if (format === 'json') {
        content = Buffer.from(JSON.stringify(
          { type, generatedAt: generatedAt.toISOString(), metrics: { fleet, usage, security } },
          null,
          2
        ), 'utf-8');
        mimeType = 'application/json;charset=utf-8';
      } else {
        const rows: string[][] = [['secao', 'metrica', 'valor', 'unidade']];
        const appendMetrics = (section: string, metrics: FleetMetrics | SecurityMetrics) => {
          for (const [name, metric] of Object.entries(metrics)) {
            rows.push([section, name, String(metric.value), metric.unit]);
          }
        };
        appendMetrics('frota', fleet);
        appendMetrics('seguranca', security);
        if (format === 'excel') {
          const XLSX = await import('xlsx');
          const book = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Métricas');
          content = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
          mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        } else {
          content = Buffer.from(rows.map(row => row.join(',')).join('\n'), 'utf-8');
          mimeType = 'text/csv;charset=utf-8';
        }
      }

      const downloadUrl = `data:${mimeType};base64,${content.toString('base64')}`;
      const expiresAt = new Date(generatedAt.getTime() + 24 * 60 * 60 * 1000).toISOString();

      return {
        success: true,
        data: {
          id: `export_${generatedAt.getTime()}`,
          status: 'completed',
          downloadUrl,
          expiresAt
        }
      };
    } catch (error) {
      console.error('Erro ao exportar dados de analytics:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
}

export const analyticsService = new AnalyticsService();