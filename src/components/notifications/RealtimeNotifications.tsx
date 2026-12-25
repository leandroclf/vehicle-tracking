'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { Notification } from './NotificationsProvider';

interface RealtimeNotificationsProps {
  /** Última notificação recebida pelo canal de tempo real */
  notification: Notification | null;
  onOpen: (id: string) => void;
}

/** Exibe um aviso quando uma notificação chega com a página aberta. */
export function RealtimeNotifications({ notification, onOpen }: RealtimeNotificationsProps) {
  const router = useRouter();

  useEffect(() => {
    if (!notification) return;
    const show = notification.type === 'alert' ? toast.error : toast.info;
    show(notification.title, {
      id: `notification-${notification.id}`,
      description: notification.message,
      duration: 5000,
      action: {
        label: 'Ver',
        onClick: () => {
          onOpen(notification.id);
          if (notification.link) router.push(notification.link);
        },
      },
    });
  }, [notification]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}

export default RealtimeNotifications;
