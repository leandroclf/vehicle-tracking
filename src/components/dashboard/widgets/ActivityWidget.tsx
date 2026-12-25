"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, Clock } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { describeEvent } from '@/lib/vehicles/event-labels';
import DashboardWidget from '../DashboardWidget';

interface ActivityItem {
  id: number;
  type: string;
  timestamp: string;
  vehicleName: string;
  details: Record<string, unknown> | string | null;
}

export default function ActivityWidget() {
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [widgetSize, setWidgetSize] = useState<'small' | 'medium' | 'large' | 'full'>('medium');
  const { token } = useAuth();

  const loadActivities = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    try {
      const response = await fetch('/api/monitoring/events?exclude_positions=true&limit=20', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(`Erro ${response.status}`);
      const data = (await response.json()) as { events: ActivityItem[] };
      setActivities(data.events);
      setFailed(false);
    } catch (error) {
      console.error('Erro ao buscar atividades:', error);
      setFailed(true);
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadActivities();
  }, [loadActivities]);

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('pt-BR', { 
      hour: '2-digit', 
      minute: '2-digit',
      hour12: false 
    });
  };
  
  // Agrupar atividades por data
  const groupedActivities = activities.reduce<Record<string, ActivityItem[]>>((groups, activity) => {
    const date = new Date(activity.timestamp).toLocaleDateString('pt-BR');
    if (!groups[date]) {
      groups[date] = [];
    }
    groups[date].push(activity);
    return groups;
  }, {});
  
  return (
    <DashboardWidget
      title="Atividades Recentes"
      icon={<Activity />}
      size={widgetSize}
      onSizeChange={setWidgetSize}
      isLoading={isLoading}
      onRefresh={loadActivities}
    >
      <div className="space-y-4">
        {activities.length === 0 ? (
          <div className="py-6 text-center text-gray-500 dark:text-gray-400">
            {failed ? 'Não foi possível carregar as atividades' : 'Nenhuma atividade recente encontrada'}
          </div>
        ) : (
          Object.entries(groupedActivities).map(([date, items]) => (
            <div key={date} className="space-y-2">
              <div className="flex items-center">
                <Clock className="w-4 h-4 text-gray-400 mr-2" />
                <h3 className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  {date === new Date().toLocaleDateString('pt-BR') ? 'Hoje' : date}
                </h3>
              </div>
              <div className="border-l border-gray-200 dark:border-gray-700 pl-3 ml-2 space-y-3">
                {items.map(activity => (
                  <div key={activity.id} className="flex text-sm">
                    <div className="flex-shrink-0 mt-0.5 mr-3">
                      <Activity className="w-4 h-4 text-blue-500" />
                    </div>
                    <div className="flex-grow">
                      <p className="font-medium text-gray-900 dark:text-gray-100">
                        {describeEvent(activity.type, typeof activity.details === 'object' ? activity.details : null)}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center text-xs text-gray-500 dark:text-gray-400">
                        <span className="mr-2">{activity.vehicleName}</span>
                        <span>{formatTime(activity.timestamp)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
      
      {activities.length > 0 && (
        <div className="mt-4 pt-3 border-t border-gray-200 dark:border-gray-700 text-center">
          <Link href="/dashboard/alerts" className="text-sm text-blue-600 dark:text-blue-400 hover:underline">
            Ver alertas
          </Link>
        </div>
      )}
    </DashboardWidget>
  );
} 