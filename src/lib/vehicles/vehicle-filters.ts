import type { Vehicle } from '@/lib/vehicles-client';

/** Filtros de estado que têm dado real por trás. */
export const STATUS_FILTERS = [
  { id: 'online', label: 'Online', matches: (vehicle: Vehicle) => vehicle.connection_status === 'online' },
  { id: 'offline', label: 'Offline', matches: (vehicle: Vehicle) => vehicle.connection_status !== 'online' },
  { id: 'ignition_on', label: 'Ignição ligada', matches: (vehicle: Vehicle) => vehicle.ignition === true },
  { id: 'moving', label: 'Em movimento', matches: (vehicle: Vehicle) => vehicle.is_moving === true },
] as const;

export type StatusFilter = (typeof STATUS_FILTERS)[number]['id'];

export interface VehicleFilterState {
  statuses: StatusFilter[];
  types: string[];
}

export const NO_FILTERS: VehicleFilterState = { statuses: [], types: [] };

const CONNECTION: StatusFilter[] = ['online', 'offline'];

/** Sem marcação, não restringe. Online e offline são alternativas; os demais estados se somam. */
export function filterVehicles(vehicles: Vehicle[], { statuses, types }: VehicleFilterState, search = ''): Vehicle[] {
  const selected = STATUS_FILTERS.filter(({ id }) => statuses.includes(id));
  const connection = selected.filter(({ id }) => CONNECTION.includes(id));
  const required = selected.filter(({ id }) => !CONNECTION.includes(id));
  const query = search.trim().toLowerCase();

  return vehicles.filter((vehicle) =>
    (connection.length === 0 || connection.some(({ matches }) => matches(vehicle))) &&
    required.every(({ matches }) => matches(vehicle)) &&
    (types.length === 0 || types.includes(vehicle.type ?? '')) &&
    (!query || [vehicle.name, vehicle.plate, vehicle.model].some((text) => text.toLowerCase().includes(query)))
  );
}
