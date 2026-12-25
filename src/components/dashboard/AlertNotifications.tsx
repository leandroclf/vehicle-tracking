'use client';

import { useAlerts } from '@/lib/alerts';
import { useNotifications } from '@/components/notifications/NotificationsProvider';
import { Card } from '@/components/ui/Card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/Tabs';

interface AlertNotificationsProps {
  vehicleName?: string;
  vehiclePlate?: string;
}

function Entry({ text, timestamp }: { text: string; timestamp: string }) {
  return (
    <Card className="p-4 shadow-sm">
      <p className="font-medium">{text}</p>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{new Date(timestamp).toLocaleString('pt-BR')}</p>
    </Card>
  );
}

/** Alertas e notificações do usuário; com placa informada, os alertas são os daquele veículo. */
export default function AlertNotifications({ vehicleName, vehiclePlate }: AlertNotificationsProps) {
  const { alerts, error } = useAlerts();
  const { notifications } = useNotifications();
  const visibleAlerts = vehiclePlate ? alerts.filter((alert) => alert.vehiclePlate === vehiclePlate) : alerts;

  return (
    <div className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 rounded-lg shadow-md w-full max-w-md">
      <div className="p-4 border-b">
        <h2 className="text-xl font-semibold">Alertas e Notificações</h2>
        {vehiclePlate && <p className="mt-1 text-sm">{[vehicleName, vehiclePlate].filter(Boolean).join(' • ')}</p>}
      </div>
      <Tabs defaultValue="alertas">
        <TabsList className="w-full grid grid-cols-2">
          <TabsTrigger value="alertas">Alertas</TabsTrigger>
          <TabsTrigger value="notificacoes">Notificações</TabsTrigger>
        </TabsList>
        <div className="p-2 max-h-[60vh] overflow-y-auto">
          <TabsContent value="alertas" className="mt-0 space-y-2">
            {visibleAlerts.length === 0 && <p className="text-center py-6 text-gray-500 dark:text-gray-400">{error ?? 'Nenhum alerta disponível'}</p>}
            {visibleAlerts.map((alert) => (
              <Entry key={alert.id} text={[alert.vehicleName, alert.message].filter(Boolean).join(': ')} timestamp={alert.timestamp} />
            ))}
          </TabsContent>
          <TabsContent value="notificacoes" className="mt-0 space-y-2">
            {notifications.length === 0 && <p className="text-center py-6 text-gray-500 dark:text-gray-400">Nenhuma notificação disponível</p>}
            {notifications.map((notification) => (
              <Entry key={notification.id} text={notification.title} timestamp={notification.timestamp} />
            ))}
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
