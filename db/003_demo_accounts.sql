USE restaurante;

-- Local class-demo accounts only; passwords are stored as Argon2 hashes.
INSERT INTO usuarios (nombre, email, telefono, password_hash, rol)
VALUES
  (
    'Administrador de prueba',
    'admin@restaurante.local',
    '6000-0001',
    '$argon2id$v=19$m=65536,t=3,p=4$L6txgST2DHGN4ws2lbMSZQ$uy24HH28f1hvYkFszQ+Fn2Dh0bRz3Pz57cqOjQPj2+A',
    'admin'
  ),
  (
    'Cliente de prueba',
    'cliente@restaurante.local',
    '6000-0000',
    '$argon2id$v=19$m=65536,t=3,p=4$fUD1kR/mRRKOHVeEEhzkFg$gZvbs/mJFSbxE7y2uyO+lhydOXX/yjOKAZcBIpSU4mU',
    'user'
  )
ON DUPLICATE KEY UPDATE
  telefono = COALESCE(telefono, VALUES(telefono));
