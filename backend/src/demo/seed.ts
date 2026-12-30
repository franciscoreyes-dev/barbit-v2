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
  // Keep the original Officina fixtures independent of the generated calendars.
  await client.query(`
    WITH salons(n, name, slug, city, address, team) AS (VALUES
      (1, 'Studio Darsena', 'studio-darsena', 'Milano', 'Via Vigevano 24', ARRAY['Dario Mori','Elisa Galli','Marco Rizzi']),
      (2, 'Rasoio Trastevere', 'rasoio-trastevere', 'Roma', 'Via della Scala 16', ARRAY['Paolo Ferri','Clara Neri','Fabio Costa']),
      (3, 'Portici Barberia', 'portici-barberia', 'Torino', 'Via Po 41', ARRAY['Simone Serra','Diego Villa','Ivan Grassi']),
      (4, 'Taglio di Mezzo', 'taglio-di-mezzo', 'Bologna', 'Via del Pratello 32', ARRAY['Giulia Lodi','Pietro Bassi','Leo Gatti']),
      (5, 'Forbici sul Lungarno', 'forbici-lungarno', 'Firenze', 'Via dei Serragli 7', ARRAY['Carlo Bini','Irene Poli','Aldo Sarti']),
      (6, 'Barba Partenopea', 'barba-partenopea', 'Napoli', 'Via Chiaia 63', ARRAY['Enzo Romano','Ciro De Luca','Sara Esposito']),
      (7, 'Bottega del Porto', 'bottega-porto', 'Genova', 'Via San Luca 19', ARRAY['Davide Parodi','Anna Costa','Filippo Re']),
      (8, 'Linea Adriatica', 'linea-adriatica', 'Bari', 'Via Sparano 85', ARRAY['Vito Leone','Nicola Riva','Marta Fiore']),
      (9, 'Salone Zagara', 'salone-zagara', 'Palermo', 'Via Maqueda 112', ARRAY['Rosa Greco','Salvo Vitale','Gino Marino']),
      (10, 'Lama e Sapone', 'lama-sapone', 'Verona', 'Via Mazzini 28', ARRAY['Mattia Fontana','Alice Sala','Lorenzo Marchi']),
      (11, 'Barberia Castello', 'barberia-castello', 'Cagliari', 'Via Roma 56', ARRAY['Gavino Piras','Laura Carta','Alessio Sanna'])
    ), added AS (
      INSERT INTO shops (name, slug, city, address, phone, email, timezone)
      SELECT name, slug, city, address, '+3900000010' || lpad(n::text, 2, '0'),
             'ciao@' || slug || '.example', 'Europe/Rome' FROM salons
      RETURNING id, slug
    ), staff AS (
      SELECT a.id, s.team[i] AS name, CASE i WHEN 1 THEN 'owner' ELSE 'barber' END AS role,
             (ARRAY['owner','barber','barber2'])[i] || '@' || a.slug || '.example' AS email
      FROM added a JOIN salons s USING (slug) CROSS JOIN generate_series(1,3) AS i
    ), accounts AS (
      INSERT INTO users (email, password_hash, role, shop_id, is_active)
      SELECT email, '!', role, id, true FROM staff RETURNING id, email, shop_id
    )
    INSERT INTO barbers (name, user_id, shop_id)
    SELECT s.name, a.id, a.shop_id FROM accounts a JOIN staff s USING (email);

    INSERT INTO weekly_schedule (barber_id, day_of_week, start_time, end_time, is_working)
    SELECT b.id, d, CASE WHEN u.role = 'owner' THEN time '09:00' ELSE time '09:30' END,
           CASE WHEN d = 6 THEN time '17:30' ELSE time '19:00' END, d BETWEEN 2 AND 6
    FROM barbers b JOIN users u ON u.id = b.user_id CROSS JOIN generate_series(0,6) AS d
    WHERE u.email NOT LIKE '%@officina.example';

    INSERT INTO service_catalog (name, default_duration_minutes, category)
    VALUES ('Taglio bambino', 30, 'Hair'), ('Rasatura a caldo', 45, 'Beard'),
           ('Taglio a forbice', 45, 'Hair'), ('Shampoo e piega', 30, 'Hair');

    INSERT INTO barber_services (barber_id, service_catalog_id, name, duration_minutes, price, icon)
    SELECT b.id, c.id, c.name, c.default_duration_minutes,
           m.price + CASE WHEN sh.city IN ('Milano','Roma','Firenze') THEN 5 ELSE 0 END
                   + CASE WHEN u.role = 'owner' THEN 3 ELSE 0 END, m.icon
    FROM barbers b JOIN shops sh ON sh.id = b.shop_id JOIN users u ON u.id = b.user_id
    CROSS JOIN service_catalog c
    JOIN (VALUES ('Classic Cut',25,'scissors'), ('Signature Fade',32,'clipper'),
                 ('Rituale Barba',20,'razor'), ('Cut & Shave',45,'comb'),
                 ('Taglio bambino',18,'scissors'), ('Rasatura a caldo',28,'straight-razor'),
                 ('Taglio a forbice',35,'scissors'), ('Shampoo e piega',20,'dryer')) m(name,price,icon)
      ON c.name = m.name
    WHERE sh.slug <> 'officina-barber';

    INSERT INTO customers (shop_id, phone, name)
    SELECT id, '+390000' || right(phone, 2) || lpad(n::text, 4, '0'),
           (ARRAY['Luca','Nino','Elia','Bruno','Edoardo','Gianluca','Alex','Tommaso','Mirko','Dante'])[1+n%10]
           || ' ' || (ARRAY['Villa','Rossi','Bianchi','Longo','Orsi','Russo','Verdi','Fabbri','Moretti'])[1+n/10]
    FROM shops CROSS JOIN generate_series(0,89) AS n WHERE slug <> 'officina-barber';

    -- Three full weeks give each chair 15 working days. Rotate through the
    -- guest list once, with two distinct visits per chair per working day.
    WITH chairs AS (
      SELECT b.id, sh.id AS shop_id, sh.timezone, (now() AT TIME ZONE sh.timezone)::date AS today,
             (row_number() OVER (PARTITION BY sh.id ORDER BY u.email) - 1)::int AS chair,
             right(sh.phone, 2)::int AS branch
      FROM shops sh JOIN barbers b ON b.shop_id = sh.id JOIN users u ON u.id = b.user_id
      WHERE sh.slug <> 'officina-barber'
    ), shifts AS (
      SELECT ch.*, today + d AS workday, w.start_time, w.end_time,
             (row_number() OVER (PARTITION BY ch.id ORDER BY d) - 1)::int AS shift
      FROM chairs ch CROSS JOIN generate_series(-12,8) AS d
      JOIN weekly_schedule w ON w.barber_id = ch.id AND w.is_working
        AND w.day_of_week = extract(dow FROM today + d)
    ), visits AS (
      SELECT shifts.*, shift * 6 + chair * 2 + half AS guest,
             workday + start_time + half * interval '5 hours'
               + ((shift * 5 + branch + chair + half) % 9) * interval '15 minutes' AS local_start
      FROM shifts CROSS JOIN generate_series(0,1) AS half
    ), menu AS (
      SELECT *, row_number() OVER (PARTITION BY barber_id ORDER BY name) AS choice
      FROM barber_services
    )
    INSERT INTO appointments (shop_id, barber_id, customer_id, barber_service_id, start_time, end_time, status)
    SELECT v.shop_id, v.id, c.id, m.id, local_start AT TIME ZONE timezone,
           (local_start + duration_minutes * interval '1 minute') AT TIME ZONE timezone,
           CASE WHEN (guest + branch) % 19 = 0 THEN 'cancelled'
                WHEN workday >= today THEN 'confirmed'
                WHEN (guest + branch) % 23 = 0 THEN 'no_show' ELSE 'completed' END
    FROM visits v JOIN customers c ON c.shop_id = v.shop_id AND right(c.phone,4)::int = guest
    JOIN menu m ON m.barber_id = v.id AND m.choice = 1 + (guest * 3 + branch + shift) % 8
    WHERE local_start + duration_minutes * interval '1 minute' <= workday + v.end_time
  `)
}
