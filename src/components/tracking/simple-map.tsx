'use client';

import { useState } from 'react';
import { Car, Clock, Gauge, MapPin, RotateCcw, Truck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { formatLastContact, getLiveStatus, LIVE_STATUS_LABEL, LiveStatus, projectFleet } from '@/lib/tracking/fleet-view';
import { cn } from '@/lib/utils';
import { useVehicles, Vehicle } from '@/lib/vehicles-client';

const STATUS_COLOR: Record<LiveStatus, string> = {
  online: 'bg-green-500',
  idle: 'bg-yellow-500',
  offline: 'bg-red-500',
};

type LocatedVehicle = Vehicle & { last_position: NonNullable<Vehicle['last_position']> };

const hasPosition = (vehicle: Vehicle): vehicle is LocatedVehicle => Boolean(vehicle.last_position);

/** Esquema da posição relativa da frota, sem depender de provedor de mapas. */
export function SimpleMap({ className, height = '500px' }: { className?: string; height?: string }) {
  const { vehicles, loading, error, refreshVehicles } = useVehicles();
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const located = vehicles.filter(hasPosition);
  const markers = projectFleet(located.map((vehicle) => vehicle.last_position));

  return (
    <div className={cn('flex flex-col', className)} style={{ height }}>
      <div className="flex items-center justify-between border-b p-4">
        <p className="text-sm text-gray-500">
          Posição relativa dos veículos, norte para cima. {located.length} de {vehicles.length} com posição conhecida.
        </p>
        <Button variant="outline" size="sm" onClick={() => void refreshVehicles()} disabled={loading}>
          <RotateCcw size={16} className="mr-2" />
          Atualizar
        </Button>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="relative flex-1 overflow-hidden bg-gray-100 dark:bg-gray-900">
          {located.map((vehicle, index) => {
            const status = getLiveStatus(vehicle);
            const Icon = vehicle.type === 'truck' ? Truck : Car;
            return (
              <button
                key={vehicle.id}
                type="button"
                aria-label={`${vehicle.name}: ${LIVE_STATUS_LABEL[status]}`}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${markers[index].x}%`, top: `${markers[index].y}%` }}
                onClick={() => setSelectedId(vehicle.id)}
              >
                <span
                  className={cn(
                    'mx-auto flex h-8 w-8 items-center justify-center rounded-full text-white shadow-lg',
                    STATUS_COLOR[status],
                    selectedId === vehicle.id && 'ring-4 ring-blue-500'
                  )}
                >
                  <Icon size={18} />
                </span>
                <span className="mt-1 block whitespace-nowrap rounded bg-white px-2 py-1 text-xs shadow dark:bg-gray-800">
                  {vehicle.name}
                </span>
              </button>
            );
          })}
          {located.length === 0 && (
            <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-gray-500">
              {error ?? (loading ? 'Carregando veículos...' : 'Nenhum veículo enviou posição ainda.')}
            </p>
          )}
        </div>

        <div className="w-80 overflow-y-auto border-l p-4">
          <h3 className="mb-4 text-lg font-semibold">Veículos ({vehicles.length})</h3>
          <div className="space-y-3">
            {vehicles.map((vehicle) => {
              const status = getLiveStatus(vehicle);
              return (
                <Card
                  key={vehicle.id}
                  className={cn('cursor-pointer hover:shadow-md', selectedId === vehicle.id && 'ring-2 ring-blue-500')}
                  onClick={() => setSelectedId(vehicle.id)}
                >
                  <CardContent className="space-y-1 p-3 text-xs text-gray-600 dark:text-gray-400">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{vehicle.name}</span>
                      <Badge variant={status === 'offline' ? 'secondary' : 'default'}>{LIVE_STATUS_LABEL[status]}</Badge>
                    </div>
                    <p className="flex items-center gap-1"><MapPin size={12} />{vehicle.plate}</p>
                    <p className="flex items-center gap-1">
                      <Gauge size={12} />
                      {vehicle.speed === undefined ? 'Velocidade indisponível' : `${Math.round(vehicle.speed)} km/h`}
                    </p>
                    <p className="flex items-center gap-1"><Clock size={12} />{formatLastContact(vehicle.last_update)}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
