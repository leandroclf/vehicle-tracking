export interface SidebarState {
  isMobile: boolean;
  /** Preferência da tela larga, guardada no navegador */
  wideCollapsed: boolean;
  /** Apresentação em tela pequena, nunca guardada */
  mobileCollapsed: boolean;
}

export type SidebarAction =
  | { type: 'resize'; isMobile: boolean }
  | { type: 'setWide'; collapsed: boolean }
  | { type: 'toggle' };

export const initialSidebarState = (isMobile: boolean): SidebarState => ({
  isMobile,
  wideCollapsed: false,
  mobileCollapsed: true,
});

export function sidebarReducer(state: SidebarState, action: SidebarAction): SidebarState {
  switch (action.type) {
    case 'resize':
      // Em telas pequenas o menu começa recolhido
      return { ...state, isMobile: action.isMobile, mobileCollapsed: action.isMobile || state.mobileCollapsed };
    case 'setWide':
      return { ...state, wideCollapsed: action.collapsed };
    case 'toggle':
      return state.isMobile
        ? { ...state, mobileCollapsed: !state.mobileCollapsed }
        : { ...state, wideCollapsed: !state.wideCollapsed };
  }
}

export const isCollapsed = (state: SidebarState): boolean =>
  state.isMobile ? state.mobileCollapsed : state.wideCollapsed;

/** Guarda o resultado do botão do menu, que só altera a preferência em tela larga. */
export function storeToggle(state: SidebarState, store: (collapsed: boolean) => void): void {
  if (!state.isMobile) store(!state.wideCollapsed);
}
