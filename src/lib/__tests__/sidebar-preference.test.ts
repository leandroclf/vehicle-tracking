import { initialSidebarState, isCollapsed, sidebarReducer, storeToggle, SidebarAction } from '../sidebar-preference';

/** Navegador fictício: reproduz a ordem das chamadas do SidebarProvider sem React. */
function browser(options: { mobile: boolean; stored?: boolean }) {
  let state = initialSidebarState(false);
  let { stored } = options;
  const send = (action: SidebarAction) => { state = sidebarReducer(state, action); };
  const load = () => { if (stored !== undefined) send({ type: 'setWide', collapsed: stored }); };
  const store = (collapsed: boolean) => { stored = collapsed; };

  // Montagem: a largura é detectada antes de ler o valor guardado
  send({ type: 'resize', isMobile: options.mobile });
  load();

  return {
    get collapsed() { return isCollapsed(state); },
    get stored() { return stored; },
    resize(mobile: boolean) {
      const changed = state.isMobile !== mobile;
      send({ type: 'resize', isMobile: mobile });
      // O provider só relê o valor guardado quando a largura muda de faixa
      if (changed) load();
    },
    toggle() { storeToggle(state, store); send({ type: 'toggle' }); },
    /** Escolha em Configurações, depois de gravada no servidor */
    choose(collapsed: boolean) { store(collapsed); send({ type: 'setWide', collapsed }); },
  };
}

describe('menu lateral', () => {
  it.each([true, false])('escolha %s feita em tela pequena vale ao voltar para a tela larga', (collapsed) => {
    const page = browser({ mobile: true, stored: !collapsed });
    page.choose(collapsed);
    expect(page.collapsed).toBe(true);
    page.resize(false);
    expect(page.collapsed).toBe(collapsed);
  });

  it('carga em tela pequena começa recolhida, mesmo com a tela larga expandida', () => {
    const page = browser({ mobile: true, stored: false });
    expect(page.collapsed).toBe(true);
    page.resize(false);
    expect(page.collapsed).toBe(false);
  });

  it('carga em tela larga usa o valor guardado', () => {
    expect(browser({ mobile: false, stored: true }).collapsed).toBe(true);
    expect(browser({ mobile: false }).collapsed).toBe(false);
  });

  it('o botão em tela pequena não altera a preferência da tela larga', () => {
    const page = browser({ mobile: true, stored: true });
    page.toggle();
    expect(page.collapsed).toBe(false);
    expect(page.stored).toBe(true);
    page.resize(false);
    expect(page.collapsed).toBe(true);
  });

  it('o botão em tela larga continua guardando o valor', () => {
    const page = browser({ mobile: false, stored: false });
    page.toggle();
    expect([page.collapsed, page.stored]).toEqual([true, true]);
  });

  it('se a tela muda durante a gravação, vale a escolha gravada em tela larga', () => {
    const grew = browser({ mobile: true, stored: false });
    grew.resize(false);
    grew.choose(true);
    expect(grew.collapsed).toBe(true);

    const shrank = browser({ mobile: false, stored: true });
    shrank.resize(true);
    shrank.choose(false);
    expect(shrank.collapsed).toBe(true);
    shrank.resize(false);
    expect(shrank.collapsed).toBe(false);
  });
});
