const { distanceKm, isInsideGeofence } = require('./geo');
const { publishChange } = require('./realtime');

const MINUTE = 60 * 1000;
const DEFAULTS = {
  speedLimitKmh: 120,
  lowBatteryPercent: 20,
  movingSpeedKmh: 5,
  maxPlausibleSpeedKmh: 300,
  minStepKm: 0.01,
  tripStopMs: 5 * MINUTE,
  tripGapMs: 30 * MINUTE,
  offlineAfterMs: 10 * MINUTE,
  maxFutureMs: 10 * MINUTE,
};
const OLDEST_TIMESTAMP = Date.UTC(2010, 0, 1);

// Tipo do alerta para a opção em user_settings.notifications.notification_types.
// Tipos ausentes daqui (sos) sempre notificam.
const NOTIFICATION_OPTION = { speed: 'velocidade', battery: 'bateria', geofence: 'geocerca' };
const DEFAULT_NOTIFICATION_OPTIONS = ['geocerca', 'velocidade', 'bateria'];

/** As colunas são timestamp sem fuso e guardam UTC. */
const toSqlTimestamp = (date) => new Date(date).toISOString().replace('T', ' ').replace('Z', '');

class TelemetryService {
  constructor({ db, logger, options = {}, now = () => Date.now() }) {
    this.db = db;
    this.logger = logger;
    this.options = { ...DEFAULTS, ...options };
    this.now = now;
  }

  async isRegistered(imei) {
    const { rows } = await this.db.query('SELECT id FROM vehicles WHERE device_imei = $1', [imei]);
    return rows.length > 0;
  }

  /** Grava um lote de registros em uma transação. Lança exceção se nada foi confirmado. */
  async ingest(imei, records) {
    return this.db.transaction(async (query) => {
      const context = await this.load(query, imei);
      if (!context) return { accepted: 0, unknownDevice: true };
      const ordered = [...records].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
      let accepted = 0;
      for (const record of ordered) {
        if (await this.apply(query, context, record)) accepted += 1;
      }
      await this.save(query, context);
      return { accepted };
    });
  }

  /** Pacote de estado sem posição: atualiza sinais vitais sem mover o cursor de telemetria. */
  async ingestStatus(imei, status) {
    return this.db.transaction(async (query) => {
      const context = await this.load(query, imei);
      if (!context) return { unknownDevice: true };
      const at = this.now();
      await this.updateSignals(query, context, { ...status, timestamp: new Date(at).toISOString() }, at);
      await this.save(query, context);
      return { accepted: 1 };
    });
  }

  async load(query, imei) {
    const { rows: [vehicle] } = await query('SELECT id, user_id, name FROM vehicles WHERE device_imei = $1', [imei]);
    if (!vehicle) return null;
    await query("INSERT INTO vehicle_status (vehicle_id, status) VALUES ($1, 'offline') ON CONFLICT (vehicle_id) DO NOTHING", [vehicle.id]);
    const { rows: [row] } = await query(
      `SELECT lat, lng, speed, heading, altitude, satellites, odometer, fuel_level, battery_level,
              ignition, is_moving, panic, geofence_ids, attributes
       FROM vehicle_status WHERE vehicle_id = $1 FOR UPDATE`,
      [vehicle.id]
    );
    const { rows: geofences } = await query(
      'SELECT id, name, type, coordinates, radius FROM geofences WHERE user_id = $1 AND is_active',
      [vehicle.user_id]
    );
    const { rows: [trip] } = await query(
      `SELECT id, distance, max_speed, EXTRACT(EPOCH FROM start_time)::float8 * 1000 AS started_at
       FROM trips WHERE vehicle_id = $1 AND status = 'active' AND end_time IS NULL
       ORDER BY start_time DESC LIMIT 1`,
      [vehicle.id]
    );
    const { rows: [settings] } = await query('SELECT notifications FROM user_settings WHERE user_id = $1', [vehicle.user_id]);
    const attributes = row.attributes || {};
    return {
      vehicle,
      geofences,
      trip: trip ? { ...trip, distance: Number(trip.distance), max_speed: Number(trip.max_speed), started_at: Number(trip.started_at) } : null,
      notificationOptions: settings?.notifications?.notification_types || DEFAULT_NOTIFICATION_OPTIONS,
      attributes,
      cursor: attributes.cursor ? Date.parse(attributes.cursor) : null,
      state: {
        ...row,
        // Antes do primeiro registro, os valores padrão da tabela não representam o veículo.
        ignition: attributes.cursor || attributes.last_seen_at ? row.ignition : null,
        geofenceIds: row.geofence_ids ? JSON.parse(row.geofence_ids) : null,
      },
    };
  }

