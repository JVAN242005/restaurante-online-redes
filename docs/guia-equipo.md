# Guía Interna del Equipo

## Propósito de este documento

Este documento fue creado para que cualquier integrante del equipo pueda comprender rápidamente el estado actual del proyecto, las decisiones tomadas durante el desarrollo y el funcionamiento general de la infraestructura implementada.

La idea es que cualquier miembro del grupo pueda revisar este archivo y entender qué se ha hecho, por qué se hizo y cuáles serán los siguientes pasos del proyecto.

---

# Resumen General del Proyecto

El proyecto corresponde al tema:

**Restaurante Online**

La aplicación está orientada a la gestión de:

- Menús
- Pedidos
- Estado de cocina
- Entregas

La infraestructura fue diseñada siguiendo una arquitectura segmentada en varios servicios independientes.

---

# Avance 1 \- Diseño de Red

## Objetivo

Diseñar la infraestructura lógica antes de implementar cualquier componente.

Durante esta etapa se trabajó principalmente en Cisco Packet Tracer.

---

## Componentes principales

La aplicación tiene tres componentes funcionales principales:

### Frontend

Responsable de mostrar la interfaz web.

Aquí interactúa el usuario final.

---

### Backend

Responsable de la lógica de negocio.

Procesa pedidos, consultas y operaciones internas.

---

### Base de Datos

Almacena toda la información del sistema.

---

## Segmentación

Para aplicar buenas prácticas de seguridad y administración se decidió separar los servicios en diferentes subredes.

Las redes diseñadas fueron:

| Red | Subred |
| --- | --- |
| Frontend | 192.168.10.0/26 |
| Backend | 192.168.10.64/27 |
| Datos | 192.168.10.96/28 |

---

## ¿Por qué se segmentó?

La segmentación permite:

- Mejor control del tráfico.
- Aislamiento de servicios.
- Mayor seguridad.
- Facilidad para aplicar reglas y políticas.

En una empresa real normalmente la base de datos no comparte red con los usuarios ni con los sistemas públicos.

---

# Avance 2 \- Implementación

En esta etapa dejamos de trabajar únicamente con diagramas y comenzamos a construir una infraestructura funcional utilizando Docker.

---

# Redes Docker

Se crearon las siguientes redes:

frontend\_net

backend\_net

db\_net

admin\_net

Cada una representa una de las subredes diseñadas durante el Avance 1.

---

## ¿Qué es una Docker Network?

Es una red virtual creada por Docker.

Permite conectar contenedores entre sí de forma similar a como se conectan equipos físicos dentro de una red empresarial.

---

# Servicios Implementados

## Frontend

Servicio: React/Vite compilado como archivos estáticos y servido por Nginx, con
dos réplicas sin IP fija en `frontend_net`.

Función: permitir consultar el menú, registrarse, iniciar sesión y realizar
pedidos. Los clientes también pueden consultar la línea de tiempo de cada
pedido.

## Balanceador

Servicio: Nginx con una IP en `frontend_net` y otra en `backend_net`.

Función: publicar el puerto local 8080, dirigir `/` al frontend y `/api/` a
FastAPI. Usa el DNS de Docker para descubrir las réplicas.

---

## Backend

Servicio: FastAPI sobre Python 3.11, dos réplicas sin IP fija en
`backend_net` y `db_net`.

Función: API para autenticación, menú y pedidos. El menú usa Redis como caché
de 60 segundos; si Redis no responde, la API consulta MySQL. Swagger se abre
por el balanceador en `http://127.0.0.1:8080/docs`. Los roles de cliente,
administrador, cocina y reparto tienen permisos separados.

---

## Base de Datos

Contenedor: mysql:8

IP: 192.168.10.98

Base: `restaurante`

Esquema inicial: `db/001_init.sql`

Tablas principales: `categorias`, `platos`, `usuarios`, `pedidos`,
`detalle_pedido` e `pedido_estado_historial`.

El esquema incluye platos de ejemplo. Las contraseñas se guardan como hashes;
cada pedido nuevo se vincula a la cuenta que lo creó. La API se conecta a MySQL por la red interna `db_net` con el usuario limitado
`restaurante_app`. Compose también publica MySQL en `127.0.0.1:3306` para
acceso desde el mismo host. Workbench puede usar el túnel SSH por el bastión,
en el puerto local `3307`.

## Redis

Servicio único en `backend_net`, sin puerto publicado. Guarda el menú
temporalmente; no es la fuente permanente de datos.

---

# DNS Interno

## ¿Qué es DNS?

