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

## Servicios definidos

Se decidió separar la aplicación en tres servicios principales:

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

Servicio: Nginx con dos réplicas sin IP fija en `frontend_net`.

Función: servir la interfaz que integrará el compañero. Por ahora muestra la
página predeterminada de Nginx.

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
por el balanceador en `http://127.0.0.1:8080/docs`.

---

## Base de Datos

Contenedor: mysql:8

IP: 192.168.10.98

Base: `restaurante`

Esquema inicial: `db/001_init.sql`

Tablas: `categorias`, `platos`, `usuarios`, `pedidos` y `detalle_pedido`.

El esquema incluye cinco platos de ejemplo. Las cuentas guardan contraseñas cifradas con hash y roles `user` o `admin`; cada pedido nuevo se vincula a su cuenta. La API se conecta a MySQL por la red interna `db_net` usando el usuario
limitado `restaurante_app`; el puerto del host está enlazado solo a
`127.0.0.1` para Workbench.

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

entre el bastión y el balanceador.

Esto demuestra que los servicios pueden comunicarse correctamente.

---

# Estado Actual

## Completado

 Diseño de red

 Segmentación VLSM

 Docker Networks

 Contenedor Frontend Nginx (interfaz pendiente)

 API backend con FastAPI

 MySQL

 Esquema, menú, cuentas de prueba y pedidos en MySQL

 Registro/login, roles y permisos de usuario/admin

 Pruebas de integración de pedidos y permisos

 DNS interno

 SSH por llaves

 Servidor bastión

 Monitoreo con tcpdump

 Balanceador con dos réplicas frontend y dos réplicas API

 Redis como caché temporal del menú

 Credenciales de MySQL y JWT montadas desde secretos locales

---

# Próximos Pasos

Proyecto Final:

- Crear la interfaz del restaurante y conectarla a la API.
- Completar la aplicación de pedidos, cocina y entrega.
- Capturar evidencia de réplicas, balanceo, DNS, SSH y tcpdump para la presentación.
- Verificar que la documentación de direccionamiento coincida con el diseño aprobado del Avance 1.
- Manual de despliegue
- Documentación final
- Presentación
- Demo funcional

---

# Recomendación para el Equipo

Antes de modificar cualquier componente:

1. Revisar este documento.
2. Leer el README del proyecto.
3. Revisar docker\-compose.yml.
4. Realizar commits descriptivos.
5. Mantener la documentación actualizada.

Esto permitirá que todos los integrantes comprendan la arquitectura y puedan continuar el trabajo sin depender de una sola persona.

