import type { PoolClient } from 'pg'
import { resolveShopTimezone } from '../lib/shop-location'

export async function seedDemo(client: PoolClient) {
  const address = 'Via Brera 18'
  const city = 'Milano'
  await client.query(`
    INSERT INTO shops (name, slug, address, city, phone, email, timezone)
    VALUES ('Officina Barber', 'officina-barber', $1, $2,
            '+390000000000', 'ciao@officina.example', $3)
  `, [address, city, await resolveShopTimezone(address, city)])
  await client.query(`
    CREATE TABLE demo_inbox (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, item jsonb NOT NULL);

    INSERT INTO users (email, password_hash, role, shop_id, is_active)
    SELECT role || '@officina.example', '!', role, shops.id, true
    FROM shops CROSS JOIN (VALUES ('barber'), ('owner')) AS team(role);

    INSERT INTO barbers (name, user_id, shop_id)
    SELECT CASE role WHEN 'barber' THEN 'Andrea Riva' ELSE 'Luca Conti' END, id, shop_id
    FROM users ORDER BY role;

    INSERT INTO weekly_schedule (barber_id, day_of_week, start_time, end_time)
    SELECT id, day, '09:00', '19:00' FROM barbers CROSS JOIN generate_series(0, 6) AS day;

    INSERT INTO service_catalog (name, default_duration_minutes, category)
    VALUES ('Classic Cut', 30, 'Hair'), ('Signature Fade', 45, 'Hair'),
           ('Rituale Barba', 30, 'Beard'), ('Cut & Shave', 60, 'Hair & Beard');

    INSERT INTO barber_services (barber_id, service_catalog_id, name, duration_minutes, price)
    SELECT b.id, s.id, s.name, s.default_duration_minutes,
           CASE s.name WHEN 'Classic Cut' THEN 30 WHEN 'Signature Fade' THEN 38
                       WHEN 'Rituale Barba' THEN 24 ELSE 52 END
    FROM barbers b CROSS JOIN service_catalog s;

    INSERT INTO customers (phone, name, shop_id)
    SELECT guests.phone, guests.name, shops.id FROM shops
    CROSS JOIN (VALUES ('+390000000001', 'Matteo Villa'), ('+390000000002', 'Nico Sala'),
                       ('+390000000003', 'Dario Greco')) AS guests(phone, name);
  `)
  await client.query(`
    WITH agenda (day_offset, at_time, role, phone, service, status) AS (VALUES
      (-3, '14:00', 'owner',  '+390000000003', 'Signature Fade', 'completed'),
      (-2, '11:00', 'barber', '+390000000002', 'Rituale Barba',  'no_show'),
      (-1, '10:00', 'barber', '+390000000001', 'Classic Cut',    'completed'),
      (-1, '16:00', 'barber', '+390000000002', 'Signature Fade', 'confirmed'),
      ( 0, '10:30', 'barber', '+390000000003', 'Classic Cut',    'confirmed'),
      ( 0, '11:30', 'owner',  '+390000000002', 'Cut & Shave',    'confirmed'),
      ( 0, '15:30', 'barber', '+390000000002', 'Rituale Barba',  'confirmed'),
      ( 0, '17:00', 'owner',  '+390000000003', 'Signature Fade', 'confirmed'),
      ( 1, '12:00', 'barber', '+390000000003', 'Signature Fade', 'confirmed'),
      ( 2, '15:00', 'barber', '+390000000001', 'Classic Cut',    'confirmed')
    ), slots AS (
      SELECT b.shop_id, b.id AS barber_id, c.id AS customer_id, s.id AS service_id,
             ((now() AT TIME ZONE sh.timezone)::date + a.day_offset + a.at_time::time)
               AT TIME ZONE sh.timezone AS start_at, s.duration_minutes, a.status
      FROM agenda a JOIN users u ON u.role = a.role
      JOIN barbers b ON b.user_id = u.id JOIN shops sh ON sh.id = b.shop_id
      JOIN customers c ON c.phone = a.phone JOIN barber_services s ON s.barber_id = b.id AND s.name = a.service
    )
    INSERT INTO appointments (shop_id, barber_id, customer_id, barber_service_id, start_time, end_time, status)
    SELECT shop_id, barber_id, customer_id, service_id, start_at,
           start_at + duration_minutes * interval '1 minute', status FROM slots
  `)
}
