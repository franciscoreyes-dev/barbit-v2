ALTER TABLE appointments
  ADD COLUMN service_name varchar(100),
  ADD COLUMN service_price numeric(10,2);

-- v1 did not retain the original rate. Freeze the last known value, including null.
UPDATE appointments a SET service_name = s.name, service_price = s.price
FROM barber_services s WHERE s.id = a.barber_service_id;

CREATE FUNCTION capture_service() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT name, price INTO STRICT NEW.service_name, NEW.service_price
  FROM barber_services WHERE id = NEW.barber_service_id AND barber_id = NEW.barber_id;
  RETURN NEW;
END $$;

CREATE TRIGGER appointment_service BEFORE INSERT ON appointments
FOR EACH ROW EXECUTE FUNCTION capture_service();
