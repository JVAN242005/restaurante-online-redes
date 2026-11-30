# Avance 2 - Estado Actual

## Fecha 29/11/2026

Implementación inicial de la infraestructura Docker y DNS interno.

---

## Redes Docker implementadas

Se crearon las siguientes redes Docker para representar las subredes definidas en el Avance 1:

- frontend_net → 192.168.10.0/26
- backend_net → 192.168.10.64/27
- db_net → 192.168.10.96/28

Estas redes permiten mantener la segmentación lógica entre los distintos componentes de la aplicación.

---

## Servicios desplegados

Se levantaron los siguientes contenedores:

- frontend (Nginx)
- backend (Ubuntu 22.04)
- mysql (MySQL 8)

Cada servicio fue conectado a su red correspondiente.

---

## Direccionamiento obtenido

Durante las pruebas se verificó la asignación de direcciones IP.

| Servicio | IP |
|-----------|-------------|
| frontend | 192.168.10.2 |
| backend | 192.168.10.66 |
| mysql | 192.168.10.98 |

---

## DNS Interno

Se configuró un servidor DNS utilizando dnsmasq.

Registros implementados:

- frontend.restaurante.local → 192.168.10.2
- backend.restaurante.local → 192.168.10.66
- db.restaurante.local → 192.168.10.98

Archivo utilizado:

```text
docker/dns/dnsmasq.conf
```

---

## Validación

Se verificó la resolución DNS mediante consultas nslookup.

Prueba realizada:

```bash
nslookup backend.restaurante.local 127.0.0.1
```

Resultado:

```text
backend.restaurante.local
192.168.10.66
```

---

## Estado del proyecto

### Completado

- Redes Docker
- Segmentación por subredes
- Frontend
- Backend
- Base de Datos
- DNS interno

### Pendiente

- SSH por llaves
- Servidor Bastión
- Monitoreo
- Docker Compose
- Orquestación final