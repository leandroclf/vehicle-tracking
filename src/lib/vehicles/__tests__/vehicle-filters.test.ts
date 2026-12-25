import type { Vehicle } from '@/lib/vehicles-client';
import { filterVehicles, NO_FILTERS, StatusFilter } from '../vehicle-filters';

const vehicle = (id: number, fields: Partial<Vehicle>) => ({ id, name: `V${id}`, plate: `AAA000${id}`, model: 'Fiat', type: 'car', ...fields }) as Vehicle;
const fleet = [
  vehicle(1, { connection_status: 'online', ignition: true, is_moving: true }),
  vehicle(2, { connection_status: 'online', ignition: true, is_moving: false, type: 'truck' }),
  vehicle(3, { connection_status: undefined, name: 'Reserva' }),
];
const ids = (statuses: StatusFilter[], types: string[] = [], search = '') => filterVehicles(fleet, { statuses, types }, search).map(({ id }) => id);

describe('filterVehicles', () => {
  it('não restringe sem filtros', () => {
    expect(filterVehicles(fleet, NO_FILTERS)).toHaveLength(3);
  });

  it('combina conexão como alternativa e os demais estados como exigência', () => {
    expect(ids(['online'])).toEqual([1, 2]);
    expect(ids(['offline'])).toEqual([3]);
    expect(ids(['online', 'offline'])).toEqual([1, 2, 3]);
    expect(ids(['online', 'offline', 'ignition_on', 'moving'])).toEqual([1]);
  });

  it('filtra pelo tipo gravado e pelo texto', () => {
    expect(ids([], ['truck'])).toEqual([2]);
    expect(ids([], [], ' reserva ')).toEqual([3]);
    expect(ids([], ['bus'])).toEqual([]);
  });
});