DNS es el servicio encargado de traducir nombres a direcciones IP.

Ejemplo:

Sin DNS: 192.168.10.66

Con DNS: backend.restaurante.local

---

## Solución utilizada

Se implementó:

dnsmasq

---

## ¿Qué es dnsmasq?

dnsmasq es un servidor DNS ligero utilizado para traducir nombres a direcciones IP dentro de la red.

Gracias a dnsmasq podemos usar nombres como:

backend.restaurante.local

en lugar de recordar direcciones IP como:

192.168.10.66

Esto facilita la comunicación entre los servicios y simula el funcionamiento de una red empresarial real.

---

## Registros configurados

frontend.restaurante.local → balanceador `192.168.10.2`

backend.restaurante.local → balanceador `192.168.10.66`

db.restaurante.local → MySQL `192.168.10.98`

Los contenedores también se descubren por los nombres de servicio de Docker
Compose (`frontend`, `backend`, `mysql`, `redis`).

---

# SSH

## ¿Qué es SSH?

SSH permite conectarse remotamente a un servidor mediante una terminal segura.

Es una de las herramientas más utilizadas en administración de sistemas.

---

## Qué se hizo

Se generó un par de llaves mediante:

ssh\-keygen \-t ed25519

Se obtuvieron:

id\_ed25519

id\_ed25519.pub

---

## ¿Por qué usar llaves?

Porque son más seguras que las contraseñas.

La llave privada permanece en el equipo del administrador y la llave pública se instala en el servidor.

---

# Bastión

## ¿Qué es un Bastión?

Es un servidor de acceso seguro.

Toda la administración pasa por él antes de llegar a los sistemas internos.

---

## ¿Por qué existe?

Evita exponer directamente:

- Backend
- Base de Datos

a Internet.

---

## Implementación

Se creó un contenedor bastión conectado simultáneamente a múltiples redes:

El servicio SSH desactiva el inicio de sesión por contraseña y permite
autenticarse mediante las llaves públicas autorizadas.

admin\_net

frontend\_net

backend\_net

db\_net

Por esta razón se considera un servidor:

multi\-homed

---

## ¿Qué significa Multi\-Homed?

Un servidor multi\-homed es un equipo conectado a varias redes al mismo tiempo mediante múltiples interfaces de red.

En nuestro proyecto, el servidor bastión está conectado a:

- admin\_net 
- frontend\_net 
- backend\_net 
- db\_net 

Esto le permite actuar como punto central de acceso y administración de toda la infraestructura.

---

# Monitoreo

## Objetivo

Verificar que exista tráfico real entre los servicios.

---

## Herramienta utilizada

tcpdump

---

## Funcionamiento

tcpdump captura paquetes de red en tiempo real.

Durante las pruebas se observaron solicitudes:

HTTP GET

y respuestas:

HTTP 200 OK

entre el bastión y el balanceador. La captura de la petición a `/health` está
en [`docs/evidencias/tcpdump-balanceador.txt`](evidencias/tcpdump-balanceador.txt).

Esto demuestra que los servicios pueden comunicarse correctamente.

---

# Estado actual del proyecto

## Completado

- Diseño y segmentación VLSM documentados.
- Redes Docker separadas para frontend, backend, datos y administración.
- Frontend React/Vite servido por Nginx y distribuido en dos réplicas.
- API FastAPI con autenticación, validación de pedidos y dos réplicas.
- MySQL persistente, menú, usuarios, pedidos e historial de estados.
- Perfiles de cliente, administrador, cocina y reparto con permisos separados.
- Seguimiento del pedido por etapas, actualización automática y paneles
  operativos para cocina y repartidores.
- DNS interno, acceso SSH por llaves mediante bastión y captura con tcpdump.
- Balanceador Nginx, Redis para el menú y secretos locales para credenciales.
- Pruebas de integración del flujo de cocina, delivery y retiro.
- Guías de API, despliegue e infraestructura.

## Pendiente para la entrega académica

- Revisar que direccionamiento y diagramas coincidan con el diseño aprobado
  del Avance 1.
- Preparar la presentación y ensayar la demostración del flujo completo.

---

# Recomendación para el Equipo

Antes de modificar cualquier componente:

1. Revisar este documento.
2. Leer el README del proyecto.
3. Revisar `compose/docker-compose.yml`.
4. Realizar commits descriptivos.
5. Mantener la documentación actualizada.

Esto permitirá que todos los integrantes comprendan la arquitectura y puedan continuar el trabajo sin depender de una sola persona.

