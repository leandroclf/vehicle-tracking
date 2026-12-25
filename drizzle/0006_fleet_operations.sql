-- Migração aditiva (EXPAND) e idempotente.
-- Consolida migrations/post_baseline_hardening.sql, ausente do caminho `pnpm migrate`.

-- 1. RBAC ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "roles_name_unique" UNIQUE("name")
);
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "role_id" uuid;
DO $$ BEGIN
 ALTER TABLE "profiles" ADD CONSTRAINT "profiles_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
INSERT INTO "roles" ("name") VALUES
	('Administrador'),
	('Gerente'),
	('Usuário')
ON CONFLICT ("name") DO NOTHING;

-- 2. Notificações --------------------------------------------------------
CREATE TABLE IF NOT EXISTS "notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text NOT NULL DEFAULT 'info',
	"title" text NOT NULL,
	"message" text,
	"link" text,
	"read" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now()
);
DO $$ BEGIN
 ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
CREATE INDEX IF NOT EXISTS "notifications_user_id_read_idx" ON "notifications" ("user_id", "read");

-- 3. Configurações de usuário ---------------------------------------------
CREATE TABLE IF NOT EXISTS "user_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"preferences" jsonb DEFAULT '{}'::jsonb,
	"notifications" jsonb DEFAULT '{}'::jsonb,
	"updated_at" timestamp DEFAULT now()
);
DO $$ BEGIN
 ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

-- 4. Relatórios persistidos -----------------------------------------------
CREATE TABLE IF NOT EXISTS "reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"type" text NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb,
	"status" text DEFAULT 'completed',
	"content" jsonb,
	"created_at" timestamp DEFAULT now()
);
DO $$ BEGIN
 ALTER TABLE "reports" ADD CONSTRAINT "reports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
CREATE INDEX IF NOT EXISTS "reports_user_id_idx" ON "reports" ("user_id");

-- 5. Telemetria -------------------------------------------------------------
ALTER TABLE "events" ADD COLUMN IF NOT EXISTS "dedupe_key" text;
CREATE UNIQUE INDEX IF NOT EXISTS "events_vehicle_dedupe_idx" ON "events" ("vehicle_id", "dedupe_key");
CREATE INDEX IF NOT EXISTS "events_vehicle_timestamp_idx" ON "events" ("vehicle_id", "timestamp" DESC);
CREATE INDEX IF NOT EXISTS "events_vehicle_activity_idx" ON "events" ("vehicle_id", "timestamp" DESC) WHERE "type" <> 'location_update';
CREATE INDEX IF NOT EXISTS "events_trip_idx" ON "events" ("trip_id") WHERE "trip_id" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "alerts_event_idx" ON "alerts" ("event_id");
CREATE INDEX IF NOT EXISTS "vehicles_user_idx" ON "vehicles" ("user_id");
CREATE INDEX IF NOT EXISTS "geofences_user_idx" ON "geofences" ("user_id");
CREATE INDEX IF NOT EXISTS "trips_vehicle_start_idx" ON "trips" ("vehicle_id", "start_time" DESC);
CREATE INDEX IF NOT EXISTS "alerts_vehicle_created_idx" ON "alerts" ("vehicle_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "commands_status_sent_idx" ON "commands" ("status", "sent_at");

-- 6. Motoristas -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "drivers" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"name" text NOT NULL,
	"license_number" text NOT NULL,
	"license_type" text,
	"license_expiry" date,
	"phone" text,
	"email" text,
	"status" text NOT NULL DEFAULT 'active',
	"notes" text,
	"created_at" timestamp NOT NULL DEFAULT now(),
	"updated_at" timestamp NOT NULL DEFAULT now(),
	CONSTRAINT "drivers_user_license_unique" UNIQUE("user_id", "license_number"),
	CONSTRAINT "drivers_status_check" CHECK ("status" IN ('active', 'inactive'))
);
CREATE TABLE IF NOT EXISTS "driver_vehicle_assignments" (
	"id" serial PRIMARY KEY NOT NULL,
	"driver_id" integer NOT NULL REFERENCES "drivers"("id") ON DELETE cascade,
	"vehicle_id" integer NOT NULL REFERENCES "vehicles"("id") ON DELETE cascade,
	"is_primary" boolean NOT NULL DEFAULT false,
	"start_date" date NOT NULL DEFAULT CURRENT_DATE,
	"end_date" date,
	"unassigned_at" timestamp,
	"created_at" timestamp NOT NULL DEFAULT now(),
	CONSTRAINT "driver_assignments_period_check" CHECK ("end_date" IS NULL OR "end_date" >= "start_date")
);
CREATE UNIQUE INDEX IF NOT EXISTS "driver_assignments_active_idx"
	ON "driver_vehicle_assignments" ("driver_id", "vehicle_id") WHERE "unassigned_at" IS NULL;
CREATE INDEX IF NOT EXISTS "driver_assignments_vehicle_idx" ON "driver_vehicle_assignments" ("vehicle_id");

-- 7. Redefinição de senha ---------------------------------------------------
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_changed_at" timestamp;
CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"token_hash" text NOT NULL UNIQUE,
	"created_by" uuid REFERENCES "users"("id") ON DELETE set null,
	"expires_at" timestamp NOT NULL,
	"used_at" timestamp,
	"created_at" timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "password_reset_tokens_user_idx" ON "password_reset_tokens" ("user_id");
