ALTER TABLE barber_services ADD COLUMN icon text
  CHECK (icon IN ('scissors', 'clipper', 'straight-razor', 'razor', 'comb', 'dryer', 'drops', 'sparkles'));
