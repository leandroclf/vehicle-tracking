"use client";

import React, { useEffect, useState, ChangeEvent } from 'react';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { Settings, useSettings } from '@/lib/settings';
import type { SectionChange } from '@/lib/optimistic-section';
import { useSidebar } from '@/lib/sidebar-context';

const AUTO_SAVE = <p className="text-sm text-gray-500 dark:text-gray-400">As alterações são salvas automaticamente.</p>;

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState('geral');
  const { settings, isLoaded, error, updatePreferences, updateNotifications } = useSettings();
  const { theme: currentTheme, setTheme } = useTheme();
  const { setSidebarCollapsed } = useSidebar();
  // O tema só é conhecido no navegador
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const reportFailure = () => {
    toast.error('Não foi possível salvar a configuração. Tente novamente.');
  };
  const savePreferences = (change: SectionChange<Settings['preferences']>) =>
    updatePreferences(change).catch(reportFailure);
  const saveNotifications = (change: SectionChange<Settings['notifications']>) =>
    updateNotifications(change).catch(reportFailure);
  const saveMap = (changes: Partial<Settings['preferences']['map_settings']>) =>
    savePreferences((current) => ({ map_settings: { ...current.map_settings, ...changes } }));

  const saveSidebar = (collapsed: boolean) =>
    updatePreferences({ sidebar_collapsed: collapsed }).then(() => setSidebarCollapsed(collapsed), reportFailure);

  const handleInputChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { id, type } = e.target;
    const value = type === 'checkbox' ? (e.target as HTMLInputElement).checked
      : type === 'number' || type === 'range' ? Number(e.target.value)
      : e.target.value;
    const [category, setting, subSetting] = id.split('.');

    if (category === 'notifications') void saveNotifications({ [setting]: value });
    else if (setting === 'map_settings') void saveMap({ [subSetting]: value });
    else if (setting === 'sidebar_collapsed') void saveSidebar(value === true);
    else void savePreferences({ [setting]: value });
  };

  const handleMapStyleChange = (style: string) => {
    void saveMap({ style: style as Settings['preferences']['map_settings']['style'] });
  };

  const handleThemeChange = (theme: string) => {
    setTheme(theme);
    void savePreferences({ theme: theme as Settings['preferences']['theme'] });
  };

  if (!isLoaded) {
    return <p className="p-6 text-gray-600 dark:text-gray-300">{error ?? 'Carregando configurações...'}</p>;
  }

  return (
    <div className="container mx-auto p-6">
      <h1 className="text-2xl font-bold mb-6 text-gray-800 dark:text-gray-100">Configurações</h1>
      
      <div className="bg-white dark:bg-gray-800 shadow rounded-lg overflow-hidden">
        <div className="border-b border-gray-200 dark:border-gray-700">
          <nav className="flex">
            <button 
              className={`px-6 py-3 font-medium ${activeTab === 'geral' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-600 dark:text-gray-300'}`}
              onClick={() => setActiveTab('geral')}
            >
              Geral
            </button>
            <button 
              className={`px-6 py-3 font-medium ${activeTab === 'notificacoes' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-600 dark:text-gray-300'}`}
              onClick={() => setActiveTab('notificacoes')}
            >
              Notificações
            </button>
            <button 
              className={`px-6 py-3 font-medium ${activeTab === 'interface' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-600 dark:text-gray-300'}`}
              onClick={() => setActiveTab('interface')}
            >
              Interface
            </button>
            <button 
              className={`px-6 py-3 font-medium ${activeTab === 'mapa' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-600 dark:text-gray-300'}`}
              onClick={() => setActiveTab('mapa')}
            >
              Mapa
            </button>
          </nav>
        </div>
        
        <div className="p-6">
          {activeTab === 'geral' && (
            <div>
              <div className="mb-6">
                <h2 className="text-lg font-semibold mb-4 dark:text-gray-200">Unidades de Medida</h2>
                <div className="space-y-4">
                  <div>
                    <label htmlFor="preferences.distance_unit" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Distância
                    </label>
                    <select 
                      id="preferences.distance_unit"
                      className="w-full border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white rounded-md px-3 py-2"
                      value={settings.preferences.distance_unit || 'km'}
                      onChange={handleInputChange}
                    >
                      <option value="km">Quilômetros (km)</option>
                      <option value="mi">Milhas (mi)</option>
                    </select>
                  </div>
                </div>
              </div>
              
              <div className="mb-6">
                <h2 className="text-lg font-semibold mb-4 dark:text-gray-200">Idioma e Regional</h2>
                <div className="space-y-4">
                  <div>
                    <label htmlFor="preferences.language" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Idioma
                    </label>
                    <select 
                      id="preferences.language"
                      className="w-full border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white rounded-md px-3 py-2"
                      value={settings.preferences.language || 'pt-BR'}
                      onChange={handleInputChange}
                    >
                      <option value="pt-BR">Português (Brasil)</option>
                      <option value="en-US">English (US)</option>
                      <option value="es">Español</option>
                    </select>
                  </div>
                </div>
              </div>
              
              {AUTO_SAVE}
            </div>
          )}
          
          {activeTab === 'notificacoes' && (
            <div>
              <div className="mb-6">
                <h2 className="text-lg font-semibold mb-4 dark:text-gray-200">Configurações de Notificações</h2>
                <div className="space-y-4">
                  <div className="flex items-center space-x-2">
                    <input 
                      type="checkbox" 
                      id="notifications.email_notifications"
                      className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                      checked={settings.notifications.email_notifications}
                      onChange={handleInputChange}
                    />
                    <label htmlFor="notifications.email_notifications" className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Receber notificações por e-mail
                    </label>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <input 
                      type="checkbox" 
                      id="notifications.push_notifications"
                      className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                      checked={settings.notifications.push_notifications}
                      onChange={handleInputChange}
                    />
                    <label htmlFor="notifications.push_notifications" className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Receber notificações no navegador
                    </label>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <input 
                      type="checkbox" 
                      id="notifications.sms_notifications"
                      className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                      checked={settings.notifications.sms_notifications}
                      onChange={handleInputChange}
                    />
                    <label htmlFor="notifications.sms_notifications" className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Receber notificações por SMS
                    </label>
                  </div>
                  
                  <div>
                    <label htmlFor="notifications.time_threshold" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Intervalo mínimo entre notificações (minutos)
                    </label>
                    <input 
                      type="number" 
                      id="notifications.time_threshold"
                      className="w-full border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white rounded-md px-3 py-2"
                      value={settings.notifications.time_threshold}
                      min={1}
                      max={60}
                      onChange={handleInputChange}
                    />
                  </div>
                </div>
              </div>
              
              <div className="mb-6">
                <h2 className="text-lg font-semibold mb-4 dark:text-gray-200">Tipos de Notificações</h2>
                <div className="space-y-3">
                  {['geocerca', 'velocidade', 'bateria', 'ignição', 'movimento'].map(type => (
                    <div key={type} className="flex items-center space-x-2">
                      <input 
                        type="checkbox" 
                        id={`notification_type_${type}`}
                        className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                        checked={settings.notifications.notification_types.includes(type)}
                        onChange={(e) => {
                          const { checked } = e.target;
                          void saveNotifications(({ notification_types: types }) => ({
                            notification_types: checked ? [...types, type] : types.filter((current) => current !== type),
                          }));
                        }}
                      />
                      <label htmlFor={`notification_type_${type}`} className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        {type.charAt(0).toUpperCase() + type.slice(1)}
                      </label>
                    </div>
                  ))}
                </div>
              </div>
              
              {AUTO_SAVE}
            </div>
          )}
          
          {activeTab === 'interface' && (
            <div>
              <div className="mb-6">
                <h2 className="text-lg font-semibold mb-4 dark:text-gray-200">Aparência</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Tema
                    </label>
                    <div className="grid grid-cols-3 gap-3">
                      {['light', 'dark', 'system'].map((theme) => (
                        <div 
                          key={theme}
                          className={`border p-3 rounded-lg cursor-pointer ${
                            mounted && currentTheme === theme ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/30' : 'border-gray-300 dark:border-gray-600'
                          }`}
                          onClick={() => handleThemeChange(theme)}
                        >
                          <div className="flex items-center justify-center h-16 mb-2 bg-white dark:bg-gray-800 rounded">
                            {theme === 'light' && <span className="text-2xl">☀️</span>}
                            {theme === 'dark' && <span className="text-2xl">🌙</span>}
                            {theme === 'system' && <span className="text-2xl">💻</span>}
                          </div>
                          <p className="text-center text-sm font-medium">
                            {theme === 'light' ? 'Claro' : theme === 'dark' ? 'Escuro' : 'Sistema'}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                  
                  <div>
                    <label htmlFor="preferences.sidebar_collapsed" className="flex items-center space-x-2 cursor-pointer">
                      <input 
                        type="checkbox" 
                        id="preferences.sidebar_collapsed"
                        className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                        aria-describedby="sidebar_collapsed_help"
                        checked={settings.preferences.sidebar_collapsed}
                        onChange={handleInputChange}
                      />
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        Menu lateral recolhido
                      </span>
                    </label>
                    <p id="sidebar_collapsed_help" className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                      Ao mudar esta opção, o menu muda na tela larga deste navegador. O botão do menu altera só a exibição
                      local, sem mudar a opção da sua conta. Em outros navegadores, o menu pode estar diferente.
                    </p>
                  </div>
                  
                  <div>
                    <label htmlFor="preferences.dashboard_layout" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Layout do Dashboard
                    </label>
                    <select 
                      id="preferences.dashboard_layout"
                      className="w-full border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white rounded-md px-3 py-2"
                      value={settings.preferences.dashboard_layout}
                      onChange={handleInputChange}
                    >
                      <option value="compact">Compacto</option>
                      <option value="detailed">Detalhado</option>
                      <option value="grid">Grade</option>
                    </select>
                  </div>
                </div>
              </div>
              
              {AUTO_SAVE}
            </div>
          )}
          
          {activeTab === 'mapa' && (
            <div>
              <div className="mb-6">
                <h2 className="text-lg font-semibold mb-4 dark:text-gray-200">Configurações do Mapa</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Estilo do Mapa
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      {['standard', 'satellite', 'terrain', 'night'].map((style) => (
                        <div 
                          key={style}
                          className={`border p-3 rounded-lg cursor-pointer ${
                            settings.preferences.map_settings.style === style ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/30' : 'border-gray-300 dark:border-gray-600'
                          }`}
                          onClick={() => handleMapStyleChange(style)}
                        >
                          <div className="flex items-center justify-center h-24 mb-2 bg-gray-100 dark:bg-gray-700 rounded overflow-hidden">
                            {/* Aqui poderia ter uma miniatura de cada estilo de mapa */}
                            <span className="text-sm font-medium">{style}</span>
                          </div>
                          <p className="text-center text-sm font-medium">
                            {style === 'standard' ? 'Padrão' : 
                             style === 'satellite' ? 'Satélite' : 
                             style === 'terrain' ? 'Terreno' : 'Noturno'}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                  
                  <div>
                    <label htmlFor="preferences.map_settings.default_zoom" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Zoom Padrão
                    </label>
                    <input 
                      type="range" 
                      id="preferences.map_settings.default_zoom"
                      className="w-full"
                      min={1}
                      max={20}
                      value={settings.preferences.map_settings.default_zoom}
                      onChange={handleInputChange}
                    />
                    <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400">
                      <span>Cidade</span>
                      <span>Rua</span>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <input 
                      type="checkbox" 
                      id="preferences.map_settings.show_traffic"
                      className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                      checked={settings.preferences.map_settings.show_traffic}
                      onChange={handleInputChange}
                    />
                    <label htmlFor="preferences.map_settings.show_traffic" className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Mostrar tráfego
                    </label>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <input 
                      type="checkbox" 
                      id="preferences.map_settings.show_weather"
                      className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                      checked={settings.preferences.map_settings.show_weather}
                      onChange={handleInputChange}
                    />
                    <label htmlFor="preferences.map_settings.show_weather" className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Mostrar clima
                    </label>
                  </div>
                </div>
              </div>
              
              {AUTO_SAVE}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
