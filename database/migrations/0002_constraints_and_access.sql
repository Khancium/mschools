-- A tutor's time can be held only once.
ALTER TABLE "booking_reservations" ADD CONSTRAINT "booking_reservations_no_overlap"
  EXCLUDE USING gist ("tutor_id" WITH =, "period" WITH &&) WHERE ("released_at" IS NULL);
--> statement-breakpoint
ALTER TABLE "tutor_availability" ADD CONSTRAINT "tutor_availability_no_overlap"
  EXCLUDE USING gist (
    "tutor_id" WITH =,
    "weekday" WITH =,
    int4range("start_minute"::integer, "end_minute"::integer) WITH &&,
    daterange("valid_from", "valid_until", '[]') WITH &&
  );
--> statement-breakpoint
-- Deferrable, so items can be reordered within one transaction.
ALTER TABLE "course_modules" ADD CONSTRAINT "course_modules_position_unique"
  UNIQUE ("course_id", "position") DEFERRABLE INITIALLY IMMEDIATE;
--> statement-breakpoint
ALTER TABLE "course_lessons" ADD CONSTRAINT "course_lessons_position_unique"
  UNIQUE ("module_id", "position") DEFERRABLE INITIALLY IMMEDIATE;
--> statement-breakpoint
-- An active booking must hold a reservation that covers the whole lesson.
-- Checked at commit, so the booking and reservation can be written in any order.
CREATE FUNCTION "assert_booking_reserved"() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  checked_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'bookings' THEN
    checked_id := NEW.id;
  ELSE
    checked_id := OLD.booking_id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.id = checked_id
      AND b.status IN ('PENDING_CONFIRMATION', 'CONFIRMED')
      AND NOT EXISTS (
        SELECT 1 FROM public.booking_reservations r
        WHERE r.booking_id = b.id
          AND r.tutor_id = b.tutor_id
          AND r.released_at IS NULL
          AND r.period @> tstzrange(b.starts_at, b.ends_at)
      )
  ) THEN
    RAISE EXCEPTION 'Active booking % has no matching reservation', checked_id
      USING ERRCODE = 'check_violation', CONSTRAINT = 'bookings_reservation_required';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "bookings_reservation_required"
  AFTER INSERT OR UPDATE ON "bookings"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "assert_booking_reserved"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "booking_reservations_still_required"
  AFTER UPDATE OR DELETE ON "booking_reservations"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "assert_booking_reserved"();
--> statement-breakpoint
-- The backend's runtime role. It owns nothing. Login and password are set
-- separately in each environment, never in a migration.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mschools_api') THEN
    CREATE ROLE mschools_api NOLOGIN;
  END IF;
END;
$$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO mschools_api;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO mschools_api;
--> statement-breakpoint
-- History is append-only.
REVOKE UPDATE, DELETE ON "audit_logs", "booking_events", "tutor_application_events" FROM mschools_api;
--> statement-breakpoint
-- Accounts are anonymised and bookings are kept, never deleted.
REVOKE DELETE ON "users", "bookings" FROM mschools_api;
--> statement-breakpoint
-- Row Level Security is already enabled on every table. Only the backend role
-- gets a policy. Tables added later need their own grant and policy.
DO $$
DECLARE
  table_name text;
BEGIN
  FOR table_name IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format(
      'CREATE POLICY backend_access ON public.%I TO mschools_api USING (true) WITH CHECK (true)',
      table_name
    );
  END LOOP;
END;
$$;
--> statement-breakpoint
-- Supabase's client roles get no direct access. They do not exist on plain PostgreSQL.
DO $$
DECLARE
  client_role text;
BEGIN
  FOR client_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', client_role);
    EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', client_role);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', client_role);
  END LOOP;
END;
$$;
