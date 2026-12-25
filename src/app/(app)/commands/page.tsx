'use client';

import { useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { VehicleRemoteControl } from '@/components/vehicle/VehicleRemoteControl';
import { VehicleProvider, useVehicles } from '@/lib/vehicles-client';

function VehicleCommands() {
  const { vehicles, isLoading, error } = useVehicles();
  const [selectedId, setSelectedId] = useState('');
  const selected = vehicles.find((vehicle) => String(vehicle.id) === selectedId) ?? vehicles[0];

  if (error) return <p role="alert" className="text-red-600">Não foi possível carregar os veículos.</p>;
  if (isLoading) return <p>Carregando veículos...</p>;
  if (!selected) return <p>Cadastre um veículo para enviar comandos.</p>;

  return (
    <div className="space-y-6">
      <div>
        <label htmlFor="command-vehicle" className="block mb-2 text-sm font-medium">Veículo</label>
        <select
          id="command-vehicle"
          className="rounded border border-gray-300 bg-white px-3 py-2 text-gray-900"
          value={String(selected.id)}
          onChange={(event) => setSelectedId(event.target.value)}
        >
          {vehicles.map((vehicle) => (
            <option key={vehicle.id} value={String(vehicle.id)}>{vehicle.name} ({vehicle.plate})</option>
          ))}
        </select>
      </div>
      <VehicleRemoteControl
        key={selected.id}
        vehicleId={String(selected.id)}
        vehicleName={selected.name}
        isOnline={selected.connection_status === 'online'}
      />
    </div>
  );
}

export default function CommandsPage() {
  return (
    <ProtectedRoute>
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">Comandos Remotos</h1>
          <p>O comando entra na fila do dispositivo e o status muda quando ele responde.</p>
        </div>
        <VehicleProvider>
          <VehicleCommands />
        </VehicleProvider>
      </div>
    </ProtectedRoute>
  );
}