  /** Devolve false quando o registro é recusado por data inválida ou já foi gravado. */
  async apply(query, context, record) {
    const at = Date.parse(record.timestamp);
    if (!(at >= OLDEST_TIMESTAMP && at <= this.now() + this.options.maxFutureMs)) {
      this.logger.warn(`Registro com data inválida descartado (veículo ${context.vehicle.id})`);
      return false;
    }
    const point = { lat: record.latitude, lng: record.longitude };
    const hasFix = record.fixValid !== false && Number.isFinite(record.speed) && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;
    const late = context.cursor !== null && at <= context.cursor;

    let locationId = null;
    if (hasFix) {
      locationId = await this.addEvent(query, context, 'location_update', at, record);
      if (!locationId) return false;
    }
    if (late) {
      // Um cursor no futuro faria a leitura congelada parecer atual.
      if (context.cursor > this.now()) delete context.attributes.speed_known_at;
      return hasFix;
    }

    await this.updateSignals(query, context, record, at);
    if (hasFix) {
      await this.updateTrip(query, context, record, point, at);
      if (context.trip) await query('UPDATE events SET trip_id = $1 WHERE id = $2', [context.trip.id, locationId]);
      await this.updateSpeed(query, context, record, at);
      await this.updateGeofences(query, context, record, point, at);
      Object.assign(context.state, {
        lat: point.lat,
        lng: point.lng,
        speed: record.speed,
        heading: record.angle ?? context.state.heading,
        altitude: record.altitude ?? context.state.altitude,
        satellites: record.satellites ?? context.state.satellites,
      });
    }
    // O bloqueio do motor depende desta data: sem GPS válido, a velocidade é desconhecida.
    if (hasFix) context.attributes.speed_known_at = new Date(Math.min(at, this.now())).toISOString();
    else delete context.attributes.speed_known_at;
    context.cursor = at;
    context.attributes.cursor = new Date(at).toISOString();
    return true;
  }

  async addEvent(query, context, type, at, record = {}, attributes = record.ioEvents) {
    const { rows } = await query(
      `INSERT INTO events (vehicle_id, trip_id, type, lat, lng, speed, heading, attributes, timestamp, dedupe_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (vehicle_id, dedupe_key) DO NOTHING RETURNING id`,
      [
        context.vehicle.id, context.trip?.id ?? null, type,
        record.fixValid === false ? null : record.latitude ?? null,
        record.fixValid === false ? null : record.longitude ?? null,
        record.speed ?? null, record.angle ?? null, JSON.stringify(attributes || {}),
        toSqlTimestamp(at), `${type}:${attributes?.geofence_id ?? ''}:${at}`,
      ]
    );
    return rows[0]?.id ?? null;
  }

