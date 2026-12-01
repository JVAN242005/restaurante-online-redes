# Infraestructura

## Redes

Frontend:
- frontend_net
- 192.168.10.0/26

Backend:
- backend_net
- 192.168.10.64/27

Base de Datos:
- db_net
- 192.168.10.96/28

Administración:
- admin_net
- 192.168.50.0/24

## Servicios

- frontend (nginx)
- backend (ubuntu)
- mysql (mysql:8)
- dns (dnsmasq)
- bastion (ubuntu + ssh)

## DNS

- frontend.restaurante.local
- backend.restaurante.local
- db.restaurante.local

## Seguridad

- SSH mediante llaves ED25519
- Acceso administrativo mediante bastión
- Base de datos sin exposición pública

## Monitoreo

- tcpdump