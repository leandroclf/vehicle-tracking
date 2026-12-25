const EVENT_LABELS: Record<string, string> = {
  location_update: 'Posição recebida',
  ignition_on: 'Ignição ligada',
  ignition_off: 'Ignição desligada',
  movement_start: 'Início de movimento',
  movement_stop: 'Parada',
  speed_alert: 'Velocidade excessiva',
  battery_low: 'Bateria baixa',
  panic: 'Botão de pânico acionado',
  geofence_enter: 'Entrada em geocerca',
  geofence_exit: 'Saída de geocerca',
};

export function describeEvent(type: string, attributes?: Record<string, unknown> | null): string {
  const label = EVENT_LABELS[type] ?? type;
  return attributes?.geofence_name ? `${label}: ${String(attributes.geofence_name)}` : label;
}
