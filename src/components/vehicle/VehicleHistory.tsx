'use client';

import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { DataTable, DataTableColumn } from '@/components/ui/data-table';
import { useVehicles, Vehicle, VehicleEvent, VehicleTrip } from '@/lib/vehicles-client';

type Place = VehicleEvent['location'];

const formatDate = (value?: string) => (value ? new Date(value).toLocaleString('pt-BR') : '-');
const formatNumber = (value: number | undefined, unit: string, digits = 0) =>
  value === undefined ? '-' : `${value.toLocaleString('pt-BR', { maximumFractionDigits: digits })} ${unit}`;
const formatPlace = (place?: Place) => (place ? place.address || `${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}` : '-');

function formatDuration(seconds?: number): string {
  if (seconds === undefined) return '-';
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

const TRIP_COLUMNS: DataTableColumn<VehicleTrip>[] = [
  { key: 'start_time', title: 'Início', render: (_value, trip) => formatDate(trip.start_time) },
  { key: 'end_time', title: 'Fim', render: (_value, trip) => (trip.end_time ? formatDate(trip.end_time) : 'Em andamento') },
  { key: 'start_location', title: 'Origem', render: (_value, trip) => formatPlace(trip.start_location) },
  { key: 'end_location', title: 'Destino', render: (_value, trip) => formatPlace(trip.end_location) },
  { key: 'distance', title: 'Distância', render: (_value, trip) => formatNumber(trip.distance, 'km', 1) },
  { key: 'duration', title: 'Duração', render: (_value, trip) => formatDuration(trip.duration) },
  { key: 'max_speed', title: 'Velocidade máxima', render: (_value, trip) => formatNumber(trip.max_speed, 'km/h') },
];

const EVENT_COLUMNS: DataTableColumn<VehicleEvent>[] = [
  { key: 'timestamp', title: 'Data/Hora', render: (_value, event) => formatDate(event.timestamp) },
  { key: 'description', title: 'Evento' },
  { key: 'location', title: 'Local', render: (_value, event) => formatPlace(event.location) },
  { key: 'speed', title: 'Velocidade', render: (_value, event) => formatNumber(event.speed, 'km/h') },
];

/** Últimas viagens e eventos recebidos do rastreador do veículo. */
export default function VehicleHistory({ vehicle }: { vehicle: Vehicle }) {
  const { getVehicleEvents, getVehicleTrips } = useVehicles();
  const [history, setHistory] = useState<{ trips: VehicleTrip[]; events: VehicleEvent[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setHistory(null);
    setError(null);
    Promise.all([getVehicleTrips(vehicle.id), getVehicleEvents(vehicle.id)])
      .then(([trips, events]) => { if (active) setHistory({ trips, events }); })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Erro ao carregar histórico');
      });
    return () => { active = false; };
  }, [vehicle.id, getVehicleEvents, getVehicleTrips]);

  return (
    <div className="space-y-6" data-testid="vehicle-history">
      <p className="text-sm text-muted-foreground">
        {[vehicle.name, vehicle.model, vehicle.plate].filter(Boolean).join(' • ')}
        {' • '}
        {vehicle.device_imei ? `IMEI ${vehicle.device_imei}` : 'Sem rastreador vinculado'}
      </p>
      {error ? (
        <Alert variant="danger">{error}</Alert>
      ) : (
        <>
          <section className="space-y-2">
            <h3 className="text-lg font-medium">Últimas viagens</h3>
            <DataTable
              data={history?.trips ?? []} columns={TRIP_COLUMNS} loading={!history} searchable={false} filterable={false} pagination
              emptyMessage="Nenhuma viagem registrada." data-testid="vehicle-trips-table"
            />
          </section>
          <section className="space-y-2">
            <h3 className="text-lg font-medium">Últimos eventos</h3>
            <DataTable
              data={history?.events ?? []} columns={EVENT_COLUMNS} loading={!history} searchable={false} filterable={false} pagination
              emptyMessage="Nenhum evento registrado." data-testid="vehicle-events-table"
            />
          </section>
        </>
      )}
    </div>
  );
}
