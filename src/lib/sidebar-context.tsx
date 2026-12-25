'use client';

import React, { createContext, useContext, useReducer, useState, useEffect, ReactNode } from 'react';
import { initialSidebarState, isCollapsed, sidebarReducer, storeToggle } from './sidebar-preference';
import { getFromStorage, saveToStorage } from './utils';

// Definição da interface do contexto
interface SidebarContextType {
  isSidebarCollapsed: boolean;
  toggleSidebar: () => void;
  /** Define a preferência da tela larga; em tela pequena o menu não muda */
  setSidebarCollapsed: (collapsed: boolean) => void;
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
  const [sidebar, dispatch] = useReducer(sidebarReducer, initialMobile, initialSidebarState);
  const { isMobile } = sidebar;
  const [sidebarLayout, setSidebarLayout] = useState<number[]>([15, 85]);

  // Verificar o tamanho da tela
  useEffect(() => {
    const checkIfMobile = () => dispatch({ type: 'resize', isMobile: window.innerWidth < 768 });

    // Se não foi fornecido initialMobile, detectamos automaticamente
    if (!initialMobile) checkIfMobile();

    window.addEventListener('resize', checkIfMobile);
    
    return () => window.removeEventListener('resize', checkIfMobile);
  }, [initialMobile]);

  // Carregar estado do sidebar do localStorage
  useEffect(() => {
    const savedLayout = getFromStorage<number[]>(SIDEBAR_LAYOUT_KEY, [15, 85]);
    if (savedLayout) {
      setSidebarLayout(savedLayout);
    }
    
    const savedCollapsed = getFromStorage<boolean | null>(SIDEBAR_COLLAPSED_KEY, null);
    if (savedCollapsed !== null) dispatch({ type: 'setWide', collapsed: savedCollapsed });
  }, [isMobile]);

  const setSidebarCollapsed = (collapsed: boolean) => {
    saveToStorage(SIDEBAR_COLLAPSED_KEY, collapsed);
    dispatch({ type: 'setWide', collapsed });
  };

  // Alternar o estado do sidebar
  const toggleSidebar = () => {
    storeToggle(sidebar, (collapsed) => saveToStorage(SIDEBAR_COLLAPSED_KEY, collapsed));
    dispatch({ type: 'toggle' });
  };

  // Atualizar layout do sidebar; em tela pequena, não altera a preferência guardada
  const updateSidebarLayout = (sizes: number[]) => {
    if (isMobile) return;
    const collapsed = sizes[0] < 10;
    setSidebarCollapsed(collapsed);
    if (!collapsed) {
      setSidebarLayout(sizes);
      saveToStorage(SIDEBAR_LAYOUT_KEY, sizes);
    }
  };

  return (
    <SidebarContext.Provider value={{
      isSidebarCollapsed: isCollapsed(sidebar),
      toggleSidebar,
      setSidebarCollapsed,
      sidebarLayout,
      updateSidebarLayout,
      isMobile
    }}>
      {children}
    </SidebarContext.Provider>
  );
} 