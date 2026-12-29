-- The migration runner resolves existing locations before enforcing this.
ALTER TABLE shops
  ALTER COLUMN timezone DROP DEFAULT,
  ALTER COLUMN timezone SET NOT NULL;
