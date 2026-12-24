'use client';

import React from 'react';
import { useVehicles } from '@/lib/vehicles-client';
import { Truck } from 'lucide-react';

/**
 * Componente leve para exibir uma prévia do mapa sem carregar o iframe completo
 * Evita a duplicação do cabeçalho e outros elementos da UI
 */
export default function MapPreview() {
  const { vehicles } = useVehicles();
  const vehiclesInMovement = vehicles.filter((vehicle) => (vehicle.speed ?? 0) > 0).length;

  // Posição relativa entre os veículos exibidos, enquadrada pela área que eles ocupam
  const located = vehicles.filter((vehicle) => vehicle.last_position).slice(0, 20);
  const lats = located.map((vehicle) => vehicle.last_position!.lat);
  const lngs = located.map((vehicle) => vehicle.last_position!.lng);
  const share = (value: number, all: number[]) => {
    const min = Math.min(...all);
    const range = Math.max(...all) - min;
    return range === 0 ? 0.5 : (value - min) / range;
  };

  return (
    <div className="w-full h-full bg-blue-100 dark:bg-blue-900/20 rounded-lg flex flex-col relative overflow-hidden">
      {/* Mapa estilizado minimalista */}
      <div className="w-full h-full bg-[#e8f0f8] dark:bg-[#0a2040] relative p-4">
        {/* Grade de fundo */}
        <div className="absolute inset-0">
          {/* Linhas horizontais */}
          <div className="w-full h-px bg-blue-200 dark:bg-blue-700/30 absolute top-1/4"></div>
          <div className="w-full h-px bg-blue-200 dark:bg-blue-700/30 absolute top-2/4"></div>
          <div className="w-full h-px bg-blue-200 dark:bg-blue-700/30 absolute top-3/4"></div>
          
          {/* Linhas verticais */}
          <div className="h-full w-px bg-blue-200 dark:bg-blue-700/30 absolute left-1/4"></div>
          <div className="h-full w-px bg-blue-200 dark:bg-blue-700/30 absolute left-2/4"></div>
          <div className="h-full w-px bg-blue-200 dark:bg-blue-700/30 absolute left-3/4"></div>
        </div>
        
        {located.length === 0 && (
          <p className="relative text-center text-sm text-gray-600 dark:text-gray-300">Nenhum veículo com posição registrada</p>
        )}
        {located.map((vehicle) => (
          <div 
            key={vehicle.id}
            className="absolute transform -translate-x-1/2 -translate-y-1/2"
            style={{ 
              left: `${15 + share(vehicle.last_position!.lng, lngs) * 70}%`, 
              top: `${75 - share(vehicle.last_position!.lat, lats) * 60}%`,
              zIndex: 2
            }}
          >
            <div className={`flex flex-col items-center ${(vehicle.speed ?? 0) > 0 ? 'text-green-600 dark:text-green-400' : 'text-gray-500 dark:text-gray-400'}`}>
              <Truck className="h-6 w-6" />
              <span className="text-xs font-semibold mt-1 bg-white dark:bg-gray-800 px-2 py-0.5 rounded shadow-sm">
                {vehicle.plate}
              </span>
            </div>
          </div>
        ))}
        
      </div>
      
      {/* Informações do rodapé */}
      <div className="absolute bottom-2 left-2 right-2 bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm rounded-md px-3 py-1.5 text-xs z-10">
        <div className="flex justify-between">
          <span>
            <span className="font-medium">{vehicles.length}</span> veículos monitorados
          </span>
          <span>
            <span className="font-medium text-green-600 dark:text-green-400">{vehiclesInMovement}</span> em movimento
          </span>
        </div>
      </div>
    </div>
  );
}