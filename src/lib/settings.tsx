'use client';

import { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { useAuth } from '@/lib/auth';

// Definição do tipo de configurações
export interface Settings {
  notifications: {
    email_notifications: boolean;
    push_notifications: boolean;
    sms_notifications: boolean;
    notification_types: string[];
    time_threshold: number;
  };
  preferences: {
    theme: 'light' | 'dark' | 'system';
    sidebar_collapsed: boolean;
    dashboard_layout: 'compact' | 'detailed' | 'grid';
    favorite_vehicles: string[];
    default_page: 'dashboard' | 'map' | 'vehicles' | 'reports';
    distance_unit?: 'km' | 'mi';
    language?: 'pt-BR' | 'en-US' | 'es';
    map_settings: {
      default_zoom: number;
      show_traffic: boolean;
      show_weather: boolean;
      style: 'standard' | 'satellite' | 'terrain' | 'night';
    };
  };
}

// Definição do contexto de configurações
interface SettingsContextType {
  settings: Settings;
  /** Falso até as configurações gravadas chegarem; antes disso, salvar apagaria o que existe */
  isLoaded: boolean;
  error: string | null;
  updateNotifications: (changes: Partial<Settings['notifications']>) => Promise<void>;
  updatePreferences: (changes: Partial<Settings['preferences']>) => Promise<void>;
}

// Configurações padrão
const defaultSettings: Settings = {
  notifications: {
    email_notifications: true,
    push_notifications: true,
    sms_notifications: false,
    notification_types: ['geocerca', 'velocidade', 'bateria'],
    time_threshold: 15
  },
  preferences: {
    theme: 'system',
    sidebar_collapsed: false,
    dashboard_layout: 'detailed',
    favorite_vehicles: [],
    default_page: 'dashboard',
    distance_unit: 'km',
    language: 'pt-BR',
    map_settings: {
      default_zoom: 13,
      show_traffic: true,
      show_weather: false,
      style: 'standard'
    }
  }
};

// Criação do contexto
const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

// Hook personalizado para usar o contexto
export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettings deve ser usado dentro de um SettingsProvider');
  }
  return context;
};

// Provedor de configurações
export const SettingsProvider = ({ children }: { children: ReactNode }) => {
  const { token, isAuthenticated } = useAuth();
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(settings);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const apply = useCallback((next: Settings) => {
    latest.current = next;
    setSettings(next);
  }, []);

  const fetchSettings = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      const [preferences, notifications] = await Promise.all(['preferences', 'notifications'].map(async (section) => {
        const response = await fetch(`/api/settings/${section}`, { headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok) throw new Error('Falha ao buscar configurações');
        return response.json();
      })) as [{ data: { preferences: Settings['preferences'] } }, { settings: { notifications: Settings['notifications'] } }];
      apply({ preferences: preferences.data.preferences, notifications: notifications.settings.notifications });
      setIsLoaded(true);
    } catch (error) {
      console.error('Erro ao buscar configurações:', error);
      setError('Erro ao carregar configurações');
    }
  }, [token, apply]);

  useEffect(() => {
    setIsLoaded(false);
    if (isAuthenticated) void fetchSettings();
  }, [isAuthenticated, fetchSettings]);

  /** Mostra a mudança na hora e grava em ordem, sempre com o estado mais recente. */
  const update = <K extends keyof Settings>(section: K, changes: Partial<Settings[K]>): Promise<void> => {
    if (!token || !isLoaded) return Promise.reject(new Error('Configurações ainda não carregadas'));
    apply({ ...latest.current, [section]: { ...latest.current[section], ...changes } });

    const save = queue.current.then(async () => {
      const response = await fetch(`/api/settings/${section}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(latest.current[section]),
      });
      if (!response.ok) {
        await fetchSettings(); // volta a mostrar o que está gravado
        throw new Error('Falha ao atualizar configurações');
      }
    });
    queue.current = save.catch(() => undefined);
    return save;
  };

  const value: SettingsContextType = {
    settings,
    isLoaded,
    error,
    updateNotifications: (changes) => update('notifications', changes),
    updatePreferences: (changes) => update('preferences', changes),
  };

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};
