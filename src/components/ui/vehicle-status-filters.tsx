'use client';

import { Checkbox } from '@/components/ui/Checkbox';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import type { Vehicle } from '@/lib/vehicles-client';
import { NO_FILTERS, STATUS_FILTERS, VehicleFilterState } from '@/lib/vehicles/vehicle-filters';
import { VEHICLE_TYPE_LABELS, VEHICLE_TYPES } from '@/lib/vehicles/vehicle-schema';

interface VehicleStatusFiltersProps {
  vehicles: Vehicle[];
  value: VehicleFilterState;
  onChange: (value: VehicleFilterState) => void;
}

const toggle = <T,>(items: T[], item: T): T[] => (items.includes(item) ? items.filter((current) => current !== item) : [...items, item]);

function Option({ id, label, count, checked, onToggle }: { id: string; label: string; count: number; checked: boolean; onToggle: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center space-x-3">
        <Checkbox id={id} checked={checked} onCheckedChange={onToggle} data-testid={id} />
        <Label htmlFor={id} className="cursor-pointer">{label}</Label>
      </div>
      <Badge variant="secondary" className="text-xs">{count}</Badge>
    </div>
  );
}

/** Filtros da lista de veículos, com a contagem da frota carregada. */
export default function VehicleStatusFilters({ vehicles, value, onChange }: VehicleStatusFiltersProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-3" role="group" aria-label="Filtros de status">
        <h3 className="text-lg font-medium">Status</h3>
        {STATUS_FILTERS.map(({ id, label, matches }) => (
          <Option
            key={id}
            id={`filter-status-${id}`}
            label={label}
            count={vehicles.filter(matches).length}
            checked={value.statuses.includes(id)}
            onToggle={() => onChange({ ...value, statuses: toggle(value.statuses, id) })}
          />
        ))}
      </div>

      <div className="space-y-3" role="group" aria-label="Filtros de tipo de veículo">
        <h3 className="text-lg font-medium">Tipo</h3>
        {VEHICLE_TYPES.map((type) => (
          <Option
            key={type}
            id={`filter-type-${type}`}
            label={VEHICLE_TYPE_LABELS[type]}
            count={vehicles.filter((vehicle) => vehicle.type === type).length}
            checked={value.types.includes(type)}
            onToggle={() => onChange({ ...value, types: toggle(value.types, type) })}
          />
        ))}
      </div>

      <Button variant="outline" onClick={() => onChange(NO_FILTERS)}>Limpar filtros</Button>
    </div>
  );
}
