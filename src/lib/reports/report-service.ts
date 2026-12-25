import { db, getDbPool } from '@/lib/database';
import { alerts, events, trips, vehicles } from '@/lib/schema';
import type { Row } from '@/lib/export/tabular';
import { describeEvent } from '@/lib/vehicles/event-labels';
import { and, count, eq, gte, inArray, lte, max, sum } from 'drizzle-orm';
import { CustomFilter, customColumns, FilterField, isTextFilter, Operator, ReportColumn, summaryColumns } from './report-types';

export const MAX_CUSTOM_ROWS = 10000;

// Conteúdo persistido em reports.content (jsonb)
export interface ReportVehicleSummary {
  vehicle_id: number;
  name: string;
  plate: string;
  trips: number;
  distance_km: number;
  /** null quando não houve viagem no período */
  max_speed: number | null;
  stops: number;
  speed_alerts: number;
  geofence_entries: number;
  geofence_exits: number;
  events: number;
  alerts: number;
}

export interface ReportContent {
  vehicles: ReportVehicleSummary[];
  totals: Pick<ReportVehicleSummary, (typeof TOTALS)[number]>;
  /** Linhas do relatório customizado */
  records?: Row[];
}

const TOTALS = ['trips', 'distance_km', 'stops', 'speed_alerts', 'geofence_entries', 'geofence_exits', 'events', 'alerts'] as const;

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Valida a posse dos veículos e retorna os que pertencem ao usuário.
 */
export async function getOwnedVehicles(userId: string, vehicleIds: number[]) {
  if (vehicleIds.length === 0) return [];
  return db
    .select({ id: vehicles.id, name: vehicles.name, plate: vehicles.plate })
    .from(vehicles)
    .where(and(inArray(vehicles.id, vehicleIds), eq(vehicles.userId, userId)));
}

/**
 * Retorna todos os veículos do usuário.
 */
export async function getAllUserVehicles(userId: string) {
  return db
    .select({ id: vehicles.id, name: vehicles.name, plate: vehicles.plate })
    .from(vehicles)
    .where(eq(vehicles.userId, userId));
}

/**
 * Gera o conteúdo do relatório a partir dos dados reais persistidos
 * (trips, events, alerts) para a janela e veículos informados.
 */
export async function generateReportContent(
  owned: Array<{ id: number; name: string; plate: string }>,
  startDate: Date,
  endDate: Date
): Promise<ReportContent> {
  const summaries: ReportVehicleSummary[] = [];

  for (const vehicle of owned) {
    const [[tripsRow], eventRows, [alertsRow]] = await Promise.all([
      db
        .select({ trips: count(), distance: sum(trips.distance), maxSpeed: max(trips.maxSpeed) })
        .from(trips)
        .where(and(eq(trips.vehicleId, vehicle.id), gte(trips.startTime, startDate), lte(trips.startTime, endDate))),
      db
        .select({ type: events.type, value: count() })
        .from(events)
        .where(and(eq(events.vehicleId, vehicle.id), gte(events.timestamp, startDate), lte(events.timestamp, endDate)))
        .groupBy(events.type),
      db
        .select({ value: count() })
        .from(alerts)
        .where(and(eq(alerts.vehicleId, vehicle.id), gte(alerts.createdAt, startDate), lte(alerts.createdAt, endDate))),
    ]);
    const eventCount = (type: string) => eventRows.find((row) => row.type === type)?.value ?? 0;

    summaries.push({
      vehicle_id: vehicle.id,
      name: vehicle.name,
      plate: vehicle.plate,
      trips: tripsRow.trips,
      distance_km: round(Number(tripsRow.distance ?? 0)),
      max_speed: tripsRow.maxSpeed === null ? null : Number(tripsRow.maxSpeed),
      stops: eventCount('movement_stop'),
      speed_alerts: eventCount('speed_alert'),
      geofence_entries: eventCount('geofence_enter'),
      geofence_exits: eventCount('geofence_exit'),
      events: eventRows.reduce((total, row) => total + row.value, 0),
      alerts: alertsRow.value,
    });
  }

  const totals = Object.fromEntries(
    TOTALS.map((key) => [key, round(summaries.reduce((total, summary) => total + summary[key], 0))])
  ) as ReportContent['totals'];
  return { vehicles: summaries, totals };
}

const COLUMN: Record<FilterField, string> = { speed: 'e.speed', direction: 'e.heading', latitude: 'e.lat', longitude: 'e.lng', address: 'e.address' };
const COMPARISON: Record<Exclude<Operator, 'contains'>, string> = { eq: '=', gt: '>', lt: '<', gte: '>=', lte: '<=' };

/** Registros recebidos no período, com filtros já validados. Devolve null se passarem de MAX_CUSTOM_ROWS. */
export async function listCustomRecords(vehicleIds: number[], startDate: Date, endDate: Date, filters: CustomFilter[]): Promise<Row[] | null> {
  const values: unknown[] = [vehicleIds, startDate.toISOString(), endDate.toISOString(), MAX_CUSTOM_ROWS + 1];
  const conditions = filters.map(({ field, operator, value }) => {
    const placeholder = `$${values.push(value)}::${isTextFilter(field) ? 'text' : 'real'}`;
    return operator === 'contains'
      ? ` AND position(lower(${placeholder}) IN lower(${COLUMN[field]})) > 0`
      : ` AND ${COLUMN[field]} ${COMPARISON[operator]} ${placeholder}`;
  });
  const { rows } = await getDbPool().query(
    `SELECT v.name || ' (' || v.plate || ')' AS vehicle, to_char(e.timestamp, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS timestamp,
            e.type, e.attributes, e.lat AS latitude, e.lng AS longitude, e.speed, e.heading AS direction, e.address
     FROM events e JOIN vehicles v ON v.id = e.vehicle_id
     WHERE e.vehicle_id = ANY($1::int[]) AND e.timestamp BETWEEN $2::timestamp AND $3::timestamp${conditions.join('')}
     ORDER BY e.timestamp, e.id LIMIT $4`,
    values
  );
  if (rows.length > MAX_CUSTOM_ROWS) return null;
  return rows.map(({ type, attributes, ...row }) => ({ ...row, event: describeEvent(type, attributes) }));
}

/** Tabela exportada em todos os formatos. */
export function reportTable(type: string, fields: string[], content: ReportContent): { columns: ReportColumn[]; rows: Row[] } {
  if (content.records) return { columns: customColumns(fields), rows: content.records };
  const rows = content.vehicles.map((summary) => ({ ...summary }) as Row);
  return { columns: summaryColumns(type), rows: [...rows, { ...content.totals, name: 'TOTAL' }] };
}
