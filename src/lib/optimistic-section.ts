/** Mudança direta ou calculada sobre o valor atual, para alterar só parte de um campo composto. */
export type SectionChange<T> = Partial<T> | ((current: T) => Partial<T>);

const apply = <T extends object>(current: T, change: SectionChange<T>): T => ({
  ...current,
  ...(typeof change === 'function' ? (change as (current: T) => Partial<T>)(current) : change),
});

/**
 * Seção editada na tela antes da confirmação do servidor.
 * As gravações seguem a ordem das mudanças. Uma falha desfaz só a própria mudança.
 */
export class OptimisticSection<T extends object> {
  private pending: Array<SectionChange<T>> = [];
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private saved: T,
    private readonly save: (next: T) => Promise<void>,
    private readonly onChange: (visible: T) => void
  ) {}

  get visible(): T {
    return this.pending.reduce<T>(apply, this.saved);
  }

  update(change: SectionChange<T>): Promise<void> {
    this.pending.push(change);
    this.onChange(this.visible);

    const task = this.queue.then(async () => {
      const next = apply(this.saved, change);
      try {
        await this.save(next);
        this.saved = next;
      } finally {
        this.pending = this.pending.filter((item) => item !== change);
        this.onChange(this.visible);
      }
    });
    this.queue = task.catch(() => undefined);
    return task;
  }
}
