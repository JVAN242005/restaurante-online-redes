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

##  Objetivo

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

- Frontend (Nginx)
- Backend (Ubuntu)
- Base de Datos (MySQL 8)
- DNS Interno (dnsmasq)
- Servidor Bastión
- Monitoreo de Red (tcpdump)

---

## Seguridad

La infraestructura implementa:

- Autenticación SSH mediante llaves ED25519.
- Acceso administrativo a través de un servidor bastión multi-homed.
- Segmentación de la red mediante subredes independientes.
- Base de datos sin exposición pública.

---

## Estado del Proyecto

### Avance 1

- Diseño de red en Cisco Packet Tracer.
- Segmentación mediante VLSM.
- Definición de servicios y puertos.
- Diseño lógico de la infraestructura.

### Avance 2

- LAN Docker implementada.
- Redes Docker segmentadas.
- DNS interno funcionando.
- SSH mediante llaves.
- Servidor bastión multi-homed.
- Monitoreo con tcpdump.

---

## Documentación

La documentación detallada se encuentra en la carpeta:

```text
docs/
```

Documentos disponibles:

- Avance N.º 1: `docs/Avance N1 - Proyecto Final (2).pdf`
- Avance N.º 2: `docs/Avance 2 – Proyecto Final.pdf`
- Infraestructura: `docs/infraestructura.md`
- Guía de despliegue: `docs/despliegue.md`
- Guía interna del equipo: `docs/guia-equipo.md`

## Despliegue rápido

Requisitos: Git y Docker Desktop en ejecución. Desde PowerShell:

```powershell
git clone https://github.com/JVAN242005/restaurante-online-redes.git
cd restaurante-online-redes
docker compose -f compose\docker-compose.yml up -d --build
docker compose -f compose\docker-compose.yml ps
```

Para comprobar DNS y HTTP, y para detener el stack, sigue la [guía de despliegue](docs/despliegue.md).

---

## Tecnologías Utilizadas

- Docker
- Docker Networks
- Docker Compose
- dnsmasq
- OpenSSH
- MySQL 8
- tcpdump
- Cisco Packet Tracer

---

## Próximos Pasos

- Implementación de Docker Compose.
- Escalamiento de servicios frontend y backend.
- Balanceo de carga.
- Orquestación final del stack.
- Preparación del Proyecto Final.

---

## Curso

Redes de Computadoras

Universidad Tecnológica de Panamá