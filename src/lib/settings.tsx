'use client';

import { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { useAuth } from '@/lib/auth';
import { OptimisticSection, SectionChange } from '@/lib/optimistic-section';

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
  updateNotifications: (change: SectionChange<Settings['notifications']>) => Promise<void>;
  updatePreferences: (change: SectionChange<Settings['preferences']>) => Promise<void>;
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
  const sections = useRef<{ [K in keyof Settings]: OptimisticSection<Settings[K]> } | null>(null);

  useEffect(() => {
    sections.current = null;
    setIsLoaded(false);
    setError(null);
    if (!isAuthenticated || !token) return;
    let active = true;

    const open = <K extends keyof Settings>(section: K, saved: Settings[K]) =>
      new OptimisticSection<Settings[K]>(
        saved,
        async (next) => {
          const response = await fetch(`/api/settings/${section}`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(next),
          });
          if (!response.ok) throw new Error('Falha ao atualizar configurações');
        },
        (visible) => {
          if (active) setSettings((current) => ({ ...current, [section]: visible }));
        }
      );

    const load = async () => {
      try {
        const [preferences, notifications] = await Promise.all(['preferences', 'notifications'].map(async (section) => {
          const response = await fetch(`/api/settings/${section}`, { headers: { Authorization: `Bearer ${token}` } });
          if (!response.ok) throw new Error('Falha ao buscar configurações');
          return response.json();
        })) as [{ data: { preferences: Settings['preferences'] } }, { settings: { notifications: Settings['notifications'] } }];
        if (!active) return;
        const loaded: Settings = { preferences: preferences.data.preferences, notifications: notifications.settings.notifications };
        sections.current = {
          preferences: open('preferences', loaded.preferences),
          notifications: open('notifications', loaded.notifications),
        };
        setSettings(loaded);
        setIsLoaded(true);
      } catch (error) {
        if (!active) return;
        console.error('Erro ao buscar configurações:', error);
        setError('Erro ao carregar configurações');
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [isAuthenticated, token]);

  const notLoaded = () => Promise.reject(new Error('Configurações ainda não carregadas'));

  const value: SettingsContextType = {
    settings,
    isLoaded,
    error,
    updateNotifications: (change) => sections.current?.notifications.update(change) ?? notLoaded(),
    updatePreferences: (change) => sections.current?.preferences.update(change) ?? notLoaded(),
  };

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};
