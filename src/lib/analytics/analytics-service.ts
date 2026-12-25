/**
 * Serviço de Analytics - Versão 2.1 (Refatorado para Drizzle ORM)
 * @description Serviço responsável por calcular métricas, gerar insights e fornecer dados para o dashboard
 */

import { db, getDbPool } from '@/lib/database';
import { vehicles, trips } from '@/lib/schema';
import { eq, and, gte, inArray } from 'drizzle-orm';
import {
  FleetMetrics,
  UsageMetrics,
  SecurityMetrics,
  AnalyticsInsight,
  AnalyticsAlert,
  TimeSeries
} from '@/types/analytics';

export interface AnalyticsScope {
  /** Vazio: frota inteira */
  vehicleIds?: number[];
  /** Período em ISO 8601. Sem ele, cada métrica usa a própria janela. */
  from?: string;
  to?: string;
}

const VEHICLE_SCOPE = 'v.user_id = $1 AND ($2::int[] IS NULL OR v.id = ANY($2::int[]))';
const scopeValues = (userId: string, { vehicleIds, from, to }: AnalyticsScope) => [userId, vehicleIds?.length ? vehicleIds : null, from ?? null, to ?? null];
const inPeriod = (column: string, defaultStart: string) =>
  `${column} >= COALESCE($3::timestamp, ${defaultStart}) AND ${column} <= COALESCE($4::timestamp, 'infinity'::timestamp)`;

