/** Tipos, colunas e campos de relatório que têm dado gravado pelo rastreador. */

export interface ReportColumn {
  key: string;
  label: string;
}

const SUMMARY = {
  trips: 'Viagens',
  distance_km: 'Distância (km)',
  max_speed: 'Velocidade máxima (km/h)',
  stops: 'Paradas',
  speed_alerts: 'Excessos de velocidade',
  geofence_entries: 'Entradas em geocerca',
  geofence_exits: 'Saídas de geocerca',
  alerts: 'Alertas',
} as const;

export type SummaryKey = keyof typeof SUMMARY;

const REPORT_TYPES = {
  movement: { name: 'Movimentação de Veículos', keys: ['trips', 'distance_km', 'max_speed', 'stops', 'alerts'] },
  stops: { name: 'Paradas', keys: ['stops', 'trips'] },
  geofence: { name: 'Violações de Geocerca', keys: ['geofence_entries', 'geofence_exits'] },
  speed: { name: 'Excesso de Velocidade', keys: ['speed_alerts', 'max_speed'] },
  mileage: { name: 'Quilometragem', keys: ['trips', 'distance_km'] },
} as const satisfies Record<string, { name: string; keys: readonly SummaryKey[] }>;

export type ReportTypeId = keyof typeof REPORT_TYPES;

export const REPORT_TYPE_IDS = Object.keys(REPORT_TYPES) as [ReportTypeId, ...ReportTypeId[]];

export function reportTypeName(type: string): string {
  return type === 'custom' ? 'Relatório Customizado' : REPORT_TYPES[type as ReportTypeId]?.name ?? type;
}

const VEHICLE_COLUMNS: ReportColumn[] = [{ key: 'name', label: 'Veículo' }, { key: 'plate', label: 'Placa' }];

/** Relatórios de tipos que não são mais oferecidos mostram todas as colunas. */
export function summaryColumns(type: string): ReportColumn[] {
  const keys: readonly SummaryKey[] = REPORT_TYPES[type as ReportTypeId]?.keys ?? (Object.keys(SUMMARY) as SummaryKey[]);
  return [...VEHICLE_COLUMNS, ...keys.map((key) => ({ key, label: SUMMARY[key] }))];
}

export const CUSTOM_FIELDS = {
  timestamp: 'Data/hora (UTC)',
  event: 'Evento',
  latitude: 'Latitude',
  longitude: 'Longitude',
  speed: 'Velocidade (km/h)',
  direction: 'Direção (graus)',
  address: 'Endereço',
} as const;

export type CustomField = keyof typeof CUSTOM_FIELDS;

export const CUSTOM_FIELD_IDS = Object.keys(CUSTOM_FIELDS) as [CustomField, ...CustomField[]];

export function customColumns(fields: string[]): ReportColumn[] {
  return [
    { key: 'vehicle', label: 'Veículo' },
    ...CUSTOM_FIELD_IDS.filter((field) => fields.includes(field)).map((key) => ({ key, label: CUSTOM_FIELDS[key] })),
  ];
}

export const OPERATORS = {
  eq: 'igual a',
  gt: 'maior que',
  lt: 'menor que',
  gte: 'maior ou igual a',
  lte: 'menor ou igual a',
  contains: 'contém',
} as const;

export type Operator = keyof typeof OPERATORS;

const NUMERIC: Operator[] = ['eq', 'gt', 'lt', 'gte', 'lte'];
const TEXT: Operator[] = ['eq', 'contains'];

/** Campos que aceitam filtro e os operadores de cada um. */
export const FILTERABLE = { speed: NUMERIC, direction: NUMERIC, latitude: NUMERIC, longitude: NUMERIC, address: TEXT } as const;

export type FilterField = keyof typeof FILTERABLE;

export const FILTER_FIELD_IDS = Object.keys(FILTERABLE) as [FilterField, ...FilterField[]];

export const isTextFilter = (field: FilterField) => FILTERABLE[field] === TEXT;

export interface CustomFilter {
  field: FilterField;
  operator: Operator;
  value: string | number;
}

export type ReportFormat = 'pdf' | 'excel' | 'csv';

export const REPORT_FILES: Record<ReportFormat, { extension: string; contentType: string }> = {
  pdf: { extension: 'pdf', contentType: 'application/pdf' },
  excel: { extension: 'xlsx', contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  csv: { extension: 'csv', contentType: 'text/csv; charset=utf-8' },
};
