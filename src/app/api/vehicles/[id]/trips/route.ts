import { vehicleHistoryRoute } from '@/lib/vehicles/history-route';
import { listVehicleTrips } from '@/lib/vehicles/vehicle-history';

export const GET = vehicleHistoryRoute(async (vehicleId, query) => ({ trips: await listVehicleTrips(vehicleId, query) }));
