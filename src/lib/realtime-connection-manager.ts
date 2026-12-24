import { RealtimeEvent, WebSocketManager } from './realtime/websocket-client';

export type ConnectionState = 'CONNECTING' | 'CONNECTED' | 'DISCONNECTED' | 'RECONNECTING' | 'FAILED';
export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

interface ConnectionManagerConfig {
  initialReconnectDelay?: number;
  reconnectBackoffFactor?: number;
  maxReconnectAttempts?: number;
  healthCheckInterval?: number;
  onConnectionStateChange?: (state: ConnectionState) => void;
  onConnectionError?: (error: Error) => void;
  logger?: (level: LogLevel, message: string, context?: Record<string, any>) => void;
}

interface ChannelConfig {
  entity: string;
  event?: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  schema?: string;
  filter?: string;
  filterValue?: any;
  callback: (payload: RealtimeEvent<any>) => void;
}

interface Channel {
  config: ChannelConfig;
  lastEventTimestamp?: number;
}

const MAX_RECONNECT_DELAY_MS = 30000;

/** Mantém a conexão de tempo real ativa e distribui as mudanças aos canais inscritos. */
export class RealtimeConnectionManager {
  private readonly socket: WebSocketManager;
  private readonly channels = new Map<string, Channel>();
  private state: ConnectionState = 'DISCONNECTED';
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private nextChannelId = 1;
  private disposed = false;

  constructor(wsUrl: string, private readonly config: ConnectionManagerConfig = {}) {
    this.socket = new WebSocketManager(wsUrl);
    this.socket.on('change', (event) => this.dispatch(event));
    this.socket.on('error', (error) => this.reportError(error));
    this.socket.on('close', () => this.scheduleReconnect());
    if (typeof window !== 'undefined') window.addEventListener('online', this.handleOnline);
  }

  connect(): void {
    if (this.disposed || this.socket.isConnected()) return;
    this.clearTimer();
    if (this.state !== 'RECONNECTING') this.setState('CONNECTING');
    this.socket.connect().then(
      () => {
        this.reconnectAttempts = 0;
        this.setState('CONNECTED');
      },
      (error: Error) => {
        if (this.disposed) return;
        this.reportError(error);
        this.scheduleReconnect();
      }
    );
  }

  private readonly handleOnline = () => {
    this.reconnectAttempts = 0;
    this.connect();
  };

  private scheduleReconnect(): void {
    if (this.disposed) return;
    if (this.reconnectAttempts >= (this.config.maxReconnectAttempts ?? Infinity)) {
      this.setState('FAILED');
      return;
    }
    this.setState('RECONNECTING');
    const delay = Math.min(
      (this.config.initialReconnectDelay ?? 1000) * (this.config.reconnectBackoffFactor ?? 1.5) ** this.reconnectAttempts,
      MAX_RECONNECT_DELAY_MS
    );
    this.reconnectAttempts += 1;
    this.clearTimer();
    // A variação evita que todos os navegadores voltem no mesmo instante após um reinício.
    this.reconnectTimer = setTimeout(() => this.connect(), delay * (0.75 + Math.random() / 2));
  }

  private clearTimer(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  private setState(state: ConnectionState): void {
    if (this.state === state || this.disposed) return;
    this.state = state;
    this.config.logger?.('INFO', `Tempo real: ${state}`);
    this.config.onConnectionStateChange?.(state);
  }

  private reportError(error: Error): void {
    this.config.logger?.('WARN', error.message);
    this.config.onConnectionError?.(error);
  }

  private dispatch(event: RealtimeEvent): void {
    this.channels.forEach((channel) => {
      const { entity, event: operation = '*', filter, filterValue, callback } = channel.config;
      if (entity !== event.table) return;
      if (operation !== '*' && operation !== event.operation) return;
      if (filter && event.data?.[filter] !== filterValue) return;
      channel.lastEventTimestamp = Date.now();
      try {
        callback(event);
      } catch (error) {
        this.reportError(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  async subscribe(config: ChannelConfig): Promise<string> {
    const name = `${config.entity}-${this.nextChannelId++}`;
    this.channels.set(name, { config });
    this.socket.subscribe(config.entity);
    return name;
  }

  async unsubscribe(name: string): Promise<void> {
    const channel = this.channels.get(name);
    if (!channel) return;
    this.channels.delete(name);
    const stillUsed = Array.from(this.channels.values()).some(({ config }) => config.entity === channel.config.entity);
    if (!stillUsed) this.socket.unsubscribe(channel.config.entity);
  }

  async unsubscribeAll(): Promise<void> {
    for (const name of Array.from(this.channels.keys())) await this.unsubscribe(name);
  }

  getConnectionState(): ConnectionState {
    return this.state;
  }

  getStats(): Record<string, any> {
    return {
      connectionState: this.state,
      channelsCount: this.channels.size,
      reconnectAttempts: this.reconnectAttempts,
      channels: Array.from(this.channels.entries()).map(([name, { config, lastEventTimestamp }]) => ({
        name,
        entity: config.entity,
        event: config.event,
        lastEventTimestamp,
      })),
    };
  }

  cleanup(): void {
    this.disposed = true;
    this.clearTimer();
    if (typeof window !== 'undefined') window.removeEventListener('online', this.handleOnline);
    this.channels.clear();
    this.socket.disconnect();
  }
}
