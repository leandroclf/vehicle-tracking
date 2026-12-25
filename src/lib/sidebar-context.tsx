'use client';

import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { applyCollapsedPreference } from './sidebar-preference';
import { getFromStorage, saveToStorage } from './utils';

// Definição da interface do contexto
interface SidebarContextType {
  isSidebarCollapsed: boolean;
  toggleSidebar: () => void;
  /** Aplica a opção de Configurações já gravada, conforme a largura atual da tela */
  setSidebarCollapsed: (collapsed: boolean, chosenOnMobile: boolean) => void;
  sidebarLayout: number[];
  updateSidebarLayout: (sizes: number[]) => void;
  isMobile: boolean;
}

// Criação do contexto com valores padrão
const SidebarContext = createContext<SidebarContextType>({
  isSidebarCollapsed: false,
  toggleSidebar: () => {},
  setSidebarCollapsed: () => {},
  sidebarLayout: [15, 85],
  updateSidebarLayout: () => {},
  isMobile: false
});

// Hook para acessar o contexto
export const useSidebar = () => useContext(SidebarContext);

// Provedor do contexto
interface SidebarProviderProps {
  children: ReactNode;
  initialMobile?: boolean;
}

export const SIDEBAR_LAYOUT_KEY = 'sidebar-layout-sizing';
export const SIDEBAR_COLLAPSED_KEY = 'sidebar-collapsed';

export function SidebarProvider({ children, initialMobile = false }: SidebarProviderProps) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [sidebarLayout, setSidebarLayout] = useState<number[]>([15, 85]);
  const [isMobile, setIsMobile] = useState(initialMobile);
  // Largura atual para quem termina depois de uma espera, sem depender do valor do clique
  const isMobileRef = useRef(initialMobile);

  // Verificar o tamanho da tela
  useEffect(() => {
    const checkIfMobile = () => {
      const isMobileView = window.innerWidth < 768;
      isMobileRef.current = isMobileView;
      setIsMobile(isMobileView);
      
      // Em dispositivos móveis, o sidebar começa colapsado
      if (isMobileView) {
        setIsSidebarCollapsed(true);
      }
    };
    
    // Se não foi fornecido initialMobile, detectamos automaticamente
    if (!initialMobile) {
      checkIfMobile();
    } else {
      // Se fornecido initialMobile como true, iniciamos com sidebar colapsado
      if (initialMobile) {
        setIsSidebarCollapsed(true);
      }
    }
    
    window.addEventListener('resize', checkIfMobile);
    
    return () => window.removeEventListener('resize', checkIfMobile);
  }, [initialMobile]);

  // Carregar estado do sidebar do localStorage
  useEffect(() => {
    const savedLayout = getFromStorage<number[]>(SIDEBAR_LAYOUT_KEY, [15, 85]);
    if (savedLayout) {
      setSidebarLayout(savedLayout);
    }
    
    const savedCollapsedState = getFromStorage<boolean>(SIDEBAR_COLLAPSED_KEY, false);
    if (!isMobile) {
      setIsSidebarCollapsed(savedCollapsedState);
    }
  }, [isMobile]);

  // Alternar o estado do sidebar
  const toggleSidebar = () => {
    const newState = !isSidebarCollapsed;
    setIsSidebarCollapsed(newState);
    saveToStorage(SIDEBAR_COLLAPSED_KEY, newState);
  };

  // Atualizar layout do sidebar
  const updateSidebarLayout = (sizes: number[]) => {
    if (sizes[0] < 10) {
      setIsSidebarCollapsed(true);
      saveToStorage(SIDEBAR_COLLAPSED_KEY, true);
    } else {
      setIsSidebarCollapsed(false);
      saveToStorage(SIDEBAR_COLLAPSED_KEY, false);
      setSidebarLayout(sizes);
      saveToStorage(SIDEBAR_LAYOUT_KEY, sizes);
    }
  };

  return (
    <SidebarContext.Provider value={{
      isSidebarCollapsed,
      toggleSidebar,
      setSidebarCollapsed: (collapsed, chosenOnMobile) => applyCollapsedPreference(collapsed, {
        chosenOnMobile,
        isMobile: isMobileRef,
        show: setIsSidebarCollapsed,
        store: (value) => saveToStorage(SIDEBAR_COLLAPSED_KEY, value),
      }),
      sidebarLayout,
      updateSidebarLayout,
      isMobile
    }}>
      {children}
    </SidebarContext.Provider>
  );
} 