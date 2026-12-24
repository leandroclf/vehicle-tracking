import { getDbPool } from '@/lib/database';
import { describeEvent } from './event-labels';

export interface HistoryFilter {
  from?: Date;
  to?: Date;
  limit: number;
  offset: number;
}

const UTC = `'YYYY-MM-DD"T"HH24:MI:SS"Z"'`;

export async function ownsVehicle(userId: string, vehicleId: number): Promise<boolean> {
  const { rows } = await getDbPool().query('SELECT id FROM vehicles WHERE id = $1 AND user_id = $2', [vehicleId, userId]);
  return rows.length > 0;
}

const point = (lat: number | null, lng: number | null, address?: string | null) =>
  lat === null || lng === null ? undefined : { lat, lng, address: address ?? undefined };

export async function listVehicleEvents(vehicleId: number, filter: HistoryFilter & { type?: string }) {
  const { rows } = await getDbPool().query(
    `SELECT id, vehicle_id, trip_id, type, lat, lng, address, speed, heading, attributes, to_char(timestamp, ${UTC}) AS timestamp
     FROM events
     WHERE vehicle_id = $1 AND ($2::text IS NULL OR type = $2::text)
       AND ($3::timestamp IS NULL OR timestamp >= $3::timestamp) AND ($4::timestamp IS NULL OR timestamp <= $4::timestamp)
     ORDER BY events.timestamp DESC, id DESC LIMIT $5 OFFSET $6`,
    [vehicleId, filter.type ?? null, filter.from?.toISOString() ?? null, filter.to?.toISOString() ?? null, filter.limit, filter.offset]
  );
  return rows.map((row) => ({
    id: row.id,
    vehicle_id: row.vehicle_id,
    trip_id: row.trip_id ?? undefined,
    type: row.type,
    description: describeEvent(row.type, row.attributes),
    timestamp: row.timestamp,
    location: point(row.lat, row.lng, row.address),
    speed: row.speed ?? undefined,
    heading: row.heading ?? undefined,
    metadata: row.attributes ?? undefined,
  }));
}

export async function listVehicleTrips(vehicleId: number, filter: HistoryFilter) {
  const { rows } = await getDbPool().query(
    `SELECT id, vehicle_id, status, start_lat, start_lng, start_address, end_lat, end_lng, end_address,
            distance, duration, max_speed, avg_speed,
            to_char(start_time, ${UTC}) AS start_time, to_char(end_time, ${UTC}) AS end_time
     FROM trips
     WHERE vehicle_id = $1
       AND ($2::timestamp IS NULL OR trips.start_time >= $2::timestamp) AND ($3::timestamp IS NULL OR trips.start_time <= $3::timestamp)
     ORDER BY trips.start_time DESC, id DESC LIMIT $4 OFFSET $5`,
    [vehicleId, filter.from?.toISOString() ?? null, filter.to?.toISOString() ?? null, filter.limit, filter.offset]
  );
  return rows.map((row) => ({
    id: row.id,
    vehicle_id: row.vehicle_id,
    status: row.status,
    start_time: row.start_time,
    end_time: row.end_time ?? undefined,
    start_location: point(row.start_lat, row.start_lng, row.start_address),
    end_location: point(row.end_lat, row.end_lng, row.end_address),
    distance: row.distance ?? undefined,
    duration: row.duration ?? undefined,
    max_speed: row.max_speed ?? undefined,
    avg_speed: row.avg_speed ?? undefined,
  }));
}
