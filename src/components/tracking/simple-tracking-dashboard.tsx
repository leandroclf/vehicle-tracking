/**
 * Dashboard de Rastreamento Simples - LF Soluções Gestão de Frotas
 * 
 * Este componente fornece uma interface simples para monitoramento
 * de veículos sem dependências complexas.
 */

'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Car, MapPin, Navigation, Clock, Gauge, CheckCircle, XCircle, Truck, RefreshCw } from 'lucide-react';
import { formatLastContact, getLiveStatus, LIVE_STATUS_LABEL } from '@/lib/tracking/fleet-view';
import { cn } from '@/lib/utils';
import { useVehicles, Vehicle } from '@/lib/vehicles-client';

interface TrackingDashboardProps {
  className?: string;
}

/**
 * Componente principal do dashboard de rastreamento
 */
export function TrackingDashboard({ className }: TrackingDashboardProps) {
  const { vehicles, loading, refreshVehicles } = useVehicles();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === selectedId) ?? null;

  const getVehicleIcon = (vehicle: Vehicle) => {
    if (vehicle.type === 'truck') {
      return <Truck size={16} />;
    }
    return <Car size={16} />;
  };

  const getStatusBadge = (vehicle: Vehicle) => {
    const status = getLiveStatus(vehicle);
    return <Badge variant={status === 'offline' ? 'secondary' : 'default'}>{LIVE_STATUS_LABEL[status]}</Badge>;
  };

  // Calcular estatísticas
  const stats = {
    total: vehicles.length,
    online: vehicles.filter(v => v.connection_status === 'online').length,
    moving: vehicles.filter(v => v.connection_status === 'online' && v.is_moving).length,
    offline: vehicles.filter(v => v.connection_status !== 'online').length
  };

  return (
    <div className={cn("space-y-6", className)}>
      {/* Estatísticas Gerais */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Total</p>
                <p className="text-2xl font-bold">{stats.total}</p>
              </div>
              <Car className="h-8 w-8 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Online</p>
                <p className="text-2xl font-bold text-green-600">{stats.online}</p>
              </div>
              <CheckCircle className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Em Movimento</p>
                <p className="text-2xl font-bold text-blue-600">{stats.moving}</p>
              </div>
              <Navigation className="h-8 w-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Offline</p>
                <p className="text-2xl font-bold text-red-600">{stats.offline}</p>
              </div>
              <XCircle className="h-8 w-8 text-red-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Controles */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Controle de Rastreamento</CardTitle>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => void refreshVehicles()} disabled={loading}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Atualizar
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Conteúdo Principal */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Lista de Veículos */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Veículos ({vehicles.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[500px]">
              <div className="space-y-3">
                {vehicles.map((vehicle) => (
                  <Card
                    key={vehicle.id}
                    className={cn(
                      "cursor-pointer transition-all hover:shadow-md",
                      selectedVehicle?.id === vehicle.id && "ring-2 ring-blue-500"
                    )}
                    onClick={() => setSelectedId(vehicle.id)}
                  >
                    <CardContent className="p-3">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center space-x-2">
                          {getVehicleIcon(vehicle)}
                          <span className="font-medium text-sm">{vehicle.name}</span>
                        </div>
                        {getStatusBadge(vehicle)}
                      </div>
                      
                      <div className="text-xs text-gray-600 dark:text-gray-400 space-y-1">
                        <div className="flex items-center space-x-1">
                          <MapPin size={12} />
                          <span>{vehicle.plate}</span>
                        </div>
                        
                        <div className="flex items-center space-x-1">
                          <Gauge size={12} />
                          <span>{vehicle.speed === undefined ? 'Velocidade indisponível' : `${Math.round(vehicle.speed)} km/h`}</span>
                        </div>
                        
                        <div className="flex items-center space-x-1">
                          <Clock size={12} />
                          <span>{formatLastContact(vehicle.last_update)}</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Detalhes do Veículo */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>
              {selectedVehicle ? `Detalhes - ${selectedVehicle.name}` : 'Selecione um veículo'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {selectedVehicle ? (
              <div className="space-y-6">
                {/* Informações Básicas */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Placa</p>
                    <p className="text-lg">{selectedVehicle.plate}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Tipo</p>
                    <p className="text-lg capitalize">{selectedVehicle.type ?? 'Não informado'}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Status</p>
                    <div>{getStatusBadge(selectedVehicle)}</div>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Movimento</p>
                    <p className="text-lg">{selectedVehicle.is_moving ? 'Em movimento' : 'Parado'}</p>
                  </div>
                </div>

                {/* Localização */}
                <div>
                  <h3 className="text-lg font-semibold mb-3">Localização</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Latitude</p>
                      <p className="text-lg">{selectedVehicle.last_position?.lat.toFixed(6) ?? 'Indisponível'}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Longitude</p>
                      <p className="text-lg">{selectedVehicle.last_position?.lng.toFixed(6) ?? 'Indisponível'}</p>
                    </div>
                  </div>
                  {selectedVehicle.last_position?.address && (
                    <div className="mt-3">
                      <p className="text-sm font-medium text-muted-foreground">Endereço</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        {selectedVehicle.last_position.address}
                      </p>
                    </div>
                  )}
                </div>

                {/* Dados do Veículo */}
                <div>
                  <h3 className="text-lg font-semibold mb-3">Dados do Veículo</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Velocidade</p>
                      <p className="text-lg">{selectedVehicle.speed === undefined ? 'Indisponível' : `${Math.round(selectedVehicle.speed)} km/h`}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Direção</p>
                      <p className="text-lg">{selectedVehicle.heading === undefined ? 'Indisponível' : `${Math.round(selectedVehicle.heading)}°`}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Ignição</p>
                      <p className="text-lg">{selectedVehicle.ignition === undefined ? 'Indisponível' : selectedVehicle.ignition ? 'Ligada' : 'Desligada'}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Bateria</p>
                      <p className="text-lg">{selectedVehicle.battery_level === undefined ? 'Indisponível' : `${Math.round(selectedVehicle.battery_level)}%`}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Satélites</p>
                      <p className="text-lg">{selectedVehicle.satellites ?? 'Indisponível'}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Última atualização</p>
                      <p className="text-lg">{formatLastContact(selectedVehicle.last_update)}</p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-12">
                <Car className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">
                  Selecione um veículo da lista para ver os detalhes
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
