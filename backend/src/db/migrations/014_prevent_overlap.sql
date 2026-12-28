CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;

ALTER TABLE appointments
  ALTER COLUMN status SET NOT NULL,
  ADD CONSTRAINT positive_interval CHECK (end_time > start_time),
  ADD CONSTRAINT barber_no_overlap EXCLUDE USING gist
    (barber_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&)
    WHERE (status <> 'cancelled');
