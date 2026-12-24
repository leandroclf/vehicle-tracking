import { vehicleHistoryRoute } from '@/lib/vehicles/history-route';
import { listVehicleEvents } from '@/lib/vehicles/vehicle-history';

export const GET = vehicleHistoryRoute(async (vehicleId, query) => ({ events: await listVehicleEvents(vehicleId, query) }));