  async addAlert(query, context, eventId, at, { type, severity, title, message }) {
    const { vehicle } = context;
    const { rows: [alert] } = await query(
      `INSERT INTO alerts (vehicle_id, event_id, type, severity, title, message, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [vehicle.id, eventId, type, severity, title, message, toSqlTimestamp(at)]
    );
    await publishChange(query, {
      table: 'alerts', operation: 'INSERT', userId: vehicle.user_id,
      data: { id: alert.id, vehicle_id: vehicle.id, type, severity, title, message },
    });

    const option = NOTIFICATION_OPTION[type];
    if (option && !context.notificationOptions.includes(option)) return;
    const kind = severity === 'critical' ? 'alert' : 'warning';
    const { rows: [notification] } = await query(
      `INSERT INTO notifications (user_id, type, title, message, link)
       VALUES ($1, $2, $3, $4, '/dashboard/alerts') RETURNING id`,
      [vehicle.user_id, kind, title, message]
    );
    await publishChange(query, {
      table: 'notifications', operation: 'INSERT', userId: vehicle.user_id,
      data: { id: notification.id, type: kind, title, message, link: '/dashboard/alerts', read: false },
    });
  }

  async updateSignals(query, context, record, at) {
    const { state, vehicle } = context;
    if (record.ignition !== undefined && record.ignition !== state.ignition) {
      if (state.ignition !== null) {
        await this.addEvent(query, context, record.ignition ? 'ignition_on' : 'ignition_off', at, record);
      }
      state.ignition = record.ignition;
    }

    if (record.batteryLevel !== undefined) {
      const limit = this.options.lowBatteryPercent;
      const wasLow = state.battery_level !== null && state.battery_level < limit;
      if (record.batteryLevel < limit && !wasLow) {
        const eventId = await this.addEvent(query, context, 'battery_low', at, record);
        await this.addAlert(query, context, eventId, at, {
          type: 'battery', severity: 'medium', title: 'Bateria baixa',
          message: `${vehicle.name}: bateria do rastreador em ${record.batteryLevel}%`,
        });
      }
      state.battery_level = record.batteryLevel;
    }

    if (record.panic && !state.panic) {
      const eventId = await this.addEvent(query, context, 'panic', at, record);
      await this.addAlert(query, context, eventId, at, {
        type: 'sos', severity: 'critical', title: 'Botão de pânico acionado',
        message: `${vehicle.name}: pedido de socorro`,
      });
    }
    state.panic = Boolean(record.panic);
    state.odometer = record.odometerKm ?? state.odometer;
    state.fuel_level = record.fuelLevel ?? state.fuel_level;
    const io = Object.entries({ ...context.attributes.io, ...record.ioEvents });
    context.attributes.io = Object.fromEntries(io.filter(([, value]) => String(value).length <= 64).slice(0, 200));
  }

  async updateTrip(query, context, record, point, at) {
    const { state, options } = { state: context.state, options: this.options };
    const moving = record.moving ?? record.speed > options.movingSpeedKmh;
    if (moving !== state.is_moving && context.cursor !== null) {
      await this.addEvent(query, context, moving ? 'movement_start' : 'movement_stop', at, record);
    }
    state.is_moving = moving;

    if (context.trip && context.cursor !== null && at - context.cursor > options.tripGapMs) {
      await this.finishTrip(query, context, context.cursor);
    }

    const running = state.ignition ?? moving;
    if (!context.trip) {
      if (!running) return;
      const { rows: [trip] } = await query(
        `INSERT INTO trips (vehicle_id, start_time, start_lat, start_lng, end_lat, end_lng, max_speed, status)
         VALUES ($1, $2, $3, $4, $3, $4, $5, 'active') RETURNING id`,
        [context.vehicle.id, toSqlTimestamp(at), point.lat, point.lng, record.speed]
      );
      context.trip = { id: trip.id, distance: 0, max_speed: record.speed, started_at: at };
      delete context.attributes.stopped_at;
      context.attributes.distance_from = { ...point, at };
      await publishChange(query, {
        table: 'trips', operation: 'INSERT', userId: context.vehicle.user_id,
        data: { id: trip.id, vehicle_id: context.vehicle.id, status: 'active' },
      });
      return;
    }

    const { trip } = context;
    // O passo parte do último ponto somado: trechos curtos se acumulam até contar.
    const from = context.attributes.distance_from || { lat: state.lat, lng: state.lng, at: context.cursor };
    const step = distanceKm(from, point);
    const plausible = step / ((at - from.at) / (60 * MINUTE)) <= options.maxPlausibleSpeedKmh;
    // Com o veículo parado, a oscilação do GPS não conta como deslocamento.
    if (plausible && (record.speed > 0 || moving) && step >= options.minStepKm) {
      trip.distance += step;
      context.attributes.distance_from = { ...point, at };
    } else {
      context.attributes.distance_from = from;
    }
    trip.max_speed = Math.max(trip.max_speed, record.speed);
    trip.end = point;

    if (moving) delete context.attributes.stopped_at;
    else context.attributes.stopped_at ??= new Date(at).toISOString();
    const stoppedFor = moving ? 0 : at - Date.parse(context.attributes.stopped_at);
    if (state.ignition === false || (state.ignition === null && stoppedFor >= options.tripStopMs)) {
      await this.finishTrip(query, context, at);
    }
  }

  async writeTrip(query, context, endedAt, status) {
    const { trip, state } = context;
    const end = trip.end || state;
    const seconds = Math.max(0, Math.round((endedAt - trip.started_at) / 1000));
    await query(
      `UPDATE trips SET distance = $2, duration = $3, max_speed = $4, avg_speed = $5,
              end_lat = $6, end_lng = $7, end_time = $8, status = $9
       WHERE id = $1`,
      [
        trip.id, trip.distance, seconds, trip.max_speed, seconds > 0 ? trip.distance / (seconds / 3600) : 0,
        end.lat, end.lng, status === 'completed' ? toSqlTimestamp(endedAt) : null, status,
      ]
    );
  }

  async finishTrip(query, context, endedAt) {
    await this.writeTrip(query, context, endedAt, 'completed');
    await publishChange(query, {
      table: 'trips', operation: 'UPDATE', userId: context.vehicle.user_id,
      data: { id: context.trip.id, vehicle_id: context.vehicle.id, status: 'completed' },
    });
    context.trip = null;
    delete context.attributes.distance_from;
    delete context.attributes.stopped_at;
  }

  async updateSpeed(query, context, record, at) {
    const limit = this.options.speedLimitKmh;
    if (record.speed <= limit || context.state.speed > limit) return;
    const eventId = await this.addEvent(query, context, 'speed_alert', at, record);
    await this.addAlert(query, context, eventId, at, {
      type: 'speed', severity: 'high', title: 'Velocidade excessiva',
      message: `${context.vehicle.name}: ${Math.round(record.speed)} km/h (limite ${limit} km/h)`,
    });
  }

  async updateGeofences(query, context, record, point, at) {
    const previous = context.state.geofenceIds;
    const current = context.geofences.filter((geofence) => isInsideGeofence(point, geofence)).map((geofence) => geofence.id);
    const evaluated = context.attributes.geofences_evaluated;
    context.state.geofenceIds = current;
    context.attributes.geofences_evaluated = context.geofences.map((geofence) => geofence.id);
    if (previous === null) return;

    for (const geofence of context.geofences) {
      const inside = current.includes(geofence.id);
      if (inside === previous.includes(geofence.id)) continue;
      // Geocerca criada ou reativada com o veículo dentro: não houve transição observada.
      if (inside && evaluated && !evaluated.includes(geofence.id)) continue;
      const eventId = await this.addEvent(
        query, context, inside ? 'geofence_enter' : 'geofence_exit', at, record,
        { geofence_id: geofence.id, geofence_name: geofence.name }
      );
      await this.addAlert(query, context, eventId, at, {
        type: 'geofence', severity: 'medium',
        title: inside ? 'Entrada em geocerca' : 'Saída de geocerca',
        message: `${context.vehicle.name} ${inside ? 'entrou em' : 'saiu de'} ${geofence.name}`,
      });
    }
  }

  async save(query, context) {
    const { vehicle, state, attributes } = context;
    if (context.trip) await this.writeTrip(query, context, context.cursor ?? context.trip.started_at, 'active');
    attributes.last_seen_at = new Date(this.now()).toISOString();
    const lastUpdate = attributes.cursor || attributes.last_seen_at;
    await query(
      `UPDATE vehicle_status SET status = 'online', last_update = $2, lat = $3, lng = $4, speed = $5, heading = $6,
              altitude = $7, satellites = $8, odometer = $9, fuel_level = $10, battery_level = $11,
              ignition = $12, is_moving = $13, panic = $14, geofence_ids = $15, attributes = $16
       WHERE vehicle_id = $1`,
      [
        vehicle.id, toSqlTimestamp(lastUpdate), state.lat, state.lng, state.speed, state.heading,
        state.altitude, state.satellites, state.odometer, state.fuel_level, state.battery_level,
        state.ignition, state.is_moving, state.panic,
        state.geofenceIds === null ? null : JSON.stringify(state.geofenceIds), JSON.stringify(attributes),
      ]
    );
    await this.publishStatus(query, vehicle, state, 'online', lastUpdate);
  }

  async publishStatus(query, vehicle, state, status, lastUpdate) {
    await publishChange(query, {
      table: 'vehicle_status', operation: 'UPDATE', userId: vehicle.user_id,
      data: {
        vehicle_id: vehicle.id, status, lat: state.lat, lng: state.lng, speed: state.speed, heading: state.heading,
        ignition: state.ignition, is_moving: state.is_moving, battery_level: state.battery_level, last_update: lastUpdate,
      },
    });
  }

  /** Marca como offline os veículos sem contato e encerra a viagem no último registro conhecido. */
  async sweepOffline() {
    const cutoff = new Date(this.now() - this.options.offlineAfterMs).toISOString();
    const { rows } = await this.db.query(
      `SELECT v.device_imei FROM vehicle_status s JOIN vehicles v ON v.id = s.vehicle_id
       WHERE s.status = 'online' AND v.device_imei IS NOT NULL
         AND COALESCE(s.attributes->>'last_seen_at', '') < $1 LIMIT 200`,
      [cutoff]
    );
    for (const { device_imei: imei } of rows) {
      await this.db.transaction(async (query) => {
        const context = await this.load(query, imei);
        // O veículo pode ter voltado a reportar entre a busca e o bloqueio da linha.
        if (!context || (context.attributes.last_seen_at || '') >= cutoff) return;
        if (context.trip) await this.finishTrip(query, context, context.cursor ?? context.trip.started_at);
        Object.assign(context.state, { speed: 0, is_moving: false });
        delete context.attributes.speed_known_at;
        await query(
          "UPDATE vehicle_status SET status = 'offline', speed = 0, is_moving = false, attributes = $2 WHERE vehicle_id = $1",
          [context.vehicle.id, JSON.stringify(context.attributes)]
        );
        await this.publishStatus(query, context.vehicle, context.state, 'offline', context.attributes.cursor ?? null);
      });
    }
    return rows.length;
  }
}

module.exports = { TelemetryService, toSqlTimestamp };
