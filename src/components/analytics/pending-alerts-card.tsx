'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useAlerts } from '@/lib/alerts';
import { pendingAlerts } from '@/lib/analytics/analytics-filters';

const VISIBLE = 5;
const SEVERITY = { critical: 'Crítico', warning: 'Aviso', info: 'Informativo' } as const;

/** Alertas recentes ainda não lidos, dos veículos escolhidos no filtro. */
export function PendingAlertsCard({ vehicleIds }: { vehicleIds: number[] }) {
  const { alerts, isLoading, error, acknowledgeAlert } = useAlerts();
  const pending = pendingAlerts(alerts, vehicleIds);

  const markAsRead = async (id: number) => {
    if (!(await acknowledgeAlert(id))) toast.error('Não foi possível marcar o alerta como lido. Tente novamente.');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <AlertTriangle className="h-5 w-5 text-orange-600" />
          <span>Alertas não lidos</span>
          {!isLoading && !error && <Badge variant="secondary">{pending.length}</Badge>}
        </CardTitle>
        <CardDescription>Entre os 100 alertas mais recentes da frota</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        ) : pending.length === 0 ? (
          <p className="text-sm text-muted-foreground">{isLoading ? 'Carregando alertas...' : 'Nenhum alerta não lido.'}</p>
        ) : (
          pending.slice(0, VISIBLE).map((alert) => (
            <div key={alert.id} className="border-b pb-3 last:border-0 dark:border-gray-700">
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-medium">{alert.message}</span>
                <Badge variant="outline">{SEVERITY[alert.severity]}</Badge>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {alert.vehicleName} · {new Date(alert.timestamp).toLocaleString('pt-BR')}
                </span>
                <Button variant="ghost" size="sm" onClick={() => void markAsRead(alert.id)}>
                  Marcar como lido
                </Button>
              </div>
            </div>
          ))
        )}
        <Link href="/dashboard/alerts" className="text-sm text-blue-600 hover:underline dark:text-blue-400">
          Ver todos os alertas
        </Link>
      </CardContent>
    </Card>
  );
}