export class AnalyticsService {
  /**
   * Calcula métricas da frota
   */
  async getFleetMetrics(userId: string, { vehicleIds = [] }: AnalyticsScope = {}): Promise<FleetMetrics> {
    try {
      const owned = and(eq(vehicles.userId, userId), vehicleIds.length > 0 ? inArray(vehicles.id, vehicleIds) : undefined);
      const userVehicles = await db.query.vehicles.findMany({
        where: owned,
        with: {
          status: true
        }
      });

      const totalVehicles = userVehicles.length;
      // A relação `status` encobre a coluna de mesmo nome na consulta acima
      const activeVehicles = (await db.query.vehicles.findMany({
        where: and(owned, eq(vehicles.status, 'active')),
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
  async getUsageMetrics(userId: string, scope: AnalyticsScope = {}): Promise<UsageMetrics> {
    try {
      const pool = getDbPool();
      const values = scopeValues(userId, scope);
      const [daily, weekly, monthly, speeds] = await Promise.all([
        pool.query(
          `SELECT to_char(date_trunc('day', t.start_time), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS bucket, count(DISTINCT t.vehicle_id)::int AS value
           FROM trips t JOIN vehicles v ON v.id = t.vehicle_id
           WHERE ${VEHICLE_SCOPE} AND ${inPeriod('t.start_time', 'CURRENT_DATE - 6')} GROUP BY 1 ORDER BY 1`,
          values
        ),
        pool.query(
          `SELECT to_char(date_trunc('week', t.start_time), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS bucket, round(sum(t.distance)::numeric, 1)::float AS value
           FROM trips t JOIN vehicles v ON v.id = t.vehicle_id
           WHERE ${VEHICLE_SCOPE} AND ${inPeriod('t.start_time', "date_trunc('week', CURRENT_DATE) - interval '7 weeks'")} GROUP BY 1 ORDER BY 1`,
          values
        ),
        pool.query(
          `SELECT to_char(date_trunc('month', t.start_time), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS bucket, round(sum(t.fuel_consumed)::numeric, 1)::float AS value
           FROM trips t JOIN vehicles v ON v.id = t.vehicle_id
           WHERE ${VEHICLE_SCOPE} AND t.fuel_consumed IS NOT NULL
             AND ${inPeriod('t.start_time', "date_trunc('month', CURRENT_DATE) - interval '5 months'")} GROUP BY 1 ORDER BY 1`,
          values
        ),
        pool.query(
          `SELECT width_bucket(t.max_speed::float8, ARRAY[31, 61, 91, 121]::float8[])::int AS bucket, count(*)::int AS value
           FROM trips t JOIN vehicles v ON v.id = t.vehicle_id
           WHERE ${VEHICLE_SCOPE} AND ${inPeriod('t.start_time', 'CURRENT_DATE - 29')} AND t.max_speed IS NOT NULL GROUP BY 1`,
          values
        ),
      ]);
      const series = (rows: Array<{ bucket: string; value: number }>) =>
        rows.map(({ bucket, value }) => ({ timestamp: bucket, value }));

      const dailyActiveVehicles: TimeSeries = { name: 'Veículos Ativos Diários', data: series(daily.rows) };
      const weeklyDistance: TimeSeries = { name: 'Distância Semanal', data: series(weekly.rows), unit: 'km' };
      const monthlyFuelConsumption: TimeSeries = { name: 'Consumo Mensal de Combustível', data: series(monthly.rows), unit: 'L' };

      // Viagens do período (sem período, 30 dias) por faixa de velocidade máxima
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
  async getSecurityMetrics(userId: string, scope: AnalyticsScope = {}): Promise<SecurityMetrics> {
    try {
      // Alertas por tipo no período; sem período, os últimos 30 dias
      const { rows } = await getDbPool().query(
        `SELECT a.type, count(*)::int AS total FROM alerts a JOIN vehicles v ON v.id = a.vehicle_id
         WHERE ${VEHICLE_SCOPE} AND ${inPeriod('a.created_at', 'CURRENT_DATE - 29')} GROUP BY a.type`,
        scopeValues(userId, scope)
      );
      const total = (type: string) => (rows as Array<{ type: string; total: number }>).find((row) => row.type === type)?.total ?? 0;
      const speedingViolations = total('speed');
      const geofenceViolations = total('geofence');
      const unauthorizedAccess = total('security');
      const emergencyAlerts = total('sos');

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
   * Sempre vazio: a regra original usava `analyze_fuel_efficiency` e `maintenance_schedules`,
   * que não existem no schema atual.
   */
  async generateInsights(userId: string): Promise<AnalyticsInsight[]> {
    return [];
  }

  /**
   * Compara a frota com os limites informados, sem gravar nada.
   * `maxSpeed`: cada posição acima do limite recebida nos últimos 5 minutos.
   * `minFuelLevel`: último nível de combustível recebido, em %.
   */
  async checkAlerts(userId: string, thresholds: Record<string, number>): Promise<AnalyticsAlert[]> {
    const pool = getDbPool();
    const { maxSpeed, minFuelLevel } = thresholds;
    const createdAt = new Date().toISOString();
    const alerts: AnalyticsAlert[] = [];

    if (maxSpeed) {
      const { rows } = await pool.query(
        `SELECT e.id, e.vehicle_id, e.speed FROM events e JOIN vehicles v ON v.id = e.vehicle_id
         WHERE v.user_id = $1 AND e.type = 'location_update' AND e.speed > $2::real AND e.created_at >= now() - interval '5 minutes'
         ORDER BY e.id`,
        [userId, maxSpeed]
      );
      for (const { id, vehicle_id, speed } of rows as Array<{ id: number; vehicle_id: number; speed: number }>) {
        alerts.push({
          id: `speed-alert-${vehicle_id}-${id}`,
          type: 'threshold',
          severity: 'warning',
          title: 'Velocidade Excessiva',
          message: `Veículo excedendo limite de velocidade: ${speed} km/h`,
          metric: 'speed',
          currentValue: speed,
          thresholdValue: maxSpeed,
          vehicleId: String(vehicle_id),
          createdAt
        });
      }
    }

    if (minFuelLevel) {
      const { rows } = await pool.query(
        `SELECT v.id, v.name, s.fuel_level FROM vehicles v JOIN vehicle_status s ON s.vehicle_id = v.id
         WHERE v.user_id = $1 AND s.fuel_level < $2::real ORDER BY v.id`,
        [userId, minFuelLevel]
      );
      for (const { id, name, fuel_level } of rows as Array<{ id: number; name: string; fuel_level: number }>) {
        alerts.push({
          id: `fuel-alert-${id}-${Date.parse(createdAt)}`,
          type: 'threshold',
          severity: 'warning',
          title: 'Combustível Baixo',
          message: `Veículo ${name} com combustível baixo: ${fuel_level}%`,
          metric: 'fuel_level',
          currentValue: fuel_level,
          thresholdValue: minFuelLevel,
          vehicleId: String(id),
          createdAt
        });
      }
    }

    return alerts;
  }

  /** Veículos com leitura para cada limite: sem leitura, a ausência de alerta não prova nada. */
  async thresholdCoverage(userId: string): Promise<{ vehicles: number; maxSpeed: number; minFuelLevel: number }> {
    const { rows } = await getDbPool().query(
      `SELECT count(*)::int AS vehicles, count(s.fuel_level)::int AS "minFuelLevel",
              count(*) FILTER (WHERE EXISTS (SELECT 1 FROM events e WHERE e.vehicle_id = v.id AND e.type = 'location_update'
                AND e.created_at >= now() - interval '5 minutes'))::int AS "maxSpeed"
       FROM vehicles v LEFT JOIN vehicle_status s ON s.vehicle_id = v.id WHERE v.user_id = $1`,
      [userId]
    );
    return rows[0];
  }

  /**
   * Exporta dados de analytics de forma síncrona.
   * Não há tabela de exports no schema; o arquivo é gerado em memória e
   * devolvido como data URI para download imediato.
   */
  async exportData(
    userId: string,
    type: 'analytics' | 'raw_data' | 'report',
    format: 'csv' | 'excel' | 'json',
    scope: AnalyticsScope = {}
  ): Promise<{
    success: boolean;
    data?: { id: string; status: 'completed'; downloadUrl: string; expiresAt: string };
    error?: string;
  }> {
    try {
      const [fleet, usage, security] = await Promise.all([
        this.getFleetMetrics(userId, scope),
        this.getUsageMetrics(userId, scope),
        this.getSecurityMetrics(userId, scope)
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