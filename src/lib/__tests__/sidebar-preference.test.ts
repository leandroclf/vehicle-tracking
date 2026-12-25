import { applyCollapsedPreference } from '../sidebar-preference';

describe('applyCollapsedPreference', () => {
  /** Aplica a opção depois de uma gravação em que a tela passa de `before` para `after`. */
  async function applyAfterSave(collapsed: boolean, before: { mobile: boolean }, after: { mobile: boolean }) {
    const isMobile = { current: before.mobile };
    const show = jest.fn();
    const store = jest.fn();
    let finishSave: () => void = () => undefined;
    const saved = new Promise<void>((resolve) => { finishSave = resolve; })
      .then(() => applyCollapsedPreference(collapsed, { chosenOnMobile: before.mobile, isMobile, show, store }));

    isMobile.current = after.mobile;
    finishSave();
    await saved;
    return { show, store };
  }

  it('de celular para desktop durante a gravação, o menu segue a escolha', async () => {
    const { show, store } = await applyAfterSave(true, { mobile: true }, { mobile: false });
    expect(show).toHaveBeenCalledWith(true);
    expect(store).toHaveBeenCalledWith(true);
  });

  it('de desktop para celular durante a gravação, o menu não expande e a escolha fica guardada', async () => {
    const { show, store } = await applyAfterSave(false, { mobile: false }, { mobile: true });
    expect(show).not.toHaveBeenCalled();
    expect(store).toHaveBeenCalledWith(false);
  });

  it('sem troca de largura no celular, não altera o menu do navegador', async () => {
    const { show, store } = await applyAfterSave(true, { mobile: true }, { mobile: true });
    expect(show).not.toHaveBeenCalled();
    expect(store).not.toHaveBeenCalled();
  });

  it('sem troca de largura no desktop, aplica e guarda', async () => {
    const { show, store } = await applyAfterSave(true, { mobile: false }, { mobile: false });
    expect(show).toHaveBeenCalledWith(true);
    expect(store).toHaveBeenCalledWith(true);
  });
});
