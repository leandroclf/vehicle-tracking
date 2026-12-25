interface SidebarTarget {
  /** Largura atual da tela, lida na hora de aplicar */
  isMobile: { readonly current: boolean };
  show: (collapsed: boolean) => void;
  store: (collapsed: boolean) => void;
}

/**
 * Aplica a opção de menu recolhido depois da gravação, quando a tela pode já ter outra largura.
 * Em telas pequenas o menu não muda; a escolha fica guardada e vale ao voltar para a tela larga.
 */
export function applyCollapsedPreference(collapsed: boolean, { isMobile, show, store }: SidebarTarget): void {
  store(collapsed);
  if (!isMobile.current) show(collapsed);
}
