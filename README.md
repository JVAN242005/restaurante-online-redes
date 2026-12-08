# Restaurante Online

Proyecto semestral de la asignatura **Redes de Computadoras (8410)** de la Universidad Tecnológica de Panamá.

El proyecto consiste en el diseño e implementación de la infraestructura de red para una aplicación de restaurante en línea, permitiendo gestionar menús, pedidos, estado de cocina y entrega mediante una arquitectura segmentada y segura.

---

## Integrantes

- Jeremy Valdes
- Carlos Roseman
- Hilda Acosta
- Franco Prieto
- Traly Amaro

---

## Objetivo

Diseñar, implementar y administrar una infraestructura de red basada en Docker para una aplicación distribuida, aplicando segmentación mediante subredes, DNS interno, acceso seguro por SSH, servidor bastión, monitoreo y orquestación de servicios.

---

## Arquitectura

La infraestructura se encuentra segmentada en múltiples redes Docker:

| Red | Subred |
|------|---------|
| Frontend | 192.168.10.0/26 |
| Backend | 192.168.10.64/27 |
| Base de Datos | 192.168.10.96/28 |
| Administración | 192.168.50.0/24 |

Servicios implementados:

- Frontend: SPA React con Vite y TypeScript, construida como archivos estáticos y servida por Nginx.
- Balanceador: Nginx distribuye tráfico entre las réplicas web y API.
- Backend: dos réplicas de FastAPI con autenticación y gestión de pedidos.
- Base de datos: MySQL 8 con menú, usuarios y pedidos.
- Caché: Redis para el menú.
- DNS interno: dnsmasq.
- Administración: servidor bastión con SSH por llaves.
- Observación de red: tcpdump.

---

## Seguridad

La infraestructura implementa:

- Autenticación SSH mediante llaves ED25519.
- Acceso administrativo a través de un servidor bastión multi-homed.
- Segmentación de la red mediante subredes independientes.
- Base de datos sin exposición pública.

---

## Estructura del repositorio

```text
backend/       API FastAPI, módulos y pruebas
compose/       Orquestación local de contenedores
db/            Esquema, migración y cuentas de demostración
docker/        Configuración de DNS y bastión
docs/          Guías técnicas y entregables
packet-tracer/ Archivo de diseño de red
```

Consulta [`docs/README.md`](docs/README.md) para el índice de documentación.

## Estado del proyecto

La infraestructura incluye redes segmentadas, DNS, bastión, balanceador, dos réplicas web y API, MySQL, Redis y captura de tráfico con tcpdump. La interfaz web permite consultar el menú, registrarse, iniciar sesión, crear pedidos y consultar el historial; las cuentas administradoras pueden gestionar pedidos.

## Despliegue rápido

Requisitos: Git y Docker Desktop en ejecución. Desde PowerShell:

```powershell
git clone https://github.com/JVAN242005/restaurante-online-redes.git
cd restaurante-online-redes
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Initialize-Secrets.ps1
docker compose -f compose\docker-compose.yml up -d --build --scale frontend=2 --scale backend=2
docker compose -f compose\docker-compose.yml ps
```

En una instalación nueva, MySQL crea la base `restaurante`, las tablas y el menú desde `db/001_init.sql`, y carga las cuentas de prueba desde `db/003_demo_accounts.sql`. Si ya tienes una base creada con la configuración anterior, antes de levantar el nuevo stack ejecuta `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Migrate-ExistingDatabase.ps1`; la migración conserva los datos y pide la contraseña root actual. El cambio de política solo aplica a ese proceso de PowerShell. La aplicación queda disponible en `http://127.0.0.1:8080` y Swagger en `http://127.0.0.1:8080/docs`. Para conectarte visualmente a la base desde MySQL Workbench, sigue la sección [Conectar MySQL Workbench](docs/despliegue.md#conectar-mysql-workbench).

La API permite registrar clientes, iniciar sesión y crear pedidos con varios platos. Las operaciones de gestión de pedidos requieren una cuenta administradora; consulta la [guía de la API](docs/api.md) y la [guía de despliegue](docs/despliegue.md) para probarla.

### Desarrollo del frontend

Para validar el build local del frontend:

```powershell
Set-Location frontend
npm ci
npm run typecheck
npm run build
```

Con el stack iniciado en otra terminal, puedes abrir el servidor de desarrollo de Vite en `http://localhost:5173`. El proxy de desarrollo envía `/api` al balanceador de `http://127.0.0.1:8080`:

```powershell
npm run dev
```

La imagen de producción se construye como parte del comando `docker compose ... up --build` de arriba. Nginx sirve los estáticos y devuelve `index.html` para las rutas de la SPA.

### Cuentas de prueba locales

- Admin: `admin@restaurante.local` / `admin123!`
- Cliente: `cliente@restaurante.local` / `Cliente1234!`

Son cuentas públicas solo para pruebas locales del equipo; no las uses en producción.

Para comprobar DNS y HTTP, y para detener el stack, sigue la [guía de despliegue](docs/despliegue.md).

---

## Tecnologías Utilizadas

- Docker
- Docker Networks
- Docker Compose
- React, Vite y TypeScript
- FastAPI (Python)
- dnsmasq
- OpenSSH
- MySQL 8
- Redis
- Nginx
- tcpdump
- Cisco Packet Tracer

---

## Próximos Pasos

- Capturas de evidencia para la presentación final.
- Despliegue y documentación final.

---

## Curso

Redes de Computadoras

Universidad Tecnológica de Panamá