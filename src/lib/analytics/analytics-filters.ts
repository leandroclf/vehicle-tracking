import { periodEnd } from '@/lib/date-range';
import { z } from 'zod';
import type { AnalyticsScope } from './analytics-service';

const instant = z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Data inválida');

const vehicleList = z.array(z.coerce.number().int().positive().max(2147483647)).max(1000).default([]);

/**
 * Filtros do painel (DashboardConfig['filters']). As métricas aplicam período e veículos;
 * motoristas e rotas são aceitos por compatibilidade e devolvidos em `ignoredFilters`.
 */
export const analyticsFiltersSchema = z.object({
  dateRange: z.object({ start: instant.optional(), end: instant.optional() }).optional(),
  vehicles: vehicleList,
  drivers: z.array(z.string()).default([]),
  routes: z.array(z.string()).default([]),
  // Nomes antigos da exportação
  vehicleIds: vehicleList,
  driverIds: z.array(z.string()).default([]),
  regions: z.array(z.string()).default([]),
});

export type AnalyticsFilters = z.infer<typeof analyticsFiltersSchema>;

export function toScope({ dateRange, vehicles, vehicleIds }: AnalyticsFilters): AnalyticsScope {
  return {
    vehicleIds: [...vehicles, ...vehicleIds],
    from: dateRange?.start && new Date(dateRange.start).toISOString(),
    to: dateRange?.end && periodEnd.parse(dateRange.end).toISOString(),
  };
}

export function ignoredFilters(filters: AnalyticsFilters): string[] {
  return (['drivers', 'routes', 'driverIds', 'regions'] as const).filter((name) => filters[name].length > 0);
}

const THRESHOLDS = ['maxSpeed', 'minFuelLevel'] as const;

/** Separa os limites que checkAlerts avalia dos que não têm regra ou vieram zerados. */
export function splitThresholds(thresholds: Record<string, number>) {
  const evaluated = THRESHOLDS.filter((name) => Boolean(thresholds[name]));
  return { evaluated, notEvaluated: Object.keys(thresholds).filter((name) => !evaluated.some((known) => known === name)) };
}

/** Alertas não lidos dos veículos escolhidos, do mais recente ao mais antigo. */
export function pendingAlerts<T extends { vehicleId: number; acknowledged: boolean; timestamp: string }>(alerts: T[], vehicleIds: number[]): T[] {
  return alerts
    .filter((alert) => !alert.acknowledged && (vehicleIds.length === 0 || vehicleIds.includes(alert.vehicleId)))
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
}
