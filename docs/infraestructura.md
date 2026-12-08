# Infraestructura

## Arquitectura

El stack separa la entrada web, la API, los datos y la administración. El
frontend y la API son servicios escalables. El balanceador publica HTTP en
`127.0.0.1:8080`; DNS y MySQL también se enlazan a localhost. SSH del bastión
se publica en el puerto `2222` del host en todas sus interfaces, por lo que
debe protegerse con el firewall del equipo.

![Diagrama lógico de la arquitectura](diagrama-arquitectura.png)

## Redes y direccionamiento

Se conservan las subredes existentes del diseño:

| Red Docker | Subred | Rango de hosts | Broadcast | Gateway real | Servicios | Hosts necesarios¹ | Capacidad útil | Direcciones libres |
|---|---|---|---|---|---:|---:|---:|---:|
| `frontend_net` | `192.168.10.0/26` | `192.168.10.1–192.168.10.62` | `192.168.10.63` | `192.168.10.16` | 5 | 6 | 62 | 56 |
| `backend_net` | `192.168.10.64/27` | `192.168.10.65–192.168.10.94` | `192.168.10.95` | `192.168.10.80` | 6 | 7 | 30 | 23 |
| `db_net` | `192.168.10.96/28` | `192.168.10.97–192.168.10.110` | `192.168.10.111` | `192.168.10.104` | 5 | 6 | 14 | 8 |
| `admin_net` | `192.168.50.0/24` | `192.168.50.1–192.168.50.254` | `192.168.50.255` | `192.168.50.1` | 1 | 2 | 254 | 252 |

¹ Incluye un host para el gateway. Servicios cuenta los contenedores conectados
a cada red, incluidas las réplicas; hosts necesarios = servicios + gateway.
Direcciones libres = capacidad útil - hosts necesarios.
Los gateways indicados se comprobaron con `docker network inspect`; Docker los
asigna dentro de los rangos IPAM configurados. La capacidad útil excluye la
dirección de red y la de broadcast. Las tres subredes de aplicación se
subdividen sin superposición dentro de `192.168.10.0/24`; administración usa
`192.168.50.0/24`.

`backend_net`, `db_net` y `admin_net` son redes internas de Docker. El backend
no está conectado directamente a `frontend_net`; el balanceador reenvía las
peticiones a la red correspondiente. MySQL permanece en `db_net`; Compose
también publica `3306` únicamente en `127.0.0.1` para acceso desde el mismo
host. Workbench puede usar el túnel SSH documentado abajo.

Las réplicas no usan IP fija. Docker Compose las descubre por el nombre del
servicio, lo que permite escalarlas sin cambiar la configuración del
balanceador.

## Direcciones reservadas

| Servicio/interfaz | Dirección |
|---|---|
| Gateway, `frontend_net` | `192.168.10.16` |
| Balanceador, `frontend_net` | `192.168.10.2` |
| Gateway, `backend_net` | `192.168.10.80` |
| Balanceador, `backend_net` | `192.168.10.66` |
| Redis | `192.168.10.68` |
| DNS, `frontend_net` | `192.168.10.4` |
| DNS, `backend_net` | `192.168.10.69` |
| Gateway, `db_net` | `192.168.10.104` |
| DNS, `db_net` | `192.168.10.100` |
| MySQL | `192.168.10.98` |
| Gateway, `admin_net` | `192.168.50.1` |
| Bastión, `admin_net` | `192.168.50.2` |
| Bastión, `frontend_net` | `192.168.10.3` |
| Bastión, `backend_net` | `192.168.10.67` |
| Bastión, `db_net` | `192.168.10.99` |

## Flujo de servicios

- El navegador entra por `http://127.0.0.1:8080`.
- El balanceador envía `/` al pool de frontend y `/api/` al pool de FastAPI.
- FastAPI consulta MySQL por `db_net`. Redis, en `backend_net`, conserva el
  menú durante 60 segundos; si Redis no está disponible, la API consulta
  MySQL directamente.
- Los servicios se resuelven entre sí mediante el DNS integrado de Docker
  Compose. `dnsmasq` publica nombres del proyecto para las pruebas desde el
  host.
- La administración SSH entra por el bastión en el puerto `2222`; el bastión
  acepta llaves y no contraseñas. Compose publica `2222:22` sin restringir la
  interfaz del host; limita el acceso mediante el firewall y usa únicamente
  redes confiables.

## Puertos

| Puerto | Servicio | Alcance |
|---|---|---|
| `127.0.0.1:8080/tcp` | Balanceador HTTP | Host local; entrada de la app |
| `2222/tcp` | SSH del bastión | Todas las interfaces del host; autenticación por llave y firewall |
| `127.0.0.1:53/tcp,udp` | DNS del proyecto | Consultas desde el host local |
| `127.0.0.1:3306/tcp` | MySQL | Solo el host local; además permanece en `db_net` |
| `80/tcp` | Frontend Nginx | Solo redes Docker |
| `8000/tcp` | API FastAPI | Solo redes Docker |
| `6379/tcp` | Redis | Solo `backend_net` |

Para MySQL Workbench, el túnel SSH crea el puerto local `127.0.0.1:3307` y lo
dirige a `192.168.10.98:3306` a través del bastión.

## Balanceo y réplicas

Compose configura dos réplicas de `frontend` y dos de `backend`. El balanceador
Nginx usa el DNS de Docker para descubrirlas. Las respuestas HTTP incluyen
`X-Served-By`, útil para mostrar qué réplica atendió la petición.

## Secretos

Las contraseñas de MySQL y la clave JWT se montan como Docker secrets desde
archivos locales en `secrets/`. Esa carpeta está excluida de Git. Para crear
los archivos locales se usa `scripts/Initialize-Secrets.ps1`. No se deben
compartir ni subir esos archivos.

## Monitoreo

El bastión incluye `tcpdump` y los permisos de red necesarios para capturar
tráfico. La evidencia de validación registra una solicitud `GET /health`, su
respuesta `HTTP/1.1 200 OK` y cero paquetes descartados:
[captura tcpdump](evidencias/tcpdump-balanceador.txt). No se incluye un panel
Netdata/Prometheus ni gráficas de métricas en esta etapa.

## Alcance actual

El frontend React/Vite se compila a archivos estáticos dentro de una imagen
multi-stage y Nginx sirve el resultado con fallback para las rutas de la SPA.
El servicio conserva sus dos réplicas en `frontend_net`. El navegador se
conecta al mismo balanceador para la interfaz y para los endpoints `/api/`;
no se exponen puertos directos adicionales.
