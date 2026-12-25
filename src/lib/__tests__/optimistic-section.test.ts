import { OptimisticSection } from '../optimistic-section';

interface Section { theme: string; zoom: number }

function open(save: (next: Section) => Promise<void>) {
  const seen: Section[] = [];
  return { seen, section: new OptimisticSection<Section>({ theme: 'dark', zoom: 13 }, save, (visible) => seen.push(visible)) };
}

describe('OptimisticSection', () => {
  it('mostra a mudança na hora e grava em ordem, sem perder a anterior', async () => {
    const saved: Section[] = [];
    const { seen, section } = open(async (next) => { saved.push(next); });
    const first = section.update({ theme: 'light' });
    const second = section.update({ zoom: 5 });
    expect(seen[1]).toEqual({ theme: 'light', zoom: 5 });
    await Promise.all([first, second]);
    expect(saved).toEqual([{ theme: 'light', zoom: 13 }, { theme: 'light', zoom: 5 }]);
    expect(section.visible).toEqual({ theme: 'light', zoom: 5 });
  });

  it('falha desfaz só a própria mudança e a seguinte é gravada', async () => {
    const saved: Section[] = [];
    const { seen, section } = open(async (next) => {
      if (next.theme === 'light') throw new Error('falha');
      saved.push(next);
    });
    const results = await Promise.allSettled([section.update({ theme: 'light' }), section.update({ zoom: 5 })]);
    expect(results.map(({ status }) => status)).toEqual(['rejected', 'fulfilled']);
    expect(saved).toEqual([{ theme: 'dark', zoom: 5 }]);
    expect(seen.slice(1).every(({ zoom }) => zoom === 5)).toBe(true);
    expect(section.visible).toEqual({ theme: 'dark', zoom: 5 });
  });

  it('falha em um campo composto não contamina a mudança seguinte do mesmo campo', async () => {
    const saved: unknown[] = [];
    const section = new OptimisticSection({ map: { style: 'standard', zoom: 13 } }, async (next) => {
      if (next.map.style === 'night') throw new Error('falha');
      saved.push(next);
    }, () => undefined);
    await Promise.allSettled([
      section.update(({ map }) => ({ map: { ...map, style: 'night' } })),
      section.update(({ map }) => ({ map: { ...map, zoom: 5 } })),
    ]);
    expect(saved).toEqual([{ map: { style: 'standard', zoom: 5 } }]);
  });
});
