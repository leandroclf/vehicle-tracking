/**
 * Seção editada na tela antes da confirmação do servidor.
 * As gravações seguem a ordem das mudanças. Uma falha desfaz só a própria mudança.
 */
export class OptimisticSection<T extends object> {
  private pending: Array<Partial<T>> = [];
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private saved: T,
    private readonly save: (next: T) => Promise<void>,
    private readonly onChange: (visible: T) => void
  ) {}

  get visible(): T {
    return Object.assign({}, this.saved, ...this.pending) as T;
  }

  update(changes: Partial<T>): Promise<void> {
    this.pending.push(changes);
    this.onChange(this.visible);

    const task = this.queue.then(async () => {
      const next = { ...this.saved, ...changes };
      try {
        await this.save(next);
        this.saved = next;
      } finally {
        this.pending = this.pending.filter((item) => item !== changes);
        this.onChange(this.visible);
      }
    });
    this.queue = task.catch(() => undefined);
    return task;
  }
}
