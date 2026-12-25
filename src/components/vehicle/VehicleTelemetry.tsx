import { useVehicles } from '@/lib/vehicles-client';

// Componente para exibir telemetria do veículo
export default function VehicleTelemetry({ vehicleId }: { vehicleId: number }) {
  const { vehicles } = useVehicles();
  
  // Encontrar o veículo pelo ID
  const vehicle = vehicles.find(v => v.id === vehicleId);
  
  if (!vehicle) {
    return (
      <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4 text-center">
        <p className="text-yellow-700">Veículo não encontrado</p>
      </div>
    );
  }
  
  const { battery_level: battery, satellites } = vehicle;
  const unknown = 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300';
  const level = (value: number | undefined, good: number, fair: number) =>
    value === undefined ? unknown
      : value > good ? 'bg-green-100 text-green-700'
      : value > fair ? 'bg-yellow-100 text-yellow-700'
      : 'bg-red-100 text-red-700';

  // Definir ícones e cores para cada métrica
  const telemetryItems = [
    {
      title: 'Velocidade',
      value: vehicle.speed === undefined ? 'N/A' : `${Math.round(vehicle.speed)} km/h`,
      icon: '🏁',
      color: 'bg-blue-100 text-blue-700'
    },
    {
      title: 'Ignição',
      value: vehicle.ignition === undefined ? 'N/A' : vehicle.ignition ? 'Ligada' : 'Desligada',
      icon: '🔑',
      color: vehicle.ignition === undefined ? unknown : vehicle.ignition ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
    },
    {
      title: 'Direção',
      value: vehicle.heading != null ? `${Math.round(vehicle.heading)}°` : 'N/A',
      icon: '🧭',
      color: 'bg-purple-100 text-purple-700'
    },
    {
      title: 'Bateria',
      value: battery === undefined ? 'N/A' : `${Math.round(battery)}%`,
      icon: '🔋',
      color: level(battery, 70, 30)
    },
    {
      title: 'Satélites GPS',
      value: satellites === undefined ? 'N/A' : String(satellites),
      icon: '📡',
      color: level(satellites, 6, 3)
    },
    {
      title: 'Última Atualização',
      value: vehicle.last_update ? new Date(vehicle.last_update).toLocaleString('pt-BR') : 'N/A',
      icon: '🕒',
      color: 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
    },
    {
      title: 'Status',
      value: vehicle.is_moving === undefined ? 'N/A' : vehicle.is_moving ? 'Em movimento' : 'Parado',
      icon: '📊',
      color: vehicle.is_moving ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
    },
    {
      title: 'Coordenadas',
      value: vehicle.last_position
        ? `${vehicle.last_position.lat.toFixed(6)}, ${vehicle.last_position.lng.toFixed(6)}`
        : 'N/A',
      icon: '📍',
      color: 'bg-indigo-100 text-indigo-700'
    }
  ];

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4">
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-3">Telemetria em Tempo Real</h2>
      
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {telemetryItems.map((item, index) => (
          <div key={index} className={`rounded-lg p-3 ${item.color}`}>
            <div className="flex items-center">
              <div className="text-2xl mr-3">{item.icon}</div>
              <div>
                <p className="text-xs opacity-75">{item.title}</p>
                <p className="text-lg font-medium">{item.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
      
      <div className="mt-4 text-xs text-gray-500 dark:text-gray-400 text-center">
        <p>Os dados mudam assim que o rastreador transmite.</p>
      </div>
    </div>
  );
}
