export interface RealtimeEvent<T = any> {
  table: string;
  operation: 'INSERT' | 'UPDATE' | 'DELETE';
  data: T;
  timestamp?: string;
}

interface ManagerEvents {
  open: () => void;
  close: () => void;
  error: (error: Error) => void;
  change: (event: RealtimeEvent) => void;
}

const PING_INTERVAL_MS = 25000;

/**
 * Conexão WebSocket autenticada com o gateway de tempo real.
 * connect() conclui depois que o gateway aceita o token; as inscrições são refeitas a cada conexão.
 */
export class WebSocketManager {
  private socket: WebSocket | null = null;
  private opening: Promise<void> | null = null;
  private ready = false;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private readonly tables = new Set<string>();
  private readonly listeners: { [K in keyof ManagerEvents]: Set<ManagerEvents[K]> } = {
    open: new Set(),
    close: new Set(),
    error: new Set(),
    change: new Set(),
  };

  constructor(
    private readonly url: string,
    private readonly getToken: () => string | null = () => localStorage.getItem('auth_token')
  ) {}

  connect(): Promise<void> {
    if (this.ready) return Promise.resolve();
    this.opening ??= this.open().finally(() => {
      this.opening = null;
    });
    return this.opening;
  }

  private open(): Promise<void> {
    return new Promise((resolve, reject) => {
      const token = this.getToken();
      if (!token) {
        reject(new Error('Sessão não iniciada'));
        return;
      }

      const socket = new WebSocket(this.url);
      this.socket = socket;
      socket.onopen = () => socket.send(JSON.stringify({ type: 'auth', token }));
      socket.onmessage = ({ data }) => {
        const message = parseMessage(data);
        if (message?.type === 'connected') {
          this.ready = true;
          this.tables.forEach((table) => this.send({ type: 'subscribe', table }));
          this.pingTimer = setInterval(() => this.send({ type: 'ping' }), PING_INTERVAL_MS);
          resolve();
          this.listeners.open.forEach((listener) => listener());
        } else if (message?.type === 'db_change') {
          this.listeners.change.forEach((listener) => listener(message as unknown as RealtimeEvent));
        } else if (message?.type === 'error') {
          const error = new Error(String(message.message || 'Erro no canal de tempo real'));
          this.listeners.error.forEach((listener) => listener(error));
        }
      };
      socket.onclose = () => {
        const wasReady = this.release(socket);
        reject(new Error('Não foi possível conectar ao tempo real'));
        if (wasReady) this.listeners.close.forEach((listener) => listener());
      };
    });
  }

  /** Limpa o estado se o socket ainda for o atual e informa se ele estava em uso. */
  private release(socket: WebSocket | null): boolean {
    if (!socket || this.socket !== socket) return false;
    const wasReady = this.ready;
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    this.socket = null;
    this.ready = false;
    return wasReady;
  }

  /** Encerra por decisão da aplicação: não emite close, para não disparar reconexão. */
  disconnect(): void {
    const { socket } = this;
    this.release(socket);
    socket?.close(1000);
  }

  isConnected(): boolean {
    return this.ready;
  }

  subscribe(table: string): void {
    this.tables.add(table);
    if (this.ready) this.send({ type: 'subscribe', table });
  }

  unsubscribe(table: string): void {
    this.tables.delete(table);
    if (this.ready) this.send({ type: 'unsubscribe', table });
  }

  on<K extends keyof ManagerEvents>(event: K, listener: ManagerEvents[K]): void {
    this.listeners[event].add(listener);
  }

  private send(message: Record<string, unknown>): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }
}

function parseMessage(data: unknown): Record<string, unknown> | null {
  try {
    return JSON.parse(String(data)) as Record<string, unknown>;
  } catch {
    return null;
  }
}
