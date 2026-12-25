"use client";

import { useEffect } from 'react';
import { useRealtimeContext } from '@/lib/providers/RealtimeProvider';
import { useVehicles } from '@/lib/vehicles-client';

const FALLBACK_INTERVAL_MS = 30000;

/**
 * Mantém a frota atualizada: relê o estado ao conectar, porque mudanças ocorridas
 * durante a queda não são reenviadas, e consulta a API enquanto o canal está fora.
 */
export const RealTimeUpdater = () => {
  const { refreshVehicles } = useVehicles();
  const { isConnected } = useRealtimeContext();

  useEffect(() => {
    if (isConnected) {
      void refreshVehicles();
      return;
    }
    const interval = setInterval(() => void refreshVehicles(), FALLBACK_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [isConnected, refreshVehicles]);

  return null;
};

export default RealTimeUpdater;
