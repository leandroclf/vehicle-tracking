'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback, useRef } from 'react';
import { useAuth } from '@/lib/auth';
import { RealtimeConnectionManager } from '@/lib/realtime-connection-manager';
import RealtimeNotifications from './RealtimeNotifications';

// Tipos para as notificações
export type NotificationType = 'alert' | 'warning' | 'vehicle' | 'geofence' | 'system' | 'info';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  link?: string;
  data?: Record<string, any>;
}

interface NotificationsContextType {
  notifications: Notification[];
  unreadCount: number;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  addNotification: (notification: Omit<Notification, 'id' | 'timestamp' | 'read'>) => void;
}

const NotificationsContext = createContext<NotificationsContextType | undefined>(undefined);

export const useNotifications = () => {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error('useNotifications deve ser usado dentro de um NotificationsProvider');
  }
  return context;
};

interface NotificationsProviderProps {
  children: ReactNode;
}

export const NotificationsProvider: React.FC<NotificationsProviderProps> = ({ children }) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [latest, setLatest] = useState<Notification | null>(null);
  const { user, token } = useAuth();
  const userIdRef = useRef<string | null>(null);
  
  // Atualizar ref quando o user mudar
  useEffect(() => {
    userIdRef.current = user?.id || null;
  }, [user?.id]);

  // Calcular o número de notificações não lidas
  const unreadCount = notifications.filter(n => !n.read).length;

  const userId = user?.id;

  const fetchNotifications = useCallback(async () => {
    try {
      const response = await fetch('/api/notifications', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error(`Erro ${response.status}`);
      setNotifications((await response.json()) as Notification[]);
    } catch (error) {
      console.error('Erro ao buscar notificações:', error);
    }
  }, [token]);

  useEffect(() => {
    if (!userId) {
      setNotifications([]);
      setLatest(null);
      return;
    }
    void fetchNotifications();

    let connectedBefore = false;
    const manager = new RealtimeConnectionManager(process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001', {
      onConnectionStateChange: (state) => {
        if (state !== 'CONNECTED') return;
        // Ao reconectar, busca o que chegou durante a queda.
        if (connectedBefore) void fetchNotifications();
        connectedBefore = true;
      },
    });
    void manager.subscribe({
      entity: 'notifications',
      event: 'INSERT',
      callback: ({ data, timestamp }) => {
        const notification: Notification = {
          id: String(data.id),
          type: data.type,
          title: data.title,
          message: data.message ?? '',
          link: data.link,
          timestamp: timestamp ?? new Date().toISOString(),
          read: false,
        };
        setNotifications(prev => [notification, ...prev.filter(n => n.id !== notification.id)]);
        setLatest(notification);
      },
    });
    manager.connect();
    return () => manager.cleanup();
  }, [userId, fetchNotifications]);

  // Marcar uma notificação como lida
  const markAsRead = useCallback(async (id: string) => {
    try {
      if (!userIdRef.current) return;
      
      const response = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ id, read: true }),
      });

      if (!response.ok) {
        throw new Error(`Erro ao marcar como lida: ${response.statusText}`);
      }

      // Atualizar estado local
      setNotifications(prev => 
        prev.map(n => n.id === id ? { ...n, read: true } : n)
      );
    } catch (error) {
      console.error('Erro ao marcar notificação como lida:', error);
    }
  }, [token]);

  // Marcar todas as notificações como lidas
  const markAllAsRead = useCallback(async () => {
    try {
      if (!userIdRef.current) return;

      const authHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      // Marcar todas as notificações como lidas (PATCH sem ids = todas)
      const notificationsResponse = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ read: true }),
      });

      if (!notificationsResponse.ok) {
        throw new Error('Erro ao marcar todas como lidas');
      }

      // Atualizar estado local
      setNotifications(prev => 
        prev.map(n => ({ ...n, read: true }))
      );
    } catch (error) {
      console.error('Erro ao marcar todas notificações como lidas:', error);
    }
  }, [token]);

  // Adicionar uma nova notificação manualmente
  const addNotification = useCallback((notification: Omit<Notification, 'id' | 'timestamp' | 'read'>) => {
    const newNotification: Notification = {
      ...notification,
      id: `manual-${Date.now()}`,
      timestamp: new Date().toISOString(),
      read: false
    };

    setNotifications(prev => [newNotification, ...prev]);
  }, []);

  return (
    <NotificationsContext.Provider
      value={{
        notifications,
        unreadCount,
        markAsRead,
        markAllAsRead,
        addNotification
      }}
    >
      {children}
      <RealtimeNotifications notification={latest} onOpen={markAsRead} />
    </NotificationsContext.Provider>
  );
};

export default NotificationsProvider;