interface SidebarTarget {
  /** A escolha foi feita em tela pequena */
  chosenOnMobile: boolean;
  /** Largura atual da tela, lida na hora de aplicar */
  isMobile: { readonly current: boolean };
  show: (collapsed: boolean) => void;
  store: (collapsed: boolean) => void;
}

/**
 * Aplica a opção de menu recolhido depois da gravação, quando a tela pode já ter outra largura.
 * Se a tela encolheu, o menu não muda e a escolha fica guardada para a tela larga.
 * Escolha feita e gravada em tela pequena não altera o menu deste navegador.
 */
export function applyCollapsedPreference(collapsed: boolean, { chosenOnMobile, isMobile, show, store }: SidebarTarget): void {
  if (chosenOnMobile && isMobile.current) return;
  store(collapsed);
  if (!isMobile.current) show(collapsed);
}
